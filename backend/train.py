"""Train, tune, evaluate and persist the four regression models.

Run directly:  python train.py
"""
from __future__ import annotations

import json
import logging
import os
import platform
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.base import clone
from sklearn.ensemble import RandomForestRegressor
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import GridSearchCV, KFold, cross_validate, train_test_split, validation_curve
from sklearn.neighbors import KNeighborsRegressor
from sklearn.pipeline import Pipeline
from sklearn.tree import DecisionTreeRegressor

from config import (CV_FOLDS, IS_SERVERLESS, MODEL_KEYS, MODEL_NAMES, MODELS_DIR, N_JOBS, NO_EVENT_LABEL, RANDOM_STATE,
                    TEST_SIZE, TMP_ROOT)
from data_analysis import analyze, binned_target, group_target
from data_cleaning import clean_dataset
from data_loader import identify_target, load_dataset
from preprocessing import build_preprocessor, infer_feature_types

log = logging.getLogger("icecream.train")

MODEL_SPECS = {
    "linear_regression": {
        "estimator": LinearRegression(),
        "prep": {"scale": True, "drop_first": True},
        "grid": {},
        "family": "Parametric · linear",
    },
    "decision_tree": {
        "estimator": DecisionTreeRegressor(random_state=RANDOM_STATE),
        "prep": {"scale": False},
        "grid": {"model__max_depth": [4, 6, 8, 10, 12, None], "model__min_samples_leaf": [1, 10, 30, 60]},
        "family": "Non-parametric · rule-based",
    },
    "random_forest": {
        "estimator": RandomForestRegressor(n_estimators=150, random_state=RANDOM_STATE, n_jobs=-1),
        "prep": {"scale": False},
        "grid": {"model__max_depth": [10, 16, None], "model__min_samples_leaf": [5, 15]},
        "family": "Ensemble · bagged trees",
    },
    "knn": {
        "estimator": KNeighborsRegressor(),
        "prep": {"scale": True},
        "grid": {"model__n_neighbors": [5, 10, 15, 20, 30, 50], "model__weights": ["uniform", "distance"]},
        "family": "Instance-based · distance",
    },
}


def _metrics(y_true, y_pred) -> dict:
    return {
        "mae": round(float(mean_absolute_error(y_true, y_pred)), 3),
        "rmse": round(float(np.sqrt(mean_squared_error(y_true, y_pred))), 3),
        "r2": round(float(r2_score(y_true, y_pred)), 4),
    }


def _clean_params(params: dict) -> dict:
    return {k.replace("model__", ""): (v if v is not None else "None") for k, v in params.items()}


def _raw_feature(name: str, types: dict) -> str:
    """Map a transformed column name (e.g. 'Rainfall_Intensity_Heavy') back to its raw feature."""
    for col in types["categorical"]:
        if name.startswith(col + "_"):
            return col
    return name


def _tree_structure(pipe: Pipeline, types: dict, max_depth: int = 3) -> dict:
    tree = pipe.named_steps["model"].tree_
    names = list(pipe.named_steps["prep"].get_feature_names_out())

    def describe(feature: str, thr: float) -> dict:
        for col in types["categorical"]:
            if feature.startswith(col + "_"):
                level = feature[len(col) + 1:]
                return {"feature": col, "kind": "category", "level": level,
                        "left_label": f"{col} ≠ {level}", "right_label": f"{col} = {level}"}
        if feature in types["binary"]:
            return {"feature": feature, "kind": "binary", "left_label": f"{feature} = 0", "right_label": f"{feature} = 1"}
        return {"feature": feature, "kind": "threshold", "threshold": round(float(thr), 2),
                "left_label": f"{feature} ≤ {thr:.1f}", "right_label": f"{feature} > {thr:.1f}"}

    def node(i: int, depth: int) -> dict:
        out = {"samples": int(tree.n_node_samples[i]), "value": round(float(tree.value[i][0][0]), 1)}
        if tree.children_left[i] == -1 or depth >= max_depth:
            out["leaf"] = True
            out["truncated"] = tree.children_left[i] != -1
            return out
        out.update(describe(names[tree.feature[i]], tree.threshold[i]))
        out["left"] = node(tree.children_left[i], depth + 1)
        out["right"] = node(tree.children_right[i], depth + 1)
        return out

    return {"depth": int(pipe.named_steps["model"].get_depth()),
            "leaves": int(pipe.named_steps["model"].get_n_leaves()), "root": node(0, 0)}


