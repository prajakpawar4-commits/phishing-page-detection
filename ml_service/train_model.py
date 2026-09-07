import json
import os
from datetime import datetime
from typing import Dict, List, Tuple

import joblib
import lightgbm as lgb
import numpy as np
import pandas as pd

from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
    precision_recall_curve,
)
from sklearn.model_selection import train_test_split, cross_val_predict


# ============================================================
# PATHS
# ============================================================

ROOT = os.path.dirname(os.path.abspath(__file__))

CSV_PATH = os.path.join(
    ROOT,
    "..",
    "synthetic_merged_dataset_7k.csv"
)

MODEL_PATH = os.path.join(ROOT, "model.joblib")
FEATURES_PATH = os.path.join(ROOT, "features.joblib")
METADATA_PATH = os.path.join(ROOT, "model_metadata.joblib")
METRICS_PATH = os.path.join(ROOT, "metrics.json")
FEATURE_IMPORTANCE_PATH = os.path.join(
    ROOT,
    "feature_importances.csv"
)


# ============================================================
# LABEL MAPPING
# ============================================================

LABEL_MAP = {
    "phishing": 1,
    "malicious": 1,

    "legitimate": 0,
    "benign": 0,
    "safe": 0
}


# ============================================================
# LOAD DATASET
# ============================================================

def load_dataset(csv_path: str = CSV_PATH) -> pd.DataFrame:

    if not os.path.exists(csv_path):
        raise FileNotFoundError(
            f"Dataset not found:\n{csv_path}"
        )

    print(f"\nLoading dataset:")
    print(csv_path)

    df = pd.read_csv(csv_path)

    print(f"Original rows: {len(df)}")
    print(f"Columns: {len(df.columns)}")

    if "url" not in df.columns:
        raise ValueError(
            "Dataset must contain a 'url' column."
        )

    if "label" not in df.columns:
        raise ValueError(
            "Dataset must contain a 'label' column."
        )

    df = df.copy()

    # Convert text labels to 0/1
    if not pd.api.types.is_numeric_dtype(df["label"]):

        df["label"] = (
            df["label"]
            .astype(str)
            .str.strip()
            .str.lower()
            .map(LABEL_MAP)
        )

    if df["label"].isna().any():

        invalid = df.loc[
            df["label"].isna(),
            "label"
        ]

        raise ValueError(
            f"Invalid labels found: {invalid.tolist()}"
        )

    df["label"] = df["label"].astype(int)

    # Only binary classification
    if not set(df["label"].unique()).issubset({0, 1}):

        raise ValueError(
            "Labels must contain only 0 and 1."
        )

    return df


# ============================================================
# CLEAN DATA
# ============================================================

def clean_dataset(
    df: pd.DataFrame
) -> Tuple[pd.DataFrame, int, int]:

    before = len(df)

    # Remove empty URLs
    df["url"] = (
        df["url"]
        .fillna("")
        .astype(str)
        .str.strip()
    )

    df = df[df["url"] != ""]

    # Remove duplicate URLs
    df = df.drop_duplicates(
        subset=["url"],
        keep="first"
    )

    # Remove complete duplicate rows
    df = df.drop_duplicates()

    df = df.reset_index(drop=True)

    after = len(df)

    print("\nDataset cleaning:")
    print(f"Rows before cleaning: {before}")
    print(f"Rows after cleaning:  {after}")
    print(f"Duplicates removed:   {before - after}")

    return df, before, after


# ============================================================
# ADD EXTRA URL FEATURES
# ============================================================

def compute_path_entropy(path: str) -> float:

    if not path:
        return 0.0

    from collections import Counter
    import math

    counts = Counter(path)
    total = len(path)

    entropy = 0.0

    for count in counts.values():

        probability = count / total

        entropy -= (
            probability *
            math.log2(probability)
        )

    return float(entropy)


def compute_vowel_consonant_ratio(
    text: str
) -> float:

    if not text:
        return 0.0

    text = text.lower()

    vowels = sum(
        1
        for c in text
        if c in "aeiou"
    )

    consonants = sum(
        1
        for c in text
        if c.isalpha()
        and c not in "aeiou"
    )

    if consonants == 0:
        return float(vowels)

    return float(vowels) / float(consonants)


