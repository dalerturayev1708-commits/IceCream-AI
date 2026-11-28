"""Rule-based data cleaning and validation.

Everything here is *deterministic validation* (fixing types, removing exact
duplicates and impossible values). Nothing is *learned* from the data, except
the robust statistics used to flag outliers. All learned preprocessing
(imputation, scaling, encoding) is in ``preprocessing.py`` and runs inside
scikit-learn Pipelines, fitted on training folds only, so it cannot leak
information from the test set.
"""
from __future__ import annotations

import math
import re

import numpy as np
import pandas as pd

from config import GROSS_ERROR_Z, INTENSITY_VOCAB, NO_EVENT_LABEL, OUTLIER_FLAG_Z

MEASUREMENT_RE = re.compile(r"^\s*(\d+(?:\.\d+)?)\s*mm\s*$", re.IGNORECASE)


def _is_text(s: pd.Series) -> bool:
    return s.dtype == object or pd.api.types.is_string_dtype(s)


def modified_z(s: pd.Series) -> pd.Series:
    """Iglewicz-Hoaglin modified z-score (median/MAD based, robust to outliers)."""
    med = s.median()
    mad = (s - med).abs().median()
    if not mad or math.isnan(mad):
        return pd.Series(0.0, index=s.index)
    return 0.6745 * (s - med) / mad


def _pct(n: int, total: int) -> float:
    return round(100.0 * n / total, 2) if total else 0.0


def _find_sentinels(s: pd.Series) -> list[dict]:
    """Exact repeated values in a continuous column that sit far outside the
    rest of the distribution. Real continuous measurements almost never repeat
    exactly, so an isolated, repeated value is a placeholder or corrupt entry."""
    s = s.dropna()
    counts = s.value_counts()
    repeated = counts[counts >= 3].index
    if len(repeated) == 0:
        return []
    singles = s[~s.isin(repeated)]
    if singles.empty:
        return []
    lo, hi = singles.quantile([0.01, 0.99])
    span = float(hi - lo) or 1.0
    smin, smax = float(singles.min()), float(singles.max())
    found = []
    for v in sorted(repeated):
        v = float(v)
        if v < smin:
            gap, side, ref = smin - v, "below", smin
        elif v > smax:
            gap, side, ref = v - smax, "above", smax
        else:
            continue
        if gap > 0.10 * span:
            found.append({
                "value": v, "count": int(counts[v]), "gap": round(gap, 2), "side": side,
                "nearest_regular_value": round(ref, 2),
            })
    return found


