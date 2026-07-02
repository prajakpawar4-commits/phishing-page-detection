import os
import re
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report, accuracy_score
import lightgbm as lgb
import joblib

ROOT = os.path.dirname(__file__)
CSV_PATH = os.path.join(ROOT, '..', 'synthetic_merged_dataset_7k.csv')
MODEL_PATH = os.path.join(ROOT, 'model.joblib')
FEATURES_PATH = os.path.join(ROOT, 'features.joblib')


def main():
    df = pd.read_csv(CSV_PATH)
    if 'label' not in df.columns:
        raise RuntimeError('CSV must contain a `label` column')

    X = df.drop(columns=['url', 'label'])
    y = df['label']

    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)

    model = lgb.LGBMClassifier(n_estimators=500, learning_rate=0.05, random_state=42)
    # Some LightGBM builds may not accept early_stopping_rounds in the sklearn wrapper.
    # Use a simple fit call for maximum compatibility.
    model.fit(X_train, y_train)

    preds = model.predict(X_test)
    probs = model.predict_proba(X_test)[:, 1]

    print('Accuracy:', accuracy_score(y_test, preds))
    print(classification_report(y_test, preds))

    joblib.dump(model, MODEL_PATH)
    # save feature order
    joblib.dump(list(X.columns), FEATURES_PATH)
    print('Saved model to', MODEL_PATH)


if __name__ == '__main__':
    main()
