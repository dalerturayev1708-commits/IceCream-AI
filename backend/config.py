"""Central configuration for the ICECREAM AI backend."""
from __future__ import annotations

import os
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BACKEND_DIR.parent
MODELS_DIR = Path(os.getenv("ICECREAM_MODELS_DIR", BACKEND_DIR / "models"))
FRONTEND_DIST = PROJECT_ROOT / "frontend" / "dist"

# --- Data source -----------------------------------------------------------
KAGGLE_DATASET = "faraabbasi/ice-cream-sales-dataset"
# Manual fallback locations (used only if KaggleHub cannot provide the file).
LOCAL_CSV_CANDIDATES = [
    PROJECT_ROOT / "Ice_cream_sales_data.csv",
    PROJECT_ROOT / "Ice-cream-sales-dataset.csv",
    PROJECT_ROOT / "data" / "Ice_cream_sales_data.csv",
    PROJECT_ROOT / "data" / "Ice-cream-sales-dataset.csv",
]
DATA_PATH_ENV = "ICECREAM_DATA_PATH"

# --- Experiment protocol ---------------------------------------------------
RANDOM_STATE = 42
TEST_SIZE = 0.2
CV_FOLDS = 5

# Ordered vocabulary used to recognise intensity-style categorical columns.
INTENSITY_VOCAB = ["light", "moderate", "heavy", "extreme"]
NO_EVENT_LABEL = "None"

# Robust (modified) z-score thresholds, Iglewicz & Hoaglin (1993).
OUTLIER_FLAG_Z = 3.5      # flag & report, keep
GROSS_ERROR_Z = 10.0      # physically/commercially implausible -> remove (target only)

MODEL_KEYS = ["linear_regression", "decision_tree", "random_forest", "knn"]
MODEL_NAMES = {
    "linear_regression": "Linear Regression",
    "decision_tree": "Decision Tree",
    "random_forest": "Random Forest",
    "knn": "KNN Regressor",
}
