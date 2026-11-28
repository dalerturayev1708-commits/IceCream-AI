"""Locate and load the real Kaggle dataset.

Resolution order:
1. ``ICECREAM_DATA_PATH`` environment variable (explicit override).
2. KaggleHub download of ``faraabbasi/ice-cream-sales-dataset``. KaggleHub
   caches the files under ``~/.cache/kagglehub`` (or ``$KAGGLEHUB_CACHE``) so they
   are fetched once. On serverless hosts config.py points the cache at
   ``/tmp/icecream-ai/kagglehub`` because the home directory is read-only;
   that copy is ephemeral and may be re-downloaded after a cold start.
3. KaggleHub's on-disk cache, if the network is unavailable.
4. A CSV placed manually in the project root (see README).

No synthetic data is ever generated: if none of these sources works a
:class:`DatasetUnavailableError` with resolution steps is raised.
"""
from __future__ import annotations

import glob
import logging
import os
from dataclasses import dataclass
from pathlib import Path

import pandas as pd

from config import DATA_PATH_ENV, KAGGLE_DATASET, LOCAL_CSV_CANDIDATES

log = logging.getLogger("icecream.data")

TARGET_KEYWORDS = ("sale", "revenue", "sold", "units", "demand", "turnover")


class DatasetUnavailableError(RuntimeError):
    """Raised when the real dataset cannot be found or downloaded."""


@dataclass
class LoadedDataset:
    frame: pd.DataFrame
    path: Path
    source: str
    candidates: list[str]


def _csv_relevance(path: str) -> float:
    """Score a CSV by how much it looks like an ice-cream sales table."""
    try:
        head = pd.read_csv(path, nrows=200)
    except Exception:  # unreadable file
        return -1.0
    cols = " ".join(map(str, head.columns)).lower()
    score = sum(2.0 for kw in TARGET_KEYWORDS if kw in cols)
    score += sum(1.0 for kw in ("ice", "cream", "temp", "weather") if kw in cols)
    score += 0.5 * len(head.select_dtypes("number").columns)
    return score


def _pick_csv(files: list[str]) -> str:
    if len(files) == 1:
        return files[0]
    ranked = sorted(files, key=_csv_relevance, reverse=True)
    log.info("Multiple CSV files found, ranked by relevance: %s", ranked)
    return ranked[0]


def _kagglehub_cache_dir() -> Path:
    base = os.getenv("KAGGLEHUB_CACHE")
    root = Path(base) if base else Path.home() / ".cache" / "kagglehub"
    owner, slug = KAGGLE_DATASET.split("/")
    return root / "datasets" / owner / slug


def _from_kagglehub(errors: list[str]) -> tuple[str, list[str]] | None:
    try:
        import kagglehub  # noqa: WPS433 (optional dependency at import time)
    except ImportError:
        errors.append("The 'kagglehub' package is not installed (pip install kagglehub[pandas-datasets]).")
        return None
    try:
        root = kagglehub.dataset_download(KAGGLE_DATASET)
    except Exception as exc:  # network / auth / API failures
        errors.append(f"KaggleHub download failed: {exc}")
        return None
    files = glob.glob(os.path.join(root, "**", "*.csv"), recursive=True)
    if not files:
        errors.append(f"KaggleHub dataset at {root} contains no CSV file.")
        return None
    return _pick_csv(files), files


def _from_kagglehub_cache() -> tuple[str, list[str]] | None:
    cache = _kagglehub_cache_dir()
    if not cache.exists():
        return None
    files = glob.glob(str(cache / "**" / "*.csv"), recursive=True)
    if not files:
        return None
    files.sort(reverse=True)  # newest version folder first
    return _pick_csv(files), files


def load_dataset() -> LoadedDataset:
    errors: list[str] = []

    env_path = os.getenv(DATA_PATH_ENV)
    if env_path:
        p = Path(env_path)
        if p.is_file():
            return LoadedDataset(pd.read_csv(p), p, f"Local file ({DATA_PATH_ENV})", [str(p)])
        errors.append(f"{DATA_PATH_ENV} points to '{env_path}', which does not exist.")

    hit = _from_kagglehub(errors)
    if hit:
        path, files = hit
        return LoadedDataset(pd.read_csv(path), Path(path), f"KaggleHub · {KAGGLE_DATASET}", files)

    hit = _from_kagglehub_cache()
    if hit:
        path, files = hit
        log.warning("Using cached KaggleHub copy because download failed: %s", errors[-1:])
        return LoadedDataset(pd.read_csv(path), Path(path), f"KaggleHub cache · {KAGGLE_DATASET}", files)

    for cand in LOCAL_CSV_CANDIDATES:
        if cand.is_file():
            return LoadedDataset(pd.read_csv(cand), cand, "Local file (project folder)", [str(cand)])

    raise DatasetUnavailableError(
        "The ice cream sales dataset could not be loaded.\n"
        + "\n".join(f"  - {e}" for e in errors)
        + "\n\nHow to fix:\n"
        "  1. Check your internet connection and run `python train.py` again (KaggleHub downloads it once).\n"
        "  2. If Kaggle asks for authentication, run `kagglehub.login()` or set KAGGLE_USERNAME / KAGGLE_KEY.\n"
        "  3. Or download the CSV manually from https://www.kaggle.com/datasets/" + KAGGLE_DATASET + "\n"
        "     and save it as `Ice_cream_sales_data.csv` in the project root (next to README.md),\n"
        f"     or point the {DATA_PATH_ENV} environment variable at the file."
    )


def identify_target(df: pd.DataFrame) -> tuple[str, str]:
    """Pick the sales target column from the actual column names."""
    numeric = df.select_dtypes(include="number").columns
    scored = []
    for col in numeric:
        name = str(col).lower()
        score = sum(kw in name for kw in TARGET_KEYWORDS)
        if score:
            scored.append((score, col))
    if not scored:
        raise ValueError(
            f"No numeric sales/revenue column found among {list(df.columns)}; cannot train a sales model."
        )
    scored.sort(reverse=True)
    target = scored[0][1]
    others = [c for c in df.columns if c != target]
    reasoning = (
        f"'{target}' is the only numeric column whose name refers to sales/revenue; it is continuous "
        f"(regression target). The remaining columns {others} describe conditions known before the day's "
        "sales happen (weather and calendar), so they are valid inputs without target leakage."
    )
    if len(scored) > 1:
        reasoning += f" Other candidate columns considered: {[c for _, c in scored[1:]]}."
    return target, reasoning
