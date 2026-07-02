import json
import os
import sys
from collections import defaultdict
import numpy as np
import pandas as pd
from sklearn.preprocessing import LabelEncoder
from sklearn.metrics import roc_auc_score


def safe_auc(y_true, x):
    try:
        if np.unique(x).size <= 1:
            return None
        return float(roc_auc_score(y_true, x))
    except Exception:
        return None


def main():
    root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    csv_path = os.path.join(root, "synthetic_merged_dataset_7k.csv")
    out_path = os.path.join(os.path.dirname(__file__), "audit_report.json")

    if not os.path.exists(csv_path):
        print(f"CSV not found at {csv_path}")
        sys.exit(2)

    df = pd.read_csv(csv_path)
    report = {
        "csv_path": csv_path,
        "rows": int(df.shape[0]),
        "cols": int(df.shape[1]),
        "duplicate_url_count": 0,
        "url_label_conflicts": 0,
        "feature_auc": {},
        "high_auc_features": [],
    }

    # Basic duplicates check on url
    if "url" in df.columns:
        dup_mask = df.duplicated(subset=["url"], keep=False)
        report["duplicate_url_count"] = int(dup_mask.sum())

        # conflicts: same url with different label
        conflicts = 0
        grouped = df.groupby("url")["label"].nunique()
        conflicts = int((grouped > 1).sum())
        report["url_label_conflicts"] = conflicts

    # Prepare y
    if "label" not in df.columns:
        print("No 'label' column found in CSV.")
        sys.exit(2)

    le = LabelEncoder()
    y = le.fit_transform(df["label"]).astype(int)

    # Evaluate each candidate feature
    for col in df.columns:
        if col in ("url", "label"):
            continue
        series = df[col]
        # convert booleans/ints/floats as-is; for objects try label encoding
        if pd.api.types.is_numeric_dtype(series):
            x = series.fillna(series.mean()).astype(float).values
        else:
            # small cardinality categorical -> label encode, otherwise use hashed ordinals
            try:
                ser = series.fillna("__nan__").astype(str)
                if ser.nunique() <= 1000:
                    x = LabelEncoder().fit_transform(ser).astype(float)
                else:
                    # fallback: hash to int
                    x = ser.apply(lambda s: hash(s) % (2 ** 20)).astype(float).values
            except Exception:
                continue

        auc = safe_auc(y, x)
        if auc is not None:
            report["feature_auc"][col] = auc

    # Find features with very high AUC
    high = [(c, a) for c, a in report["feature_auc"].items() if a >= 0.98]
    high_sorted = sorted(high, key=lambda t: -t[1])
    report["high_auc_features"] = [{"feature": c, "auc": float(a)} for c, a in high_sorted]

    # Also check for perfect single-value predictors
    perfect = [(c, a) for c, a in report["feature_auc"].items() if a >= 0.999999]
    report["perfect_features"] = [{"feature": c, "auc": float(a)} for c, a in perfect]

    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)

    print(f"Audit written to {out_path}")


if __name__ == "__main__":
    main()
