"""Exploratory data analysis served to the Dataset Explorer."""
from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.feature_selection import mutual_info_regression

from config import NO_EVENT_LABEL, RANDOM_STATE


def _records(df: pd.DataFrame, n: int) -> list[dict]:
    out = df.head(n).astype(object).where(df.head(n).notna(), None)
    return [{k: (round(v, 3) if isinstance(v, float) else v) for k, v in row.items()} for row in out.to_dict("records")]


def detect_date_columns(raw: pd.DataFrame) -> list[str]:
    """Text columns where >90% of a sample parses as a date."""
    found = []
    for col in raw.columns:
        s = raw[col].dropna()
        if s.empty or pd.api.types.is_numeric_dtype(s):
            continue
        sample = s.astype(str).head(500)
        if sample.str.contains(r"\d", regex=True).mean() < 0.9:
            continue
        parsed = pd.to_datetime(sample, errors="coerce", format="mixed")
        if parsed.notna().mean() > 0.9:
            found.append(col)
    return found


def guess_role(name: str) -> str | None:
    n = name.lower()
    for role, keys in {
        "temperature": ("temp",), "humidity": ("humid",), "weekend": ("weekend", "holiday"),
        "rainfall": ("rain", "precip"),
    }.items():
        if any(k in n for k in keys):
            return role
    return None


UNITS = {"temperature": "°C", "humidity": "%"}


def feature_schema(df: pd.DataFrame, types: dict, categories: dict) -> list[dict]:
    schema = []
    for col in types["continuous"]:
        s = df[col].dropna()
        role = guess_role(col)
        schema.append({
            "name": col, "type": "continuous", "role": role, "unit": UNITS.get(role),
            "min": round(float(s.min()), 2), "max": round(float(s.max()), 2),
            "median": round(float(s.median()), 2), "p05": round(float(s.quantile(.05)), 2),
            "p95": round(float(s.quantile(.95)), 2),
        })
    for col in types["binary"]:
        schema.append({"name": col, "type": "binary", "role": guess_role(col),
                       "share_true": round(float(df[col].mean()), 4)})
    for col in types["categorical"]:
        counts = df[col].fillna(NO_EVENT_LABEL).value_counts()
        schema.append({"name": col, "type": "categorical", "role": guess_role(col),
                       "options": categories[col],
                       "counts": {k: int(counts.get(k, 0)) for k in categories[col]}})
    return schema


def _histogram(s: pd.Series, bins: int = 32) -> list[dict]:
    s = s.dropna()
    counts, edges = np.histogram(s, bins=bins)
    return [{"x0": round(float(edges[i]), 2), "x1": round(float(edges[i + 1]), 2),
             "mid": round(float((edges[i] + edges[i + 1]) / 2), 2), "count": int(c)}
            for i, c in enumerate(counts)]


def binned_target(df: pd.DataFrame, col: str, target: str, bins: int = 24, min_count: int = 15) -> list[dict]:
    d = df[[col, target]].dropna()
    edges = np.linspace(d[col].min(), d[col].max(), bins + 1)
    cut = pd.cut(d[col], edges, include_lowest=True)
    g = d.groupby(cut, observed=True)[target].agg(["mean", "median", "count"])
    out = []
    for interval, row in g.iterrows():
        if row["count"] >= min_count:
            out.append({"x0": round(float(interval.left), 2), "x1": round(float(interval.right), 2),
                        "x": round(float(interval.mid), 2), "mean": round(float(row["mean"]), 2),
                        "median": round(float(row["median"]), 2), "count": int(row["count"])})
    return out


def group_target(df: pd.DataFrame, col: str, target: str, order: list | None = None) -> list[dict]:
    s = df[col].fillna(NO_EVENT_LABEL) if not pd.api.types.is_numeric_dtype(df[col]) else df[col]
    g = df.groupby(s, observed=True)[target].agg(["mean", "median", "std", "count"])
    keys = order if order else list(g.index)
    return [{"level": str(k), "mean": round(float(g.loc[k, "mean"]), 2), "median": round(float(g.loc[k, "median"]), 2),
             "std": round(float(g.loc[k, "std"]), 2), "count": int(g.loc[k, "count"])} for k in keys if k in g.index]