def _linear_coefficients(pipe: Pipeline, types: dict) -> dict:
    prep, model = pipe.named_steps["prep"], pipe.named_steps["model"]
    names = list(prep.get_feature_names_out())
    scaler = prep.named_transformers_["continuous"].named_steps["scale"]
    scale = dict(zip(types["continuous"], scaler.scale_))
    rows = []
    for name, coef in zip(names, model.coef_):
        row = {"feature": name, "raw_feature": _raw_feature(name, types), "coef_scaled": round(float(coef), 3)}
        if name in scale:
            row["per_unit"] = round(float(coef / scale[name]), 3)
            row["unit_note"] = f"per +1 unit of {name}"
        elif name in types["binary"]:
            row["per_unit"] = round(float(coef), 3)
            row["unit_note"] = f"when {name} = 1"
        else:
            row["per_unit"] = round(float(coef), 3)
            row["unit_note"] = f"vs '{NO_EVENT_LABEL}' baseline"
        rows.append(row)
    return {"intercept": round(float(model.intercept_), 3), "coefficients": rows}


def _atomic_write_json(path: Path, payload: dict) -> None:
    fd, tmp = tempfile.mkstemp(dir=path.parent, suffix=".tmp")
    with os.fdopen(fd, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, ensure_ascii=False, indent=1, default=float)
    os.replace(tmp, path)


def _atomic_dump(obj, path: Path) -> None:
    fd, tmp = tempfile.mkstemp(dir=path.parent, suffix=".tmp")
    os.close(fd)
    joblib.dump(obj, tmp, compress=3)
    os.replace(tmp, path)


def resolve_output_dir(preferred: Path = MODELS_DIR) -> Path:
    """Return a writable directory for model artifacts.

    Tries ``preferred`` first (backend/models locally, /tmp/icecream-ai/models on
    serverless). If it is on a read-only file system (e.g. Vercel's /var/task),
    falls back to the system temp directory. Files written under /tmp are
    ephemeral on serverless platforms and may vanish between invocations.
    """
    for candidate in (Path(preferred), TMP_ROOT / "models"):
        try:
            candidate.mkdir(parents=True, exist_ok=True)
            fd, probe = tempfile.mkstemp(dir=candidate, suffix=".probe")
            os.close(fd)
            os.remove(probe)
        except OSError as exc:
            log.warning("Model directory %s is not writable (%s); trying a fallback.", candidate, exc)
            continue
        if candidate != Path(preferred):
            log.warning("Writing models to %s. This location is temporary and is not shared between "
                        "serverless instances.", candidate)
        return candidate
    raise OSError(f"No writable directory for model artifacts (tried {preferred} and {TMP_ROOT / 'models'}).")


