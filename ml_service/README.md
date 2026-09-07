ML service for phishing-site detection

Overview
- `train_model.py`: trains a LightGBM classifier from `synthetic_merged_dataset_7k.csv` and saves `model.joblib`.
- `app.py`: FastAPI server that loads `model.joblib` and exposes `/predict`.

Quick start
1. Create a virtualenv and install dependencies:

```bash
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

2. Train the model (will write `model.joblib` inside `ml_service`):

```bash
python train_model.py
```

3. Run the API:

```bash
uvicorn app:app --reload --host 0.0.0.0 --port 8000
```

4. Example request (frontend):

```js
fetch('http://localhost:8000/predict', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ url: 'http://example.com/login' })
}).then(r => r.json()).then(console.log)
```

Notes
- The training script expects `synthetic_merged_dataset_7k.csv` in the repository root (one level up from `ml_service`).
- I used LightGBM for fast, accurate tabular predictions; if you prefer a specific algorithm from 2022+, tell me and I can swap it.
