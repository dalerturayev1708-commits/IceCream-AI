# ICECREAM AI — Ice Cream Sales Prediction Platform

ICECREAM AI predicts a day's ice cream sales from the weather and the day type. Four scikit-learn regression models are trained on the real Kaggle dataset [`faraabbasi/ice-cream-sales-dataset`](https://www.kaggle.com/datasets/faraabbasi/ice-cream-sales-dataset). They are compared with hold-out metrics and 5-fold cross-validation, then served through a FastAPI backend to a React frontend. Each prediction plays out in an animated ice cream shop.

Every number in the UI comes from the trained models or the cleaned dataset. There are no hard-coded metrics, mocked responses or placeholder predictions.

---

## 1. Architecture

```
WebSiteAiModel/
├── backend/                     Python · FastAPI · scikit-learn
│   ├── config.py                paths, dataset id, split/CV constants
│   ├── data_loader.py           KaggleHub download + cache, CSV discovery, target identification
│   ├── data_cleaning.py         rule-based cleaning & validation → cleaning report
│   ├── data_analysis.py         EDA served to the Dataset Explorer
│   ├── preprocessing.py         feature typing + ColumnTransformer pipelines
│   ├── train.py                 tuning, CV, evaluation, diagnostics, persistence (CLI)
│   ├── prediction.py            model registry, predictions + explanations
│   ├── schemas.py               Pydantic request/response schemas
│   ├── main.py                  FastAPI app & endpoints
│   ├── models/                  generated: *.joblib, metadata.json, dataset_info.json
│   ├── tests/test_api.py        pytest API tests (real models, nothing mocked)
│   └── requirements.txt
├── frontend/                    React 19 · Vite · Framer Motion · Recharts · Lucide · vanilla CSS
│   ├── src/
│   │   ├── App.jsx              layout, hash routing, page transitions
│   │   ├── pages/               Home, Predict, Dashboard, Data, Learn
│   │   ├── sections/            predict/ dashboard/ data/ learn/ building blocks
│   │   ├── animations/          ShopScene (SVG ice cream shop), Customer, scene utils
│   │   ├── components/          Nav, StatTile, Segmented, ChartTooltip, Reveal, …
│   │   ├── hooks/               DataContext (API state), useCountUp, useHashRoute, …
│   │   ├── services/api.js      fetch client for the backend
│   │   ├── styles/              design tokens, global & component CSS
│   │   └── utils/               formatting, model colours
│   └── vite.config.js           dev proxy /api → http://127.0.0.1:8000
└── README.md
```

How the pieces connect: the browser talks only to `/api/*`. In development, Vite proxies those requests to FastAPI on port 8000. In production, FastAPI also serves the built frontend from `frontend/dist`, so a single server runs the whole app.

---

## 2. Installation

Requirements: **Python 3.10+** (tested on 3.13) and **Node.js 18+** (tested on 22).

```bash
# backend
cd backend
python -m venv .venv
.venv\Scripts\activate            # Windows  (macOS/Linux: source .venv/bin/activate)
pip install -r requirements.txt

# frontend
cd ../frontend
npm install
```

## 3. Start the backend

```bash
cd backend
python train.py                       # optional: downloads data, cleans, trains, prints the metrics table
uvicorn main:app --reload --port 8000
```

If no trained models exist, the API trains them automatically in a background thread on first start (about 25–40 s). The frontend shows a "training" screen until they are ready. API docs: http://localhost:8000/docs

## 4. Start the frontend

```bash
cd frontend
npm run dev                            # http://localhost:5173
```

Single-server production build:

```bash
cd frontend && npm run build
cd ../backend && uvicorn main:app --port 8000   # open http://localhost:8000
```

### Deploying to Vercel (frontend + backend in one project)

The repo is ready to import on Vercel as **one project** with the repository root as the Root Directory:

