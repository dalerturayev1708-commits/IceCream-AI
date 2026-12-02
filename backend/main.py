"""ICECREAM AI · FastAPI application.

Start:  uvicorn main:app --reload --port 8000   (from the backend/ folder)
"""
from __future__ import annotations

import logging
import os
import threading
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from config import FRONTEND_DIST, IS_SERVERLESS, MODEL_NAMES
from data_loader import DatasetUnavailableError
from prediction import ModelsNotReadyError, registry
from schemas import PredictRequest, RetrainResponse
from train import run_training

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s · %(message)s")
log = logging.getLogger("icecream.api")

_train_lock = threading.Lock()
_state = {"status": "starting", "error": None, "started": None}


def _train_and_load() -> dict:
    if not _train_lock.acquire(blocking=False):
        raise HTTPException(409, "Training is already in progress. Try again when it finishes.")
    _state.update(status="training", error=None, started=time.time())
    try:
        meta = run_training()
        registry.load()
        _state.update(status="ready")
        return meta
    except DatasetUnavailableError as exc:
        _state.update(status="error", error=str(exc))
        raise
    except Exception as exc:  # keep the API alive and report the failure
        log.exception("Training failed")
        _state.update(status="error", error=f"Training failed: {exc}")
        raise
    finally:
        _train_lock.release()


def _bootstrap() -> None:
    try:
        registry.load()
        _state.update(status="ready")
        log.info("Loaded trained models (best: %s)", registry.metadata["selection"]["best_model"])
    except ModelsNotReadyError:
        log.info("No trained models found in %s; training on the real dataset now...",
                 ", ".join(map(str, registry.search_dirs)))
        try:
            _train_and_load()
        except Exception:
            pass  # state already records the error


def _load_bundled() -> bool:
    """Serverless start-up: load the pre-trained models synchronously.

    Vercel freezes the instance between requests, so a background training
    thread would never finish. The trained artifacts are committed in
    backend/models/ and loading them takes well under a second.
    """
    if registry.ready:
        return True
    try:
        registry.load()
        _state.update(status="ready", error=None)
        return True
    except ModelsNotReadyError as exc:
        _state.update(status="error", error=f"{exc} Commit backend/models/ or call POST /api/retrain.")
    except Exception as exc:  # corrupt/incompatible artifacts
        log.exception("Could not load bundled models")
        _state.update(status="error", error=f"Could not load the trained models: {exc}")
    return False


if IS_SERVERLESS:
    _load_bundled()


@asynccontextmanager
async def lifespan(_: FastAPI):
    if not IS_SERVERLESS:
        threading.Thread(target=_bootstrap, daemon=True).start()
    yield


app = FastAPI(title="ICECREAM AI API", version="1.0.0", lifespan=lifespan,
              description="Ice cream sales prediction with four scikit-learn regressors trained on the Kaggle dataset.")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:4173", "http://127.0.0.1:4173",
                   *[o.strip() for o in os.getenv("CORS_ORIGINS", "").split(",") if o.strip()]],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


def _ensure_ready() -> None:
    if registry.ready:
        return
    if IS_SERVERLESS and _state["status"] != "training" and _load_bundled():
        return
    if _state["status"] == "error":
        raise HTTPException(503, _state["error"])
    raise HTTPException(503, "Models are training on the dataset. This takes about a minute on first start.")


@app.get("/api/health")
def health():
    if IS_SERVERLESS and not registry.ready and _state["status"] != "training":
        _load_bundled()
    meta = registry.metadata
    return {
        "status": "ok" if registry.ready else _state["status"],
        "models_loaded": registry.ready,
        "training": _state["status"] == "training",
        "error": _state["error"],
        "trained_at": meta["trained_at"] if meta else None,
        "best_model": MODEL_NAMES[meta["selection"]["best_model"]] if meta else None,
        "storage": registry.storage_info,
    }


@app.get("/api/dataset/info")
def dataset_info():
    _ensure_ready()
    return registry.dataset_info


def _metrics_payload() -> dict:
    meta = registry.metadata
    return {
        "trained_at": meta["trained_at"],
        "training_seconds": meta["training_seconds"],
        "target": meta["target"],
        "features": meta["features"],
        "split": meta["split"],
        "selection": meta["selection"],
        "best_model": meta["selection"]["best_model"],
        "models": meta["models"],
        "versions": meta["versions"],
    }


@app.get("/api/models/metrics")
def model_metrics():
    _ensure_ready()
    return _metrics_payload()


@app.get("/api/models/comparison")
def model_comparison():
    _ensure_ready()
    meta = registry.metadata
    best = next(m for m in meta["models"] if m["key"] == meta["selection"]["best_model"])
    ranking = []
    for key in meta["selection"]["ranking"]:
        m = next(x for x in meta["models"] if x["key"] == key)
        ranking.append({
            "key": key, "name": m["name"], "rank": m["rank"], "test_rank": m["test_rank"],
            "rmse": m["test"]["rmse"], "mae": m["test"]["mae"], "r2": m["test"]["r2"],
            "cv_r2_mean": m["cv"]["r2_mean"], "cv_r2_std": m["cv"]["r2_std"], "cv_rmse_mean": m["cv"]["rmse_mean"],
            "rmse_vs_best_pct": round(100 * (m["test"]["rmse"] / best["test"]["rmse"] - 1), 1),
            "overfit_gap_r2": round(m["train"]["r2"] - m["test"]["r2"], 4),
        })
    return {
        **_metrics_payload(),
        "ranking": ranking,
        "test_predictions_sample": meta["test_predictions_sample"],
        "residual_histograms": meta["residual_histograms"],
        "insights": meta["insights"],
        "demand_thresholds": meta["reference"]["demand_thresholds"],
    }


@app.post("/api/predict")
def predict(req: PredictRequest):
    _ensure_ready()
    allowed = registry.metadata["categories"].get(registry.role_map.get("rainfall"), [])
    if allowed and req.rainfall_intensity not in allowed:
        raise HTTPException(422, f"rainfall_intensity must be one of {allowed}")
    try:
        return registry.predict(req.by_role())
    except ModelsNotReadyError as exc:
        raise HTTPException(503, str(exc))
    except ValueError as exc:
        raise HTTPException(422, f"Invalid input: {exc}")


@app.post("/api/retrain", response_model=RetrainResponse)
def retrain():
    try:
        meta = _train_and_load()
    except DatasetUnavailableError as exc:
        raise HTTPException(503, str(exc))
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(500, f"Training failed: {exc}")
    storage = registry.storage_info
    return {
        "status": "retrained",
        "storage": storage,
        "note": ("Models were saved to temporary storage (/tmp). On serverless platforms this is per-instance and "
                 "is cleared on cold starts, so the retrained models may not persist between requests.")
        if storage["ephemeral"] else None,
        "trained_at": meta["trained_at"],
        "training_seconds": meta["training_seconds"],
        "best_model": MODEL_NAMES[meta["selection"]["best_model"]],
        "models": [{"key": m["key"], "name": m["name"], **m["test"], "cv_r2_mean": m["cv"]["r2_mean"]}
                   for m in meta["models"]],
    }


# Serve the production frontend build (npm run build) from the same origin, if present.
if FRONTEND_DIST.exists():
    app.mount("/assets", StaticFiles(directory=FRONTEND_DIST / "assets"), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(404, "Not found")
        candidate = (FRONTEND_DIST / full_path).resolve()
        if full_path and candidate.is_file() and candidate.is_relative_to(FRONTEND_DIST.resolve()):
            return FileResponse(candidate)
        return FileResponse(FRONTEND_DIST / "index.html")
