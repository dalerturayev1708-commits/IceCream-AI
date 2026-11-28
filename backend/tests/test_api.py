"""API tests. Run from backend/:  python -m pytest -q

They use the models already trained in backend/models (run `python train.py` first)
and exercise the real endpoints. Nothing is mocked.
"""
import sys
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from main import app  # noqa: E402
from prediction import registry  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        for _ in range(240):
            if registry.ready:
                break
            time.sleep(0.5)
        assert registry.ready, "models did not load"
        yield c


def test_health(client):
    r = client.get("/api/health").json()
    assert r["status"] == "ok" and r["models_loaded"]


def test_dataset_info(client):
    d = client.get("/api/dataset/info").json()
    assert d["target"] == "Sales_Revenue"
    assert set(d["features"]) == {"Temperature", "Humidity", "Is_Weekend", "Rainfall_Intensity"}
    rep = d["cleaning_report"]
    assert rep["original_rows"] == 20100
    assert rep["final_rows"] == rep["original_rows"] - rep["rows_removed"]
    assert rep["duplicates"]["count"] > 0


def test_metrics(client):
    m = client.get("/api/models/metrics").json()
    assert len(m["models"]) == 4
    for model in m["models"]:
        for k in ("mae", "rmse", "r2"):
            assert k in model["test"]
        assert len(model["cv"]["r2_folds"]) == 5
    assert m["best_model"] in {x["key"] for x in m["models"]}


def test_comparison(client):
    c = client.get("/api/models/comparison").json()
    assert [r["rank"] for r in c["ranking"]] == [1, 2, 3, 4]
    assert c["insights"]["response_curves"]


def test_predict(client):
    r = client.post("/api/predict", json={"temperature": 32, "humidity": 55, "is_weekend": True,
                                          "rainfall_intensity": "None"})
    assert r.status_code == 200, r.text
    p = r.json()
    assert len(p["predictions"]) == 4
    assert p["demand"]["level"] in {"LOW", "MODERATE", "HIGH"}
    assert p["best_model"]["prediction"] == next(x["prediction"] for x in p["predictions"] if x["is_best"])
    assert p["model_explanations"]["knn"]["neighbors"]


def test_predict_responds_to_inputs(client):
    base = {"humidity": 60, "is_weekend": False, "rainfall_intensity": "None"}
    mild = client.post("/api/predict", json={**base, "temperature": 20}).json()["best_model"]["prediction"]
    hot = client.post("/api/predict", json={**base, "temperature": 38}).json()["best_model"]["prediction"]
    assert hot > mild  # the dataset's U-shape: hot days sell more than mild ones


@pytest.mark.parametrize("payload", [
    {"temperature": 99, "humidity": 50, "is_weekend": False},
    {"temperature": 20, "humidity": 150, "is_weekend": False},
    {"temperature": 20, "humidity": 50, "is_weekend": False, "rainfall_intensity": "Snow"},
    {"temperature": 20, "humidity": 50},
    {"temperature": 20, "humidity": 50, "is_weekend": False, "unknown_field": 1},
])
def test_predict_validation(client, payload):
    assert client.post("/api/predict", json=payload).status_code == 422