| File | Purpose |
|---|---|
| `vercel.json` | builds `frontend/` with Vite (`frontend/dist` is served as static files) and rewrites `/api/*` to the Python function |
| `api/index.py` | the Vercel Python function; it adds `backend/` to the import path and exposes the FastAPI `app` |
| `requirements.txt` (root) | runtime dependencies of the function, pinned to the versions the bundled models were trained with |
| `backend/models/` | pre-trained models, committed and loaded read-only at start-up (no training on cold start) |
| `backend/data/Ice-cream-sales-dataset.csv` | the dataset copy used by `POST /api/retrain` (KaggleHub is not installed on Vercel) |

Steps: push to GitHub → Vercel → **Add New… → Project** → import the repo → leave every setting at its default (the values come from `vercel.json`) → **Deploy**. No environment variables are needed. The frontend calls the API on the same domain (`/api/...`).

Serverless notes:

- The deployment bundle (`/var/task`) is read-only, so training output goes to `/tmp/icecream-ai/models` (override with `ICECREAM_MODELS_DIR`) and cross-validation runs with `n_jobs=1` because Lambda has no `/dev/shm`.
- **`/tmp` is ephemeral.** Models produced by `POST /api/retrain` live only in that one function instance and disappear on the next cold start; other instances keep serving the committed models. To change the models permanently, run `python train.py` locally and commit `backend/models/`.
- If you retrain locally with a newer scikit-learn, update the pins in the root `requirements.txt` to match, or the pickles may not load on Vercel.
- Optional: `CORS_ORIGINS` (comma-separated) if the frontend is hosted on a different domain and calls the API with `VITE_API_URL`.

### Dataset access

`data_loader.py` resolves the dataset in this order:

1. `ICECREAM_DATA_PATH` environment variable, if set.
2. **KaggleHub** `dataset_download("faraabbasi/ice-cream-sales-dataset")`. It is downloaded once and cached in `~/.cache/kagglehub`. All CSVs in the download are listed; if there are several, the most sales-like one is chosen by its column names rather than by taking the first file.
3. The KaggleHub on-disk cache, if the network is down.
4. A manually placed `Ice_cream_sales_data.csv` in the project root.

No fake data is ever generated. If every source fails, training stops with a `DatasetUnavailableError` that explains how to fix it. The API returns that message as a 503, and the frontend displays it. To fix: check your internet connection, run `kagglehub.login()` (or set `KAGGLE_USERNAME`/`KAGGLE_KEY`) if Kaggle asks for authentication, or download the CSV manually and save it as `Ice_cream_sales_data.csv` next to this README.

---

## 5. The machine learning pipeline

### 5.1 What the data actually is

| Column | Raw type | Role | Notes |
|---|---|---|---|
| `Temperature` | float | feature | °C, 391 missing, placeholder values −20 / 55 / 60 |
| `Humidity` | float | feature | %, 399 missing |
| `Is_Weekend` | int 0/1 | feature | no missing |
| `Rainfall_Intensity` | text | feature | 57% missing; 433 distinct values: `Light/Moderate/Heavy/Extreme` plus ~990 free-text measurements like `"25.5mm"` |
| `Sales_Revenue` | float | **target** | 179 missing; 50 values around 9,000–19,000 (≈10× normal) |

The target is identified from the column names: `Sales_Revenue` is the only numeric sales/revenue column. There is **no date column**, so date features and a chronological split don't apply (see 5.3).

A key finding: sales are **U-shaped in temperature**. They are lowest around 22 °C and high on both freezing and hot days. Pearson correlation summarises this as a single trend (r ≈ −0.56), while mutual information shows temperature is by far the most informative feature.

### 5.2 Cleaning (`data_cleaning.py`, shown in the Dataset Explorer)