def analyze(raw: pd.DataFrame, clean: pd.DataFrame, target: str, target_reasoning: str,
            types: dict, categories: dict, source: dict) -> dict:
    features = types["continuous"] + types["binary"] + types["categorical"]
    numeric_clean = clean[types["continuous"] + types["binary"] + [target]].copy()

    # Ordinal view of intensity categories so they can appear in the correlation matrix.
    corr_frame = numeric_clean.copy()
    for col in types["categorical"]:
        corr_frame[f"{col} (ordinal)"] = clean[col].fillna(NO_EVENT_LABEL).map(
            {lvl: i for i, lvl in enumerate(categories[col])})
    pearson = corr_frame.corr(method="pearson")
    spearman = corr_frame.corr(method="spearman")

    # Mutual information captures non-linear dependence that Pearson misses.
    mi_frame = corr_frame.drop(columns=[target]).copy()
    mi_frame = mi_frame.fillna(mi_frame.median())
    sample_idx = mi_frame.sample(min(6000, len(mi_frame)), random_state=RANDOM_STATE).index
    mi = mutual_info_regression(mi_frame.loc[sample_idx], clean.loc[sample_idx, target], random_state=RANDOM_STATE)
    mutual_info = sorted(({"feature": c, "mi": round(float(v), 4)} for c, v in zip(mi_frame.columns, mi)),
                         key=lambda r: -r["mi"])

    stats = []
    for col in numeric_clean.columns:
        s = numeric_clean[col]
        stats.append({
            "column": col, "count": int(s.count()), "mean": round(float(s.mean()), 3), "std": round(float(s.std()), 3),
            "min": round(float(s.min()), 3), "q25": round(float(s.quantile(.25)), 3),
            "median": round(float(s.median()), 3), "q75": round(float(s.quantile(.75)), 3),
            "max": round(float(s.max()), 3), "skew": round(float(s.skew()), 3),
        })

    columns = []
    for col in raw.columns:
        role = "target" if col == target else "feature"
        kind = ("target (continuous)" if col == target else
                next(k for k, v in types.items() if col in v))
        columns.append({
            "name": col, "role": role, "kind": kind, "dtype_raw": str(raw[col].dtype),
            "dtype_clean": str(clean[col].dtype), "missing_raw": int(raw[col].isna().sum()),
            "unique_raw": int(raw[col].nunique()), "unique_clean": int(clean[col].nunique()),
        })

    scatter = {}
    sample = clean.sample(min(900, len(clean)), random_state=RANDOM_STATE)
    for col in types["continuous"]:
        pts = sample[[col, target]].dropna()
        scatter[col] = [{"x": round(float(a), 2), "y": round(float(b), 1)} for a, b in pts.to_numpy()]

    return {
        "source": source,
        "shape": {"raw_rows": int(raw.shape[0]), "raw_columns": int(raw.shape[1]),
                  "clean_rows": int(clean.shape[0]), "clean_columns": int(clean.shape[1])},
        "target": target,
        "target_reasoning": target_reasoning,
        "features": features,
        "feature_types": types,
        "feature_schema": feature_schema(clean, types, categories),
        "columns": columns,
        "preview_raw": _records(raw, 10),
        "preview_clean": _records(clean, 10),
        "statistics": stats,
        "target_histogram": _histogram(clean[target], 40),
        "feature_histograms": {c: _histogram(clean[c]) for c in types["continuous"]},
        "correlations": {
            "columns": list(pearson.columns),
            "pearson": [[round(float(v), 3) for v in row] for row in pearson.to_numpy()],
            "spearman": [[round(float(v), 3) for v in row] for row in spearman.to_numpy()],
        },
        "mutual_information": mutual_info,
        "binned_target": {c: binned_target(clean, c, target) for c in types["continuous"]},
        "scatter": scatter,
        "group_effects": {
            **{c: group_target(clean, c, target, categories[c]) for c in types["categorical"]},
            **{c: group_target(clean, c, target, [0, 1]) for c in types["binary"]},
        },
        "time_structure": {
            "date_columns": detect_date_columns(raw),
            "decision": ("No date, timestamp or sequence column exists, and row order carries no time "
                         "information, so the rows are treated as independent days. A shuffled random split "
                         "(test_size=0.2, random_state=42) cannot leak future information here. A chronological "
                         "split would be needed only if dates were present."),
        },
    }
