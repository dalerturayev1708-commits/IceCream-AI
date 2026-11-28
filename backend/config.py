"""Central configuration for the ICECREAM AI backend."""
from __future__ import annotations

import os
import tempfile
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BACKEND_DIR.parent
FRONTEND_DIST = PROJECT_ROOT / "frontend" / "dist"

# --- Runtime storage ---------------------------------------------------------
# Serverless platforms (Vercel, AWS Lambda) mount the deployment bundle
# (/var/task) read-only. Only the temp directory (/tmp) is writable there, and
# it is EPHEMERAL: it is per-instance, wiped on cold starts and never shared
# between concurrent instances. Anything written there (retrained models, the
# KaggleHub download) can disappear between invocations.
IS_SERVERLESS = bool(os.getenv("VERCEL") or os.getenv("AWS_LAMBDA_FUNCTION_NAME") or os.getenv("LAMBDA_TASK_ROOT"))
TMP_ROOT = Path(tempfile.gettempdir()) / "icecream-ai"

# Pre-trained artifacts shipped with the code. Read-only on serverless; only
# read from, never written to, when running there.
BUNDLED_MODELS_DIR = BACKEND_DIR / "models"

# Writable directory for training output. Override with ICECREAM_MODELS_DIR.
# Locally this is backend/models; on serverless it is /tmp/icecream-ai/models.
_models_env = os.getenv("ICECREAM_MODELS_DIR")
MODELS_DIR = Path(_models_env) if _models_env else (TMP_ROOT / "models" if IS_SERVERLESS else BUNDLED_MODELS_DIR)

# KaggleHub caches downloads under ~/.cache/kagglehub by default, which is not
# writable on serverless. Point it at /tmp unless the user configured it.
if IS_SERVERLESS and not os.getenv("KAGGLEHUB_CACHE"):
    os.environ["KAGGLEHUB_CACHE"] = str(TMP_ROOT / "kagglehub")

# joblib/loky process pools need POSIX semaphores (/dev/shm), which AWS Lambda
# (and therefore Vercel Functions) does not provide. Use a single process
# there; results are identical, only slower.
N_JOBS = 1 if IS_SERVERLESS else -1

# --- Data source -----------------------------------------------------------
KAGGLE_DATASET = "faraabbasi/ice-cream-sales-dataset"
# Manual fallback locations (used only if KaggleHub cannot provide the file).
# backend/data/ is included because Vercel deploys only the backend/ folder.
LOCAL_CSV_CANDIDATES = [
    PROJECT_ROOT / "Ice_cream_sales_data.csv",
    PROJECT_ROOT / "Ice-cream-sales-dataset.csv",
    PROJECT_ROOT / "data" / "Ice_cream_sales_data.csv",
    PROJECT_ROOT / "data" / "Ice-cream-sales-dataset.csv",
    BACKEND_DIR / "data" / "Ice_cream_sales_data.csv",
    BACKEND_DIR / "data" / "Ice-cream-sales-dataset.csv",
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
