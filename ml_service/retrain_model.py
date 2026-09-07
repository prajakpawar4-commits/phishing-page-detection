import json
import os
import sys
from time import time

import joblib
import numpy as np
import pandas as pd
from lightgbm import LGBMClassifier
from sklearn.model_selection import StratifiedKFold
from sklearn.metrics import accuracy_score, roc_auc_score


def main():
    root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    csv_path = os.path.join(root, "synthetic_merged_dataset_7k.csv")
    model_out = os.path.join(os.path.dirname(__file__), "model.joblib")
    features_out = os.path.join(os.path.dirname(__file__), "features.joblib")
    metrics_out = os.path.join(os.path.dirname(__file__), "metrics.json")

    if not os.path.exists(csv_path):
        print(f"CSV not found at {csv_path}")
        sys.exit(2)

    df = pd.read_csv(csv_path)

    # Drop exact duplicate rows and duplicate URLs (keep first)
    before = df.shape[0]
    df = df.drop_duplicates()
    if "url" in df.columns:
        df = df.drop_duplicates(subset=["url"], keep="first")
    after = df.shape[0]

    print(f"Rows before: {before}, after dropping dups: {after}")

    if "label" not in df.columns:
        print("No label column")
        sys.exit(2)

    # Robust label handling: support numeric labels (0/1) or string labels
    lbl = df["label"]
    if pd.api.types.is_numeric_dtype(lbl):
        y = lbl.astype(int).values
    else:
        mapping = {"phishing": 1, "legitimate": 0, "malicious": 1, "benign": 0}
        y = lbl.map(mapping).fillna(0).astype(int).values
    print('Label distribution after mapping:', dict(pd.Series(y).value_counts().to_dict()))

    # feature columns: all except url and label
    feature_cols = [c for c in df.columns if c not in ("url", "label")]
    X = df[feature_cols].copy()
    # coerce non-numeric to label-encoded numeric
    for col in X.columns:
        if not pd.api.types.is_numeric_dtype(X[col]):
            X[col] = X[col].fillna("__nan__").astype(str)
            X[col] = pd.factorize(X[col])[0]
    X = X.fillna(0).astype(float).values

    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    accs = []
    aucs = []
    fold = 0
    t0 = time()
    for train_idx, test_idx in skf.split(X, y):
        fold += 1
        X_train, X_test = X[train_idx], X[test_idx]
        y_train, y_test = y[train_idx], y[test_idx]
        model = LGBMClassifier(random_state=42, n_estimators=200)
        model.fit(X_train, y_train)
        preds = model.predict(X_test)
        probs = model.predict_proba(X_test)[:, 1]
        acc = float(accuracy_score(y_test, preds))
        try:
            auc = float(roc_auc_score(y_test, probs))
        except Exception:
            auc = None
        accs.append(acc)
        aucs.append(auc if auc is not None else 0.0)
        print(f"Fold {fold}: acc={acc:.4f}, auc={auc}")

    # Train final model on all data
    final = LGBMClassifier(random_state=42, n_estimators=400)
    final.fit(X, y)
    joblib.dump(final, model_out)
    joblib.dump(feature_cols, features_out)

    metrics = {
        "rows_after_dedup": int(after),
        "cv_accuracy_mean": float(np.mean(accs)),
        "cv_accuracy_std": float(np.std(accs)),
        "cv_roc_auc_mean": float(np.mean(aucs)),
        "cv_roc_auc_std": float(np.std(aucs)),
        "training_time_seconds": time() - t0,
        "feature_count": len(feature_cols),
    }

    with open(metrics_out, "w", encoding="utf-8") as f:
        json.dump(metrics, f, indent=2)

    print(f"Model saved to {model_out}")
    print(f"Features saved to {features_out}")
    print(f"Metrics written to {metrics_out}")


if __name__ == "__main__":
    main()
