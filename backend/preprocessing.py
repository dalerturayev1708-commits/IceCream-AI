"""Feature typing and scikit-learn preprocessing pipelines.

Every transformer that learns something (imputer medians, scaler mean/std,
one-hot categories) lives inside a Pipeline. That pipeline is fitted only on
training data, and cross-validation re-fits it on each training fold.
"""
from __future__ import annotations

import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from config import NO_EVENT_LABEL


def infer_feature_types(df: pd.DataFrame, features: list[str]) -> dict:
    """Classify features as continuous, binary or categorical from the data itself."""
    types = {"continuous": [], "binary": [], "categorical": []}
    for col in features:
        s = df[col]
        if pd.api.types.is_numeric_dtype(s):
            uniques = set(pd.unique(s.dropna()))
            (types["binary"] if uniques <= {0, 1} else types["continuous"]).append(col)
        else:
            types["categorical"].append(col)
    return types


def build_preprocessor(types: dict, categories: dict[str, list[str]], *, scale: bool, drop_first: bool = False) -> ColumnTransformer:
    """Build a ColumnTransformer.

    scale       – standardise continuous features (required for KNN distances,
                  makes linear coefficients comparable).
    drop_first  – drop the baseline category ('None') for Linear Regression to
                  avoid perfect multicollinearity with the intercept.
    """
    cont_steps = [("impute", SimpleImputer(strategy="median"))]
    if scale:
        cont_steps.append(("scale", StandardScaler()))
    transformers = []
    if types["continuous"]:
        transformers.append(("continuous", Pipeline(cont_steps), types["continuous"]))
    if types["binary"]:
        transformers.append(("binary", SimpleImputer(strategy="most_frequent"), types["binary"]))
    if types["categorical"]:
        cats = [categories[c] for c in types["categorical"]]
        transformers.append((
            "categorical",
            Pipeline([
                ("impute", SimpleImputer(strategy="constant", fill_value=NO_EVENT_LABEL)),
                ("onehot", OneHotEncoder(categories=cats, drop="first" if drop_first else None,
                                         handle_unknown="error", sparse_output=False)),
            ]),
            types["categorical"],
        ))
    return ColumnTransformer(transformers, verbose_feature_names_out=False)