def augment_with_extra_features(
    df: pd.DataFrame
) -> pd.DataFrame:

    from urllib.parse import urlparse

    brand_tokens = [
        "paypal",
        "apple",
        "google",
        "amazon",
        "microsoft",
        "bank",
        "facebook",
        "instagram",
        "github",
        "login",
        "verify",
        "secure",
        "account"
    ]

    suspicious_tlds = {
        ".xyz",
        ".top",
        ".club",
        ".info",
        ".biz",
        ".tk",
        ".ml",
        ".ga",
        ".cf"
    }

    extra_columns = {
        "path_entropy": [],
        "vowel_consonant_ratio": [],
        "brand_token_match": [],
        "tld_suspicious": [],
        "path_length": [],
        "has_www": [],
        "url_length": [],
        "domain_length": [],
        "subdomain_count": [],
        "has_ip_address": [],
        "has_at_symbol": [],
        "has_dash": [],
        "has_double_slash_path": [],
        "has_https": [],
    }

    for raw_url in df["url"]:

        url = str(raw_url).strip()

        parse_url = url

        if not parse_url.startswith(
            ("http://", "https://")
        ):
            parse_url = "http://" + parse_url

        parsed = urlparse(parse_url)

        domain = parsed.hostname or ""
        path = parsed.path or ""

        full_text = (
            domain +
            path +
            (parsed.query or "")
        ).lower()

        # TLD
        tld = ""

        if "." in domain:
            tld = "." + domain.rsplit(
                ".",
                1
            )[-1]

        # Subdomains
        domain_parts = [
            p for p in domain.split(".")
            if p
        ]

        subdomain_count = max(
            0,
            len(domain_parts) - 2
        )

        # IP detection
        import re

        has_ip = int(
            re.fullmatch(
                r"\d{1,3}(\.\d{1,3}){3}",
                domain
            )
            is not None
        )

        extra_columns[
            "path_entropy"
        ].append(
            compute_path_entropy(path)
        )

        extra_columns[
            "vowel_consonant_ratio"
        ].append(
            compute_vowel_consonant_ratio(
                full_text
            )
        )

        extra_columns[
            "brand_token_match"
        ].append(
            int(
                any(
                    token in full_text
                    for token in brand_tokens
                )
            )
        )

        extra_columns[
            "tld_suspicious"
        ].append(
            int(
                tld.lower()
                in suspicious_tlds
            )
        )

        extra_columns[
            "path_length"
        ].append(
            len(path)
        )

        extra_columns[
            "has_www"
        ].append(
            int(
                domain.lower().startswith(
                    "www."
                )
            )
        )

        extra_columns[
            "url_length"
        ].append(
            len(url)
        )

        extra_columns[
            "domain_length"
        ].append(
            len(domain)
        )

        extra_columns[
            "subdomain_count"
        ].append(
            subdomain_count
        )

        extra_columns[
            "has_ip_address"
        ].append(
            has_ip
        )

        extra_columns[
            "has_at_symbol"
        ].append(
            int("@" in url)
        )

        extra_columns[
            "has_dash"
        ].append(
            int("-" in domain)
        )

        extra_columns[
            "has_double_slash_path"
        ].append(
            int("//" in path)
        )

        extra_columns[
            "has_https"
        ].append(
            int(
                parsed.scheme.lower()
                == "https"
            )
        )

    # Add only missing columns
    for name, values in extra_columns.items():

        if name not in df.columns:

            df[name] = values

    return df


# ============================================================
# FEATURE COLUMNS
# ============================================================

def get_feature_columns(
    df: pd.DataFrame
) -> List[str]:

    excluded = {
        "url",
        "label"
    }

    return [
        column
        for column in df.columns
        if column not in excluded
    ]


# ============================================================
# FEATURE MATRIX
# ============================================================

def prepare_feature_matrix(
    df: pd.DataFrame,
    feature_columns: List[str]
) -> pd.DataFrame:

    missing = [
        column
        for column in feature_columns
        if column not in df.columns
    ]

    if missing:

        raise ValueError(
            "Missing feature columns:\n"
            + "\n".join(missing)
        )

    X = df[
        feature_columns
    ].copy()

    for column in feature_columns:

        if not pd.api.types.is_numeric_dtype(
            X[column]
        ):

            X[column] = pd.to_numeric(
                X[column],
                errors="coerce"
            )

    X = X.replace(
        [np.inf, -np.inf],
        np.nan
    )

    X = X.fillna(0)

    X = X.astype(float)

    return X