def run_training(models_dir: Path | None = None) -> dict:
    t_start = time.perf_counter()
    models_dir = resolve_output_dir(models_dir or MODELS_DIR)

    # ── 1. Data ──────────────────────────────────────────────────────────────
    loaded = load_dataset()
    raw = loaded.frame
    log.info("Loaded %s rows × %s cols from %s", *raw.shape, loaded.path)
    target, target_reasoning = identify_target(raw)
    clean, cleaning_report = clean_dataset(raw, target)
    features = [c for c in clean.columns if c != target]
    types = infer_feature_types(clean, features)
    categories = {}
    for col in types["categorical"]:
        harmonised = next((m for m in cleaning_report["categorical_harmonisation"] if m["column"] == col), None)
        categories[col] = harmonised["levels"] if harmonised else [NO_EVENT_LABEL] + sorted(
            v for v in clean[col].dropna().unique() if v != NO_EVENT_LABEL)

    X, y = clean[features], clean[target]
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=TEST_SIZE, random_state=RANDOM_STATE)
    cv = KFold(n_splits=CV_FOLDS, shuffle=True, random_state=RANDOM_STATE)

    # ── 2. Tune + evaluate every model ───────────────────────────────────────
    results, fitted = {}, {}
    test_pred = {}
    for key in MODEL_KEYS:
        spec = MODEL_SPECS[key]
        t0 = time.perf_counter()
        pipe = Pipeline([("prep", build_preprocessor(types, categories, **spec["prep"])),
                         ("model", clone(spec["estimator"]))])
        search_summary = None
        if spec["grid"]:
            search = GridSearchCV(pipe, spec["grid"], cv=cv, scoring="neg_root_mean_squared_error",
                                  n_jobs=1 if key == "random_forest" else N_JOBS, refit=True)
            search.fit(X_train, y_train)
            best_pipe, best_params = search.best_estimator_, search.best_params_
            res = pd.DataFrame(search.cv_results_).sort_values("rank_test_score")
            search_summary = {
                "candidates": int(len(res)),
                "top": [{"params": _clean_params(r["params"]), "cv_rmse": round(float(-r["mean_test_score"]), 2)}
                        for _, r in res.head(5).iterrows()],
            }
        else:
            best_pipe, best_params = pipe.fit(X_train, y_train), {}

        cv_res = cross_validate(clone(best_pipe), X_train, y_train, cv=cv, return_train_score=True,
                                scoring={"r2": "r2", "rmse": "neg_root_mean_squared_error",
                                         "mae": "neg_mean_absolute_error"})
        y_hat = best_pipe.predict(X_test)
        test_pred[key] = y_hat
        fitted[key] = best_pipe
        results[key] = {
            "key": key, "name": MODEL_NAMES[key], "family": spec["family"],
            "hyperparameters": _clean_params(best_params) or {"(none)": "ordinary least squares"},
            "search": search_summary,
            "test": _metrics(y_test, y_hat),
            "train": _metrics(y_train, best_pipe.predict(X_train)),
            "cv": {
                "folds": CV_FOLDS,
                "r2_mean": round(float(cv_res["test_r2"].mean()), 4),
                "r2_std": round(float(cv_res["test_r2"].std()), 4),
                "r2_folds": [round(float(v), 4) for v in cv_res["test_r2"]],
                "train_r2_mean": round(float(cv_res["train_r2"].mean()), 4),
                "rmse_mean": round(float(-cv_res["test_rmse"].mean()), 3),
                "rmse_std": round(float(cv_res["test_rmse"].std()), 3),
                "mae_mean": round(float(-cv_res["test_mae"].mean()), 3),
            },
            "fit_seconds": round(time.perf_counter() - t0, 2),
        }
        log.info("%-18s test RMSE %.2f  R² %.4f  CV R² %.4f ± %.4f", MODEL_NAMES[key],
                 results[key]["test"]["rmse"], results[key]["test"]["r2"],
                 results[key]["cv"]["r2_mean"], results[key]["cv"]["r2_std"])

    # ── 3. Model selection (cross-validated RMSE, tie-break MAE) ─────────────
    ranking = sorted(MODEL_KEYS, key=lambda k: (results[k]["cv"]["rmse_mean"], results[k]["cv"]["mae_mean"]))
    best_key = ranking[0]
    test_ranking = sorted(MODEL_KEYS, key=lambda k: (results[k]["test"]["rmse"], results[k]["test"]["mae"]))
    for i, k in enumerate(ranking, 1):
        results[k]["rank"] = i
        results[k]["test_rank"] = test_ranking.index(k) + 1

    # ── 4. Diagnostics for the Model Insights section ────────────────────────
    depth_range = list(range(1, 19))
    dt_pipe = Pipeline([("prep", build_preprocessor(types, categories, scale=False)),
                        ("model", DecisionTreeRegressor(random_state=RANDOM_STATE))])
    tr_scores, va_scores = validation_curve(dt_pipe, X_train, y_train, param_name="model__max_depth",
                                            param_range=depth_range, cv=cv, scoring="r2", n_jobs=N_JOBS)
    depth_curve = [{"depth": d, "train_r2": round(float(t.mean()), 4), "cv_r2": round(float(v.mean()), 4)}
                   for d, t, v in zip(depth_range, tr_scores, va_scores)]

    knn_params = {k: v for k, v in fitted["knn"].named_steps["model"].get_params().items()
                  if k in ("n_neighbors", "weights")}
    unscaled = Pipeline([("prep", build_preprocessor(types, categories, scale=False)),
                         ("model", KNeighborsRegressor(**knn_params))])
    uns = cross_validate(unscaled, X_train, y_train, cv=cv,
                         scoring={"r2": "r2", "rmse": "neg_root_mean_squared_error"})
    scaling_experiment = {
        "params": knn_params,
        "scaled": {"cv_r2": results["knn"]["cv"]["r2_mean"], "cv_rmse": results["knn"]["cv"]["rmse_mean"]},
        "unscaled": {"cv_r2": round(float(uns["test_r2"].mean()), 4),
                     "cv_rmse": round(float(-uns["test_rmse"].mean()), 3)},
        "feature_spread": [{"feature": c, "std": round(float(X_train[c].std()), 2),
                            "range": [round(float(X_train[c].min()), 2), round(float(X_train[c].max()), 2)]}
                           for c in types["continuous"] + types["binary"]],
    }

    importances = {}
    for key in MODEL_KEYS:
        pi = permutation_importance(fitted[key], X_test, y_test, n_repeats=5, random_state=RANDOM_STATE,
                                    scoring="neg_root_mean_squared_error", n_jobs=1)
        importances[key] = sorted(
            ({"feature": f, "rmse_increase": round(float(m), 2), "std": round(float(s), 2)}
             for f, m, s in zip(features, pi.importances_mean, pi.importances_std)),
            key=lambda r: -r["rmse_increase"])

    rng = np.random.default_rng(RANDOM_STATE)
    idx = rng.choice(len(y_test), size=min(350, len(y_test)), replace=False)
    pred_sample = [{"actual": round(float(y_test.iloc[i]), 1),
                    **{k: round(float(test_pred[k][i]), 1) for k in MODEL_KEYS}} for i in idx]
    residuals = {}
    for k in MODEL_KEYS:
        r = y_test.to_numpy() - test_pred[k]
        counts, edges = np.histogram(r, bins=30, range=(-600, 600))
        residuals[k] = [{"mid": round(float((edges[i] + edges[i + 1]) / 2), 1), "count": int(c)}
                        for i, c in enumerate(counts)]

    # Baseline response curves: vary one continuous feature, hold others at typical values.
    baseline = {c: float(X_train[c].median()) for c in types["continuous"]}
    baseline.update({c: int(X_train[c].mode()[0]) for c in types["binary"]})
    baseline.update({c: NO_EVENT_LABEL for c in types["categorical"]})
    response_curves = {}
    for col in types["continuous"]:
        grid = np.linspace(X_train[col].min(), X_train[col].max(), 60)
        frame = pd.DataFrame([{**baseline, col: v} for v in grid])[features]
        preds = {k: fitted[k].predict(frame) for k in MODEL_KEYS}
        response_curves[col] = [{"x": round(float(v), 2), **{k: round(float(preds[k][i]), 1) for k in MODEL_KEYS}}
                                for i, v in enumerate(grid)]

    rf = fitted["random_forest"].named_steps["model"]
    rf_names = list(fitted["random_forest"].named_steps["prep"].get_feature_names_out())
    rf_imp: dict[str, float] = {}
    for n, v in zip(rf_names, rf.feature_importances_):
        rf_imp[_raw_feature(n, types)] = rf_imp.get(_raw_feature(n, types), 0.0) + float(v)
    insights = {
        "linear_regression": _linear_coefficients(fitted["linear_regression"], types),
        "decision_tree": _tree_structure(fitted["decision_tree"], types),
        "random_forest": {
            "n_estimators": int(rf.n_estimators),
            "mean_depth": round(float(np.mean([t.get_depth() for t in rf.estimators_])), 1),
            "mean_leaves": round(float(np.mean([t.get_n_leaves() for t in rf.estimators_])), 0),
            "impurity_importance": sorted(({"feature": k, "importance": round(v, 4)} for k, v in rf_imp.items()),
                                          key=lambda r: -r["importance"]),
        },
        "knn": {"n_neighbors": int(knn_params["n_neighbors"]), "weights": knn_params["weights"],
                "training_points": int(len(X_train))},
        "depth_curve": depth_curve,
        "scaling_experiment": scaling_experiment,
        "permutation_importance": importances,
        "response_curves": response_curves,
        "baseline": baseline,
    }

    # ── 5. Training-set reference statistics used to explain predictions ────
    train_df = X_train.assign(**{target: y_train})
    q = np.percentile(y_train, np.arange(0, 101))
    reference = {
        "target_percentiles": [round(float(v), 2) for v in q],
        "demand_thresholds": {"low_max": round(float(np.percentile(y_train, 100 / 3)), 2),
                              "high_min": round(float(np.percentile(y_train, 200 / 3)), 2)},
        "target_mean": round(float(y_train.mean()), 2),
        "target_median": round(float(y_train.median()), 2),
        "binned": {c: binned_target(train_df, c, target, bins=20) for c in types["continuous"]},
        "groups": {**{c: group_target(train_df, c, target, categories[c]) for c in types["categorical"]},
                   **{c: group_target(train_df, c, target, [0, 1]) for c in types["binary"]}},
        "ranges": {c: [round(float(X_train[c].min()), 2), round(float(X_train[c].max()), 2)]
                   for c in types["continuous"]},
    }

    # ── 6. Persist ───────────────────────────────────────────────────────────
    for key in MODEL_KEYS:
        _atomic_dump(fitted[key], models_dir / f"{key}.joblib")
    # Saved as plain numpy arrays, not pandas objects: pandas 3 backs text
    # (including column labels) with pyarrow when it is installed, and such
    # pickles cannot be loaded where pyarrow is absent (e.g. on Vercel).
    X_ref = X_train.reset_index(drop=True)
    _atomic_dump({
        "columns": [str(c) for c in X_ref.columns],
        "X_train": {str(c): X_ref[c].to_numpy(dtype=None if pd.api.types.is_numeric_dtype(X_ref[c]) else object)
                    for c in X_ref.columns},
        "y_train": y_train.reset_index(drop=True).to_numpy(dtype=float),
    }, models_dir / "training_reference.joblib")

    source = {"label": loaded.source, "file": loaded.path.name, "kaggle_id": "faraabbasi/ice-cream-sales-dataset",
              "csv_files_found": [Path(f).name for f in loaded.candidates]}
    dataset_info = analyze(raw, clean, target, target_reasoning, types, categories, source)
    dataset_info["cleaning_report"] = cleaning_report

    metadata = {
        "trained_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "training_seconds": round(time.perf_counter() - t_start, 1),
        "storage": {
            "models_dir": str(models_dir),
            "ephemeral": IS_SERVERLESS or str(models_dir).startswith(str(TMP_ROOT)),
        },
        "versions": {"python": platform.python_version(), "scikit_learn": sklearn.__version__,
                     "pandas": pd.__version__, "numpy": np.__version__},
        "target": target,
        "features": features,
        "feature_types": types,
        "categories": categories,
        "split": {
            "strategy": "Shuffled random hold-out",
            "test_size": TEST_SIZE, "random_state": RANDOM_STATE,
            "train_rows": int(len(X_train)), "test_rows": int(len(X_test)),
            "cv_folds": CV_FOLDS, "cv": f"KFold(n_splits={CV_FOLDS}, shuffle=True, random_state={RANDOM_STATE}) on the training set only",
            "reason": dataset_info["time_structure"]["decision"],
        },
        "selection": {
            "rule": "Lowest mean 5-fold cross-validated RMSE on the training set (tie-break: MAE). "
                    "The untouched test set then confirms the choice; R² is supporting information.",
            "best_model": best_key,
            "ranking": ranking,
            "test_ranking": test_ranking,
            "test_agrees": test_ranking[0] == best_key,
            "cv_note": "Hyper-parameters were tuned with GridSearchCV on the same folds, so CV scores of tuned "
                       "models are slightly optimistic. The hold-out test scores are the unbiased estimate.",
        },
        "models": [results[k] for k in MODEL_KEYS],
        "test_predictions_sample": pred_sample,
        "residual_histograms": residuals,
        "insights": insights,
        "reference": reference,
    }
    _atomic_write_json(models_dir / "metadata.json", metadata)
    _atomic_write_json(models_dir / "dataset_info.json", dataset_info)
    log.info("Best model: %s · trained in %.1fs", MODEL_NAMES[best_key], metadata["training_seconds"])
    return metadata


if __name__ == "__main__":
    import sys
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8", errors="replace")
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    from data_loader import DatasetUnavailableError
    try:
        meta = run_training()
    except DatasetUnavailableError as exc:
        raise SystemExit(str(exc))
    print("\n{:<20}{:>10}{:>10}{:>9}{:>12}{:>10}".format("Model", "MAE", "RMSE", "R²", "CV R²", "± std"))
    for m in sorted(meta["models"], key=lambda m: m["rank"]):
        print("{:<20}{:>10.2f}{:>10.2f}{:>9.4f}{:>12.4f}{:>10.4f}".format(
            m["name"], m["test"]["mae"], m["test"]["rmse"], m["test"]["r2"], m["cv"]["r2_mean"], m["cv"]["r2_std"]))
    print(f"\nBest model: {MODEL_NAMES[meta['selection']['best_model']]}")