| Step | Result |
|---|---|
| Validate types | text trimmed; `Is_Weekend` verified as a 0/1 flag; 0 infinite values |
| Remove exact duplicate rows | **99** removed (first occurrence kept), before the split |
| Drop missing target | **178** rows (a missing label cannot be imputed honestly) |
| Harmonise rainfall labels | 992 `"x.xmm"` values mapped to the dataset's own ordered labels using equal-width bands of the 0–50 mm range (Light <12.5, Moderate <25, Heavy <37.5, Extreme ≤50). Missing values are treated as **"None" (no rain recorded)**, not the most frequent label: they cover 57% of days and have the highest average sales, consistent with dry weather. |
| Neutralise placeholder values | 20 temperatures (−20, 55, 60) are exact repeats separated from the real range (−5…43 °C) by 12–17 °C gaps, so they are set to missing and imputed. −5 is kept because it is continuous with the data. |
| Remove gross target errors | **50** rows with robust z-score > 10 (8,791–19,001; the largest kept value is 2,340 at z = 5.7) |
| Outliers kept | 419 high-sales days beyond the IQR fence are real: they cluster on very cold days (the U-shape), so they are reported and kept |

The result is **20,100 → 19,773 rows**. Remaining gaps in Temperature and Humidity are imputed **inside the pipelines**.

### 5.3 Split and leakage control

- `train_test_split(test_size=0.2, random_state=42)` gives 15,818 training rows and 3,955 test rows. Rows are independent days with no timestamp, so a shuffled split cannot leak future information. A chronological split would only be required if dates existed.
- All learned preprocessing lives in scikit-learn `Pipeline` + `ColumnTransformer`:
  - continuous features: `SimpleImputer(median)` (+ `StandardScaler` for Linear Regression and KNN)
  - `Is_Weekend`: `SimpleImputer(most_frequent)`
  - rainfall: `SimpleImputer(constant="None")` → `OneHotEncoder` (baseline category dropped for Linear Regression)
- Pipelines are fitted on training data only, and cross-validation re-fits them inside each fold. The test set is used once, for final scoring.

### 5.4 Models, tuning and evaluation

`KFold(5, shuffle=True, random_state=42)` on the training set is used for both GridSearchCV tuning and the reported CV scores.

| Model | Tuned hyper-parameters | Test MAE | Test RMSE | Test R² | CV R² (mean ± std) |
|---|---|---:|---:|---:|---:|
| **Random Forest** | 150 trees, `max_depth=16`, `min_samples_leaf=5` | **48.0** | **70.7** | **0.950** | **0.947 ± 0.003** |
| Decision Tree | `max_depth=12`, `min_samples_leaf=10` | 53.2 | 78.6 | 0.938 | 0.936 ± 0.002 |
| KNN Regressor | `n_neighbors=10`, `weights="distance"`, scaled | 54.4 | 85.1 | 0.927 | 0.921 ± 0.004 |
| Linear Regression | OLS, scaled + one-hot | 206.9 | 254.0 | 0.352 | 0.346 ± 0.011 |

**Best model: Random Forest.** It is selected by the lowest mean cross-validated RMSE (tie-break: MAE), so the test set isn't used for selection. The hold-out test ranking is identical. Linear Regression underfits because a straight line cannot follow the U-shaped temperature effect. KNN with distance weighting memorises its training days (train R² ≈ 1.0), which shows why only held-out scores matter. Scaling improves KNN modestly here (CV R² 0.916 → 0.921) because Temperature and Humidity happen to have similar spreads.

Saved artifacts (`backend/models/`): one `.joblib` pipeline per model, `training_reference.joblib` (training rows for KNN neighbour look-ups), `metadata.json` (metrics, CV folds, diagnostics) and `dataset_info.json` (EDA and the cleaning report). Each file is written atomically, so a retrain never leaves a half-written file.

Extra diagnostics computed during training and shown in the UI: a validation curve over tree depth (under- vs over-fitting), the KNN scaled-vs-unscaled experiment, permutation importance for all four models, predicted-vs-actual and residual distributions, each model's response curve over temperature, the tree's top splits and Linear Regression's coefficients in real units.

---

## 6. How a prediction works

`POST /api/predict`