# ============================================================
# BUILD MODEL
# ============================================================

def build_model():

    return lgb.LGBMClassifier(

        objective="binary",

        n_estimators=300,

        learning_rate=0.03,

        num_leaves=31,

        max_depth=-1,

        min_child_samples=30,

        subsample=0.9,

        colsample_bytree=0.9,

        reg_alpha=0.2,

        reg_lambda=0.2,

        random_state=42,

        n_jobs=-1,

        verbosity=-1
    )


# ============================================================
# EVALUATION
# ============================================================

def evaluate_model(
    y_true,
    y_pred,
    y_prob
):

    tn, fp, fn, tp = confusion_matrix(
        y_true,
        y_pred,
        labels=[0, 1]
    ).ravel()

    return {

        "accuracy":
            float(
                accuracy_score(
                    y_true,
                    y_pred
                )
            ),

        "precision":
            float(
                precision_score(
                    y_true,
                    y_pred,
                    zero_division=0
                )
            ),

        "recall":
            float(
                recall_score(
                    y_true,
                    y_pred,
                    zero_division=0
                )
            ),

        "f1_score":
            float(
                f1_score(
                    y_true,
                    y_pred,
                    zero_division=0
                )
            ),

        "roc_auc":
            float(
                roc_auc_score(
                    y_true,
                    y_prob
                )
            ),

        "false_negative_rate":
            float(
                fn / (fn + tp)
                if (fn + tp) > 0
                else 0
            ),

        "true_positives": int(tp),

        "false_positives": int(fp),

        "true_negatives": int(tn),

        "false_negatives": int(fn)
    }


# ============================================================
# SAVE FEATURE IMPORTANCE
# ============================================================

def save_feature_importances(
    model,
    feature_columns
):

    importances = model.feature_importances_

    importance_df = pd.DataFrame({

        "feature":
            feature_columns,

        "importance":
            importances
    })

    importance_df = importance_df.sort_values(
        "importance",
        ascending=False
    )

    importance_df.to_csv(
        FEATURE_IMPORTANCE_PATH,
        index=False
    )


# ============================================================
# MAIN TRAINING
# ============================================================