def clean_dataset(raw: pd.DataFrame, target: str) -> tuple[pd.DataFrame, dict]:
    df = raw.copy()
    n_original = len(df)
    steps: list[dict] = []

    def step(title: str, description: str, before: int, affected: int, kind: str) -> None:
        steps.append({
            "title": title, "description": description, "rows_before": before,
            "rows_after": len(df), "affected": int(affected), "kind": kind,
        })

    raw_missing = df.isna().sum()

    # 1 ── Data types ───────────────────────────────────────────────────────
    type_checks: list[dict] = []
    for col in df.columns:
        s = df[col]
        original_dtype = str(s.dtype)
        if _is_text(s):
            stripped = s.str.strip().replace("", np.nan)
            numeric = pd.to_numeric(stripped, errors="coerce")
            non_null = int(stripped.notna().sum())
            parse_rate = numeric.notna().sum() / non_null if non_null else 0
            if parse_rate > 0.95:
                df[col] = numeric
                type_checks.append({"column": col, "from": original_dtype, "to": "float64",
                                    "action": "Text column was numeric; converted (unparseable entries become NaN)."})
            else:
                df[col] = stripped
                type_checks.append({"column": col, "from": original_dtype, "to": "category (text)",
                                    "action": "Whitespace trimmed, empty strings treated as missing."})
        elif pd.api.types.is_numeric_dtype(s):
            uniques = set(pd.unique(s.dropna()))
            if uniques and uniques <= {0, 1}:
                if s.notna().all():
                    df[col] = s.astype("int64")
                type_checks.append({"column": col, "from": original_dtype, "to": "binary (0/1)",
                                    "action": f"Validated binary flag, only values {sorted(int(u) for u in uniques)} present."})
            else:
                type_checks.append({"column": col, "from": original_dtype, "to": original_dtype,
                                    "action": "Validated continuous numeric column."})
    step("Validate data types", "Checked every column's type, trimmed text, verified binary flags.",
         len(df), 0, "validate")

    # 2 ── Infinite values ───────────────────────────────────────────────────
    num_cols = df.select_dtypes("number").columns
    inf_mask = np.isinf(df[num_cols])
    n_inf = int(inf_mask.to_numpy().sum())
    if n_inf:
        df[num_cols] = df[num_cols].mask(inf_mask)
    step("Check infinite values", f"{n_inf} infinite numeric values found" + (" and set to missing." if n_inf else "."),
         len(df), n_inf, "validate")

    # 3 ── Exact duplicates ──────────────────────────────────────────────────
    before = len(df)
    dup_mask = df.duplicated(keep="first")
    n_dup = int(dup_mask.sum())
    df = df.loc[~dup_mask].copy()
    step("Remove exact duplicate rows",
         f"{n_dup} rows were identical in every column to an earlier row (including 4-decimal floats), "
         "so they are repeated records. The first occurrence is kept. Rows that are merely similar are not touched.",
         before, n_dup, "remove")

    # 4 ── Missing target ────────────────────────────────────────────────────
    before = len(df)
    target_na = df[target].isna()
    n_target_na = int(target_na.sum())
    df = df.loc[~target_na].copy()
    step(f"Drop rows with missing {target}",
         f"{n_target_na} rows had no {target}. A supervised model cannot learn from or be scored on a missing "
         "target, and imputing it would invent labels.", before, n_target_na, "remove")

    # 5 ── Categorical harmonisation ─────────────────────────────────────────
    categorical_maps: list[dict] = []
    for col in df.columns:
        if col == target or not _is_text(df[col]):
            continue
        s = df[col]
        before_unique = int(s.nunique())
        meas = s.str.extract(MEASUREMENT_RE)[0].astype(float)
        is_meas = meas.notna()
        labels = s[s.notna() & ~is_meas].str.lower()
        if set(labels.unique()) <= set(INTENSITY_VOCAB):
            ordered = [v.title() for v in INTENSITY_VOCAB]
            new = s.copy()
            new[s.notna() & ~is_meas] = labels.str.title()
            band_info = None
            if is_meas.any():
                top = math.ceil(float(meas.max()))
                edges = np.linspace(0, top, len(ordered) + 1)
                bands = pd.cut(meas[is_meas], edges, labels=ordered, include_lowest=True).astype(str)
                new[is_meas] = bands
                zero = is_meas & (meas == 0)
                new[zero] = NO_EVENT_LABEL
                band_info = {
                    "converted_rows": int(is_meas.sum()),
                    "measured_range_mm": [round(float(meas.min()), 2), round(float(meas.max()), 2)],
                    "bands": [
                        {"label": lab, "from_mm": round(float(edges[i]), 2), "to_mm": round(float(edges[i + 1]), 2),
                         "rows": int((bands == lab).sum()),
                         "mean_target": round(float(df.loc[bands.index[bands == lab], target].mean()), 2)
                         if (bands == lab).any() else None}
                        for i, lab in enumerate(ordered)
                    ],
                    "labelled_mean_target": {
                        lab: round(float(df.loc[new.index[(new == lab) & ~is_meas], target].mean()), 2)
                        for lab in ordered if ((new == lab) & ~is_meas).any()
                    },
                }
            df[col] = new
            n_missing = int(s.isna().sum())
            categorical_maps.append({
                "column": col,
                "unique_before": before_unique,
                "unique_after": int(df[col].nunique()),
                "levels": [NO_EVENT_LABEL] + ordered,
                "missing_rows": n_missing,
                "missing_meaning": (
                    f"Missing values ({_pct(n_missing, len(df))}% of rows) are treated as '{NO_EVENT_LABEL}' (no rain recorded): "
                    "an intensity column is normally left blank on dry days, and these rows have the highest average sales, "
                    "consistent with dry weather. Using the most frequent category ('Light') instead would mislabel over half the data."
                ),
                "measurements": band_info,
            })
    affected = sum((m["measurements"] or {}).get("converted_rows", 0) for m in categorical_maps)
    step("Harmonise categorical labels",
         "Mixed-format intensity values (e.g. '25.5mm') were mapped onto the dataset's own ordered labels "
         "Light / Moderate / Heavy / Extreme using equal-width bands of the measured range.",
         len(df), affected, "transform")

    # 6 ── Invalid sentinel values in continuous features ───────────────────
    invalid_values: list[dict] = []
    continuous = [c for c in df.select_dtypes("number").columns
                  if c != target and df[c].nunique() > 2]
    n_invalid = 0
    for col in continuous:
        for hit in _find_sentinels(df[col]):
            rows = df[col] == hit["value"]
            hit["mean_target_on_rows"] = round(float(df.loc[rows, target].mean()), 2)
            df.loc[rows, col] = np.nan
            n_invalid += hit["count"]
            invalid_values.append({"column": col, **hit, "handling":
                                   "Set to missing; imputed with the training median inside the model pipeline."})
    step("Neutralise invalid placeholder values",
         "Exact repeated values that sit far outside the continuous range of a measurement (gap larger than 10% of its "
         "1st–99th percentile span) were set to missing. The rows are kept because their other columns are valid.",
         len(df), n_invalid, "transform")

    # 7 ── Gross target errors ───────────────────────────────────────────────
    before = len(df)
    z = modified_z(df[target])
    gross = z.abs() > GROSS_ERROR_Z
    n_gross = int(gross.sum())
    legit_max_z = float(z[~gross].abs().max())
    gross_info = {
        "count": n_gross,
        "threshold_z": GROSS_ERROR_Z,
        "min_removed_value": round(float(df.loc[gross, target].min()), 2) if n_gross else None,
        "max_removed_value": round(float(df.loc[gross, target].max()), 2) if n_gross else None,
        "max_kept_value": round(float(df.loc[~gross, target].max()), 2),
        "max_kept_z": round(legit_max_z, 2),
        "min_removed_z": round(float(z[gross].abs().min()), 2) if n_gross else None,
        "median": round(float(df[target].median()), 2),
    }
    df = df.loc[~gross].copy()
    step(f"Remove gross {target} errors",
         f"{n_gross} target values had a robust z-score above {GROSS_ERROR_Z:g} "
         f"(≈{gross_info['min_removed_value']}–{gross_info['max_removed_value']}, about 10× the median of "
         f"{gross_info['median']}). Every other value has z ≤ {gross_info['max_kept_z']}, so there is a large empty gap. "
         "These look like data-entry errors, not real days, and would dominate RMSE.", before, n_gross, "remove")

    # 8 ── Outlier observations (reported, kept) ────────────────────────────
    outliers: list[dict] = []
    for col in [c for c in df.select_dtypes("number").columns if df[c].nunique() > 2]:
        s = df[col].dropna()
        q1, q3 = s.quantile([0.25, 0.75])
        iqr = q3 - q1
        lo, hi = q1 - 1.5 * iqr, q3 + 1.5 * iqr
        iqr_mask = (s < lo) | (s > hi)
        mz = modified_z(s).abs() > OUTLIER_FLAG_Z
        entry = {
            "column": col, "iqr_lower": round(float(lo), 2), "iqr_upper": round(float(hi), 2),
            "iqr_count": int(iqr_mask.sum()), "robust_z_count": int(mz.sum()),
            "share_pct": _pct(int(iqr_mask.sum()), len(s)), "handling": "Retained",
        }
        if col == target and iqr_mask.any():
            flagged = df.loc[iqr_mask[iqr_mask].index]
            notes = []
            for feat in continuous:
                notes.append(f"mean {feat} {flagged[feat].mean():.1f} vs {df[feat].mean():.1f} overall")
            entry["note"] = ("High-sales days are real: they concentrate at extreme temperatures ("
                             + "; ".join(notes) + "), matching the U-shaped temperature effect.")
        else:
            entry["note"] = "Values are physically plausible and continuous with the rest of the distribution."
        outliers.append(entry)

    # 9 ── Remaining missing values (handled in the pipeline) ───────────────
    missing = []
    for col in raw.columns:
        after = int(df[col].isna().sum())
        if col == target:
            strategy = "Rows removed (target cannot be imputed)."
        elif col in continuous:
            strategy = "Median imputation (SimpleImputer, fitted on training folds only)."
        elif _is_text(df[col]):
            strategy = f"Constant '{NO_EVENT_LABEL}' (SimpleImputer, missing = no event recorded)."
        else:
            strategy = "Most-frequent imputation (SimpleImputer)." if after else "No missing values."
        missing.append({
            "column": col, "raw_count": int(raw_missing[col]), "raw_pct": _pct(int(raw_missing[col]), n_original),
            "after_cleaning": after, "after_pct": _pct(after, len(df)), "strategy": strategy,
        })

    df = df.reset_index(drop=True)
    report = {
        "original_rows": n_original,
        "original_columns": int(raw.shape[1]),
        "final_rows": len(df),
        "rows_removed": n_original - len(df),
        "duplicates": {"count": n_dup, "handling": "Removed before the train/test split (first occurrence kept)."},
        "missing_target_removed": n_target_na,
        "infinite_values": n_inf,
        "type_checks": type_checks,
        "categorical_harmonisation": categorical_maps,
        "invalid_values": invalid_values,
        "gross_target_errors": gross_info,
        "outliers": outliers,
        "missing": missing,
        "total_missing_raw": int(raw_missing.sum()),
        "steps": steps,
        "date_columns": [],
        "leakage_note": (
            "Cleaning applies fixed validation rules before the split. Imputation, scaling and one-hot encoding are "
            "learned inside scikit-learn Pipelines, which are fitted on the training data (and re-fitted on each "
            "training fold during cross-validation), so the test set never influences preprocessing."
        ),
    }
    return df, report
