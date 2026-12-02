"""Load the persisted pipelines and turn user inputs into explained predictions."""
from __future__ import annotations

import json
import math
import threading
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

from config import BUNDLED_MODELS_DIR, IS_SERVERLESS, MODEL_KEYS, MODEL_NAMES, MODELS_DIR, NO_EVENT_LABEL, TMP_ROOT


def _f(v: float) -> str:
    """Round to an integer string without printing '-0'."""
    r = round(float(v))
    return str(0 if r == 0 else r)


class ModelsNotReadyError(RuntimeError):
    pass


def _reference_frames(raw: dict) -> dict:
    """Rebuild the training reference saved by train.py as numpy arrays.

    Older artifacts stored pandas objects directly; those are passed through.
    """
    if "columns" not in raw:
        return raw
    return {"X_train": pd.DataFrame({c: raw["X_train"][c] for c in raw["columns"]}),
            "y_train": pd.Series(raw["y_train"])}


def _num(v):
    if v is None:
        return None
    if isinstance(v, (float, np.floating)):
        return None if math.isnan(v) else round(float(v), 2)
    if isinstance(v, (np.integer,)):
        return int(v)
    return v


class ModelRegistry:
    """Thread-safe holder of the trained pipelines and their metadata."""

    REQUIRED = [f"{k}.joblib" for k in MODEL_KEYS] + ["metadata.json", "dataset_info.json", "training_reference.joblib"]

    def __init__(self, search_dirs=None):
        # Searched in order: the writable runtime dir (freshest, e.g. after
        # /api/retrain), the /tmp fallback, then pre-trained artifacts bundled
        # with the code (read-only on serverless, never written to there).
        dirs = search_dirs or [MODELS_DIR, TMP_ROOT / "models", BUNDLED_MODELS_DIR]
        self.search_dirs = list(dict.fromkeys(Path(d) for d in dirs))
        self.models_dir: Path | None = None
        self._lock = threading.RLock()
        self.models: dict = {}
        self.metadata: dict | None = None
        self.dataset_info: dict | None = None
        self.reference: dict | None = None
        self.role_map: dict[str, str] = {}

    # ── loading ─────────────────────────────────────────────────────────────
    def find_artifacts(self) -> Path | None:
        """First directory that holds a complete set of trained artifacts."""
        for d in self.search_dirs:
            if all((d / n).exists() for n in self.REQUIRED):
                return d
        return None

    def artifacts_exist(self) -> bool:
        return self.find_artifacts() is not None

    def load(self) -> None:
        src = self.find_artifacts()
        if src is None:
            raise ModelsNotReadyError("Trained models not found in " + ", ".join(map(str, self.search_dirs))
                                      + ". Run `python train.py` or POST /api/retrain.")
        models = {k: joblib.load(src / f"{k}.joblib") for k in MODEL_KEYS}
        metadata = json.loads((src / "metadata.json").read_text(encoding="utf-8"))
        dataset_info = json.loads((src / "dataset_info.json").read_text(encoding="utf-8"))
        reference = _reference_frames(joblib.load(src / "training_reference.joblib"))
        role_map = {f["role"]: f["name"] for f in dataset_info["feature_schema"] if f.get("role")}
        missing = [f for f in metadata["features"] if f not in role_map.values()]
        if missing:
            raise ModelsNotReadyError(f"Features {missing} have no input mapping in the API schema.")
        with self._lock:
            self.models, self.metadata, self.dataset_info = models, metadata, dataset_info
            self.reference, self.role_map = reference, role_map
            self.models_dir = src

    @property
    def storage_info(self) -> dict:
        d = self.models_dir
        ephemeral = d is not None and (str(d).startswith(str(TMP_ROOT)) or (IS_SERVERLESS and d != BUNDLED_MODELS_DIR))
        return {
            "models_dir": str(d) if d else None,
            "source": None if d is None else ("bundled" if d == BUNDLED_MODELS_DIR else "runtime"),
            "ephemeral": bool(ephemeral),
            "serverless": IS_SERVERLESS,
        }

    @property
    def ready(self) -> bool:
        return self.metadata is not None

    def _require(self):
        if not self.ready:
            raise ModelsNotReadyError("Models are not loaded yet.")

    # ── helpers ─────────────────────────────────────────────────────────────
    def _model_meta(self, key: str) -> dict:
        return next(m for m in self.metadata["models"] if m["key"] == key)

    def _percentile(self, value: float) -> float:
        pct = np.array(self.metadata["reference"]["target_percentiles"])
        return round(float(np.interp(value, pct, np.arange(0, 101))), 1)

    def _frame(self, row: dict) -> pd.DataFrame:
        return pd.DataFrame([row])[self.metadata["features"]]

    # ── per-model explanations ──────────────────────────────────────────────
    def _explain_linear(self, frame: pd.DataFrame) -> dict:
        pipe = self.models["linear_regression"]
        xt = pipe.named_steps["prep"].transform(frame)[0]
        names = pipe.named_steps["prep"].get_feature_names_out()
        coefs = pipe.named_steps["model"].coef_
        contribs = [{"feature": n, "value": round(float(c * x), 2)} for n, c, x in zip(names, coefs, xt)]
        contribs = [c for c in contribs if abs(c["value"]) > 0.005]
        return {"intercept": round(float(pipe.named_steps["model"].intercept_), 2), "contributions": contribs}

    def _explain_tree(self, frame: pd.DataFrame) -> dict:
        pipe = self.models["decision_tree"]
        xt = pipe.named_steps["prep"].transform(frame)
        tree = pipe.named_steps["model"].tree_
        names = list(pipe.named_steps["prep"].get_feature_names_out())
        cats = self.metadata["feature_types"]["categorical"]
        path = pipe.named_steps["model"].decision_path(xt).indices
        steps = []
        for node in path[:-1]:
            fname, thr = names[tree.feature[node]], tree.threshold[node]
            val = xt[0, tree.feature[node]]
            went_left = val <= thr
            cat = next((c for c in cats if fname.startswith(c + "_")), None)
            if cat:
                level = fname[len(cat) + 1:]
                rule = f"{cat} {'≠' if went_left else '='} {level}"
            elif fname in self.metadata["feature_types"]["binary"]:
                rule = f"{fname} = {0 if went_left else 1}"
            else:
                rule = f"{fname} {'≤' if went_left else '>'} {thr:.2f}"
            steps.append(rule)
        leaf = path[-1]
        return {"rules": steps, "depth": len(steps), "leaf_samples": int(tree.n_node_samples[leaf]),
                "leaf_value": round(float(tree.value[leaf][0][0]), 2)}

    def _explain_forest(self, frame: pd.DataFrame) -> dict:
        pipe = self.models["random_forest"]
        xt = pipe.named_steps["prep"].transform(frame)
        votes = np.array([t.predict(xt)[0] for t in pipe.named_steps["model"].estimators_])
        counts, edges = np.histogram(votes, bins=14)
        return {
            "n_trees": int(len(votes)), "mean": round(float(votes.mean()), 2),
            "min": round(float(votes.min()), 2), "max": round(float(votes.max()), 2),
            "p10": round(float(np.percentile(votes, 10)), 2), "p90": round(float(np.percentile(votes, 90)), 2),
            "histogram": [{"mid": round(float((edges[i] + edges[i + 1]) / 2), 1), "count": int(c)}
                          for i, c in enumerate(counts)],
            "note": "Spread of the individual trees' answers. It shows how much the trees vary, not a probability or confidence interval.",
        }

    def _explain_knn(self, frame: pd.DataFrame) -> dict:
        pipe = self.models["knn"]
        model = pipe.named_steps["model"]
        xt = pipe.named_steps["prep"].transform(frame)
        dist, idx = model.kneighbors(xt, n_neighbors=model.n_neighbors)
        X_train, y_train = self.reference["X_train"], self.reference["y_train"]
        rows = []
        cats = self.metadata["feature_types"]["categorical"]
        for d, i in zip(dist[0], idx[0]):
            row = {k: _num(v) for k, v in X_train.iloc[i].to_dict().items()}
            for c in cats:
                if row.get(c) is None:
                    row[c] = NO_EVENT_LABEL
            row["distance"] = round(float(d), 3)
            row[self.metadata["target"]] = round(float(y_train.iloc[i]), 2)
            rows.append(row)
        return {"k": int(model.n_neighbors), "weights": model.weights,
                "neighbors_mean": round(float(np.mean([r[self.metadata["target"]] for r in rows])), 2),
                "neighbors": rows}

    # ── narrative explanation from training-set statistics ──────────────────
    def _narrative(self, row: dict, preds: dict, best_key: str) -> tuple[list[str], list[str]]:
        ref, target = self.metadata["reference"], self.metadata["target"]
        lines, warnings = [], []
        overall = ref["target_mean"]
        for feat, bins in ref["binned"].items():
            v = row[feat]
            lo, hi = ref["ranges"][feat]
            unit = "°C" if feat == self.role_map.get("temperature") else ("%" if feat == self.role_map.get("humidity") else "")
            if v < lo or v > hi:
                warnings.append(f"{feat} = {v}{unit} is outside the training range ({lo}–{hi}{unit}). Tree-based and KNN "
                                "models cannot extrapolate beyond it, and Linear Regression extrapolates a straight line.")
            b = min(bins, key=lambda b: 0 if b["x0"] <= v <= b["x1"] else min(abs(v - b["x0"]), abs(v - b["x1"])))
            diff = b["mean"] - overall
            direction = "above" if diff > 0 else "below"
            if feat == self.role_map.get("temperature"):
                lowest = min(bins, key=lambda b: b["mean"])
                lines.append(
                    f"On training days between {_f(b['x0'])} and {_f(b['x1'])}{unit}, average sales were {b['mean']:.0f}, "
                    f"{abs(diff):.0f} {direction} the overall average of {overall:.0f}. In this dataset sales follow a U-shape: "
                    f"they are lowest around {_f(lowest['x'])}{unit} and rise on both colder and hotter days.")
            else:
                lines.append(f"Training days with {feat} near {_f(v)}{unit} averaged {b['mean']:.0f} "
                             f"({abs(diff):.0f} {direction} average). {feat} is correlated with temperature, so part of this "
                             "difference reflects temperature too.")
        for feat, groups in ref["groups"].items():
            v = row[feat]
            g = next((x for x in groups if x["level"] == str(v)), None)
            base = groups[0]
            if not g:
                continue
            if feat == self.role_map.get("weekend"):
                other = groups[1 - int(v)]
                lines.append(f"{'Weekend days' if int(v) else 'Weekdays'} averaged {g['mean']:.0f} versus "
                             f"{other['mean']:.0f} on {'weekdays' if int(v) else 'weekends'}.")
            elif g is not base:
                lines.append(f"Days with {g['level']} rainfall averaged {g['mean']:.0f}, compared with {base['mean']:.0f} on "
                             f"days with no rain recorded ({g['mean'] - base['mean']:+.0f}).")
            else:
                lines.append(f"No rain recorded: those days averaged {g['mean']:.0f}, the highest of all rainfall levels.")
        best = self._model_meta(best_key)
        lines.append(f"{best['name']} gives the headline number because it had the lowest cross-validated RMSE "
                     f"({best['cv']['rmse_mean']:.1f}). On unseen test days its average absolute error was {best['test']['mae']:.0f}.")
        return lines, warnings

    def _agreement(self, preds: dict, best_key: str) -> dict:
        values = np.array([preds[k] for k in MODEL_KEYS])
        median = float(np.median(values))
        spread = float(values.max() - values.min())
        best_rmse = self._model_meta(best_key)["test"]["rmse"]
        ratio = spread / best_rmse if best_rmse else 0.0
        outlier = max(MODEL_KEYS, key=lambda k: abs(preds[k] - median))
        others = [preds[k] for k in MODEL_KEYS if k != outlier]
        others_spread = float(max(others) - min(others))
        if ratio <= 1:
            level, msg = "strong", "All four models land within one test RMSE of each other."
        elif ratio <= 2.5:
            level, msg = "partial", "The models broadly agree, with moderate differences."
        else:
            level, msg = "disagree", "The models disagree noticeably for these inputs."
        om = self._model_meta(outlier)
        consensus = None
        if others_spread <= best_rmse:
            consensus = (f"The other three models agree closely: their predictions span only {others_spread:.0f}, "
                         f"less than one test RMSE ({best_rmse:.0f}).")
        detail = (f"{om['name']} differs most from the others ({preds[outlier] - median:+.0f} from the median). "
                  f"Without it the remaining three span {others_spread:.0f}.")
        if om["test"]["r2"] < 0.6:
            detail += (f" That is expected: {om['name']} has the weakest test accuracy (R² {om['test']['r2']:.2f}) "
                       "because a straight line cannot follow the U-shaped temperature effect.")
        return {"level": level, "message": msg, "detail": detail, "spread": round(spread, 2),
                "std": round(float(values.std()), 2), "median": round(median, 2),
                "spread_vs_rmse": round(ratio, 2), "best_test_rmse": best_rmse,
                "outlier_model": outlier, "spread_without_outlier": round(others_spread, 2), "consensus": consensus,
                "rule": "strong: spread ≤ 1×RMSE of best model · partial: ≤ 2.5×RMSE · otherwise disagree. "
                        "This is a consistency check between models, not a statistical confidence."}

    def _temperature_curve(self, row: dict) -> list[dict]:
        feat = self.role_map.get("temperature")
        if not feat:
            return []
        lo, hi = self.metadata["reference"]["ranges"][feat]
        grid = np.linspace(lo, hi, 48)
        frame = pd.DataFrame([{**row, feat: v} for v in grid])[self.metadata["features"]]
        preds = {k: self.models[k].predict(frame) for k in MODEL_KEYS}
        return [{"x": round(float(v), 2), **{k: round(float(preds[k][i]), 1) for k in MODEL_KEYS}}
                for i, v in enumerate(grid)]

    # ── public API ──────────────────────────────────────────────────────────
    def predict(self, inputs_by_role: dict) -> dict:
        self._require()
        with self._lock:
            row = {self.role_map[role]: value for role, value in inputs_by_role.items() if role in self.role_map}
            frame = self._frame(row)
            preds = {k: float(self.models[k].predict(frame)[0]) for k in MODEL_KEYS}
            best_key = self.metadata["selection"]["best_model"]
            best_value = preds[best_key]
            th = self.metadata["reference"]["demand_thresholds"]
            level = "LOW" if best_value < th["low_max"] else ("HIGH" if best_value >= th["high_min"] else "MODERATE")
            narrative, warnings = self._narrative(row, preds, best_key)
            return {
                "inputs": row,
                "target": self.metadata["target"],
                "best_model": {"key": best_key, "name": MODEL_NAMES[best_key], "prediction": round(best_value, 2)},
                "predictions": [{
                    "key": k, "name": MODEL_NAMES[k], "prediction": round(preds[k], 2), "is_best": k == best_key,
                    "test_rmse": self._model_meta(k)["test"]["rmse"], "test_mae": self._model_meta(k)["test"]["mae"],
                    "test_r2": self._model_meta(k)["test"]["r2"], "rank": self._model_meta(k)["rank"],
                } for k in MODEL_KEYS],
                "demand": {
                    "level": level, "percentile": self._percentile(best_value), "thresholds": th,
                    "basis": "Relative to the training-set distribution of daily sales: LOW = bottom third "
                             f"(< {th['low_max']:.0f}), MODERATE = middle third, HIGH = top third (≥ {th['high_min']:.0f}).",
                },
                "agreement": self._agreement(preds, best_key),
                "explanation": narrative,
                "warnings": warnings,
                "temperature_curve": self._temperature_curve(row),
                "model_explanations": {
                    "linear_regression": self._explain_linear(frame),
                    "decision_tree": self._explain_tree(frame),
                    "random_forest": self._explain_forest(frame),
                    "knn": self._explain_knn(frame),
                },
            }


registry = ModelRegistry()