```json
{ "temperature": 31.5, "humidity": 58, "is_weekend": true, "rainfall_intensity": "None" }
```

Inputs are validated by Pydantic: temperature −30…50 °C, humidity 0–100, rainfall one of `None/Light/Moderate/Heavy/Extreme`, and unknown fields are rejected. The same fitted pipelines used in evaluation are loaded, so preprocessing is identical at inference. The response contains:

- `predictions`: all four models with their test MAE/RMSE/R², and `best_model` (the headline number).
- `demand`: LOW / MODERATE / HIGH from **transparent relative thresholds**, the 33rd and 67th percentiles of training-set sales (670 and 934), plus the prediction's percentile.
- `agreement`: the spread of the four predictions compared with the best model's test RMSE (≤1× strong, ≤2.5× partial, otherwise disagree), the most divergent model, and whether the other three agree. This is a consistency check, **not a statistical confidence**, and the UI says so.
- `explanation`: sentences built from training-set statistics for the input's temperature band, rainfall level and day type.
- `temperature_curve`: every model's prediction across the temperature range with the other inputs held fixed.
- `model_explanations`: the Linear Regression term-by-term contributions, the decision path through the tree, the spread of the forest's 150 individual trees, and the KNN regressor's nearest training days.

The **cinematic sequence** works like this. Four scoops stack on a cone while the request runs (the last waits for the real response). Then the shop scene opens with the sky, rain, clothing, frost, sun and weekend lights matching the inputs. The queue length and serving pace follow the predicted demand: up to 2 customers for LOW, 4 for MODERATE, 7 for HIGH. A counter animates to the predicted value, and the full result card is revealed. The sequence has Skip and Replay buttons, and with `prefers-reduced-motion` it shows the final state without movement.

## 7. API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | status, whether models are loaded, training state, best model |
| GET | `/api/dataset/info` | columns, dtypes, preview, statistics, distributions, correlations, cleaning report |
| GET | `/api/models/metrics` | MAE/RMSE/R², CV scores and folds, hyper-parameters, split, selection rule |
| GET | `/api/models/comparison` | ranking + test predictions sample, residuals, importances, diagnostics |
| POST | `/api/predict` | predictions from all four models with explanations |
| POST | `/api/retrain` | re-run the full pipeline on the dataset and hot-reload the models (409 if already running) |

## 8. Testing

```bash
cd backend
python -m pytest -q        # 11 tests: health, dataset info, metrics, comparison, predict, input validation
```

Also verified during development: training from a fresh KaggleHub download, retraining through the API (deterministic, identical metrics), the dataset-unavailable error message, `npm run build`, and headless-browser runs of every page at 1440 px and 390 px with no console errors or horizontal overflow, including the prediction sequence with and without reduced motion.

## 9. Limitations

- **Dataset scope.** The data has four features and no dates, location or prices, so the models cannot capture seasonality, holidays, trends or promotions. "Sales" is `Sales_Revenue` in the dataset's unspecified currency unit.
- **The U-shape is inherited from the data.** High sales on freezing days are unusual for real ice cream shops. The models faithfully learn what this dataset contains, and that pattern may not transfer to real businesses.
- **Cleaning assumptions.** Missing rainfall means "no rain recorded", and `"mm"` values are mapped with equal-width bands because the dataset doesn't define the categories in millimetres. Both choices are documented and shown in the UI.
- **Extrapolation.** Training temperatures span −5 … 43 °C. The API accepts −30 … 50 °C but warns outside the training range: trees and KNN flatten out there, and Linear Regression extends a straight line.
- **Slightly optimistic CV.** Tuned models' CV scores come from the same folds used for tuning. The hold-out test scores are the unbiased estimate.
- **No uncertainty intervals.** Model agreement and tree spread are shown for transparency, but they are not confidence intervals.
- **Illustrated scene.** The shop is a hand-built layered SVG with Framer Motion and CSS animation, not licensed photography. That keeps it fast, responsive, offline-capable and fully reactive to the inputs.