def main():

    print("\n" + "=" * 60)
    print("PHISHING DETECTION MODEL TRAINING")
    print("=" * 60)

    # --------------------------------------------------------
    # Load
    # --------------------------------------------------------

    df = load_dataset()

    # --------------------------------------------------------
    # Clean
    # --------------------------------------------------------

    df, rows_before, rows_after = clean_dataset(df)

    # --------------------------------------------------------
    # Add URL features
    # --------------------------------------------------------

    df = augment_with_extra_features(df)

    # --------------------------------------------------------
    # Features
    # --------------------------------------------------------

    feature_columns = get_feature_columns(df)

    print("\nFeature count:")
    print(len(feature_columns))

    print("\nFeatures:")

    for i, feature in enumerate(
        feature_columns,
        start=1
    ):

        print(
            f"{i:02d}. {feature}"
        )

    # --------------------------------------------------------
    # Matrix
    # --------------------------------------------------------

    X = prepare_feature_matrix(
        df,
        feature_columns
    )

    y = df["label"].values

    print("\nClass distribution:")

    print(
        pd.Series(y)
        .value_counts()
        .sort_index()
    )

    # --------------------------------------------------------
    # Split
    # --------------------------------------------------------

    X_train, X_test, y_train, y_test = train_test_split(

        X,
        y,

        test_size=0.20,

        random_state=42,

        stratify=y
    )

    print("\nSplit:")
    print("Training:", len(X_train))
    print("Testing :", len(X_test))

    # --------------------------------------------------------
    # Train holdout model
    # --------------------------------------------------------

    model = build_model()

    print("\nTraining model...")

    model.fit(
        X_train,
        y_train
    )

    # --------------------------------------------------------
    # Test probabilities
    # --------------------------------------------------------

    test_probabilities = model.predict_proba(
        X_test
    )[:, 1]

    # --------------------------------------------------------
    # Default threshold
    # --------------------------------------------------------

    test_predictions = (
        test_probabilities >= 0.5
    ).astype(int)

    metrics = evaluate_model(
        y_test,
        test_predictions,
        test_probabilities
    )

    print("\n" + "=" * 60)
    print("TEST RESULTS - THRESHOLD 0.50")
    print("=" * 60)

    print(
        json.dumps(
            metrics,
            indent=2
        )
    )

    print("\nClassification report:")

    print(
        classification_report(
            y_test,
            test_predictions,
            digits=4
        )
    )

    # --------------------------------------------------------
    # Cross-validation probabilities
    # --------------------------------------------------------

    print("\nCalculating cross-validation probabilities...")

    cv_model = build_model()

    cv_probabilities = cross_val_predict(

        cv_model,

        X,

        y,

        cv=5,

        method="predict_proba",

        n_jobs=1
    )[:, 1]

    # --------------------------------------------------------
    # Find threshold
    # --------------------------------------------------------

    precision, recall, thresholds = (
        precision_recall_curve(
            y,
            cv_probabilities
        )
    )

    desired_recall = 0.995

    selected_threshold = 0.5

    candidates = []

    for threshold, rec, prec in zip(
        thresholds,
        recall[:-1],
        precision[:-1]
    ):

        if rec >= desired_recall:

            candidates.append(
                (
                    float(threshold),
                    float(rec),
                    float(prec)
                )
            )

    if candidates:

        # Highest precision while
        # maintaining desired recall

        candidates.sort(
            key=lambda x: (
                -x[2],
                -x[1],
                x[0]
            )
        )

        selected_threshold = candidates[0][0]

    print("\nSelected prediction threshold:")

    print(
        selected_threshold
    )

    # --------------------------------------------------------
    # Train FINAL MODEL
    # --------------------------------------------------------

    print("\nTraining final model on full dataset...")

    final_model = build_model()

    final_model.fit(
        X,
        y
    )

    # --------------------------------------------------------
    # Save model
    # --------------------------------------------------------

    joblib.dump(
        final_model,
        MODEL_PATH
    )

    joblib.dump(
        feature_columns,
        FEATURES_PATH
    )

    # --------------------------------------------------------
    # Save metadata
    # --------------------------------------------------------

    metadata = {

        "model_version":
            "2.0",

        "trained_at":
            datetime.utcnow().isoformat()
            + "Z",

        "feature_order":
            feature_columns,

        "feature_count":
            len(feature_columns),

        "training_rows":
            len(X),

        "duplicate_rows_removed":
            rows_before - rows_after,

        "prediction_threshold":
            float(selected_threshold)
    }

    joblib.dump(
        metadata,
        METADATA_PATH
    )

    # --------------------------------------------------------
    # Feature importance
    # --------------------------------------------------------

    save_feature_importances(
        final_model,
        feature_columns
    )

    # --------------------------------------------------------
    # Save metrics
    # --------------------------------------------------------

    metrics.update({

        "rows_before_cleaning":
            rows_before,

        "rows_after_cleaning":
            rows_after,

        "train_size":
            len(X_train),

        "test_size":
            len(X_test),

        "feature_count":
            len(feature_columns),

        "prediction_threshold":
            float(selected_threshold)
    })

    with open(
        METRICS_PATH,
        "w",
        encoding="utf-8"
    ) as file:

        json.dump(
            metrics,
            file,
            indent=2
        )

    # --------------------------------------------------------
    # Finished
    # --------------------------------------------------------

    print("\n" + "=" * 60)
    print("TRAINING COMPLETE")
    print("=" * 60)

    print(
        "\nSaved:"
    )

    print(
        "model.joblib"
    )

    print(
        "features.joblib"
    )

    print(
        "model_metadata.joblib"
    )

    print(
        "metrics.json"
    )

    print(
        "feature_importances.csv"
    )

    print(
        f"\nPrediction threshold: "
        f"{selected_threshold:.6f}"
    )


# ============================================================
# RUN
# ============================================================

if __name__ == "__main__":
    main()