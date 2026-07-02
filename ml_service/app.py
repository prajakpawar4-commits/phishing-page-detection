import os
import re
import joblib
from urllib.parse import urlparse
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List
import threading
import uuid
import os
from subprocess import Popen
import time
import requests
from collections import deque

ROOT = os.path.dirname(__file__)
MODEL_PATH = os.path.join(ROOT, 'model.joblib')
FEATURES_PATH = os.path.join(ROOT, 'features.joblib')

app = FastAPI(title='Phishing Detection ML Service')

# Allow local frontend during development
app.add_middleware(
    CORSMiddleware,
    # Include the Vite dev ports (5173/5174) and common local origins for development.
    # For production, restrict this to your actual frontend origin(s).
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
        "http://localhost:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class URLRequest(BaseModel):
    url: str

class FeatureRequest(BaseModel):
    features: dict


def extract_features_from_url(url: str) -> dict:
    parsed = urlparse(url)
    path = parsed.path or ''
    query = parsed.query or ''
    netloc = parsed.netloc or parsed.path  # fallback

    url_length = len(url)
    num_dots = url.count('.')
    num_hyphens = url.count('-')
    num_underscores = url.count('_')
    num_slashes = url.count('/')
    num_questionmarks = url.count('?')
    num_equals = url.count('=')
    num_ampersand = url.count('&')
    num_hash = url.count('#')
    num_digits = sum(c.isdigit() for c in url)

    has_ip_address = int(bool(re.match(r"^(?:\d{1,3}\.){3}\d{1,3}$", parsed.hostname or '') or re.match(r"^\d+\.\d+\.\d+\.\d+", netloc)))
    has_http = int(url.startswith('http://'))
    has_https = int(url.startswith('https://'))

    domain = parsed.hostname or ''
    domain_length = len(domain)
    has_at_symbol = int('@' in url)
    has_port = int(':' in netloc.split(']')[-1] and netloc.count(':') >= 1)

    # naive suspicious words check
    suspicious_words = ['login', 'signin', 'secure', 'update', 'confirm', 'account', 'verify']
    has_suspicious_words = int(any(w in url.lower() for w in suspicious_words))

    subdomain_count = domain.count('.') if domain else 0

    return {
        'url_length': url_length,
        'num_dots': num_dots,
        'num_hyphens': num_hyphens,
        'num_underscores': num_underscores,
        'num_slashes': num_slashes,
        'num_questionmarks': num_questionmarks,
        'num_equals': num_equals,
        'num_ampersand': num_ampersand,
        'num_hash': num_hash,
        'num_digits': num_digits,
        'has_ip_address': has_ip_address,
        'has_http': has_http,
        'has_https': has_https,
        'domain_length': domain_length,
        'has_suspicious_words': has_suspicious_words,
        'has_at_symbol': has_at_symbol,
        'has_port': has_port,
        'subdomain_count': subdomain_count,
    }


def load_model():
    if not os.path.exists(MODEL_PATH) or not os.path.exists(FEATURES_PATH):
        raise RuntimeError('Model not found. Run `train_model.py` to create model.joblib')
    model = joblib.load(MODEL_PATH)
    features = joblib.load(FEATURES_PATH)
    return model, features


@app.post('/explain')
def explain(req: URLRequest | FeatureRequest):
    try:
        model, features = load_model()
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    body = req.dict()
    if 'url' in body and body['url']:
        feats = extract_features_from_url(body['url'])
    elif 'features' in body and body['features']:
        feats = body['features']
    else:
        raise HTTPException(status_code=400, detail='Invalid request; provide `url` or `features`')

    # build ordered feature vector
    X = [feats.get(f, 0) for f in features]

    importances = getattr(model, 'feature_importances_', None)
    if importances is None:
        raise HTTPException(status_code=500, detail='Model does not expose `feature_importances_`')

    # approximate per-feature impact as importance * feature_value
    contributions = []
    for name, val, imp in zip(features, X, importances):
        contributions.append({
            'feature': name,
            'value': val,
            'importance': float(imp),
            'impact': float(imp * (val if isinstance(val, (int, float)) else 0)),
        })

    contributions.sort(key=lambda x: abs(x['impact']), reverse=True)

    return {
        'contributions': contributions,
        'feature_order': list(features),
        'feature_vector': {f: feats.get(f, 0) for f in features},
    }


# Simple retraining job manager (in-memory)
retrain_jobs: dict = {}

# In-memory prediction log (timestamp, is_phishing)
PRED_LOG_MAX = 10000
prediction_log = deque(maxlen=PRED_LOG_MAX)

# Monitoring config from env
MONITOR_INTERVAL = int(os.environ.get('MONITOR_INTERVAL_SECONDS', '60'))
MONITOR_WINDOW_SECONDS = int(os.environ.get('MONITOR_WINDOW_SECONDS', '3600'))
ALERT_PHISH_RATE = float(os.environ.get('ALERT_PHISH_RATE', '0.5'))  # e.g., 50% phish
ALERT_SPIKE_DELTA = float(os.environ.get('ALERT_SPIKE_DELTA', '0.25'))

# last alert timestamp
last_alert_at = None


def log_prediction(is_phish: bool):
    prediction_log.append((time.time(), bool(is_phish)))


def compute_rates(window_seconds: int = MONITOR_WINDOW_SECONDS):
    now = time.time()
    cutoff = now - window_seconds
    total = 0
    phish = 0
    for ts, val in prediction_log:
        if ts >= cutoff:
            total += 1
            if val:
                phish += 1
    rate = (phish / total) if total > 0 else 0.0
    return {'total': total, 'phish': phish, 'rate': rate}


def send_alert_to_supabase(message: str):
    # Insert a row into whatsapp_alerts via Supabase REST if configured
    supabase_url = os.environ.get('SUPABASE_URL')
    supabase_key = os.environ.get('SUPABASE_ANON_KEY')
    if not supabase_url or not supabase_key:
        return False
    try:
        url = supabase_url.rstrip('/') + '/rest/v1/whatsapp_alerts'
        payload = {'scan_id': None, 'alert_sent': False, 'sent_at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), 'error_message': message}
        headers = {
            'apikey': supabase_key,
            'Authorization': f'Bearer {supabase_key}',
            'Content-Type': 'application/json',
            'Prefer': 'return=representation'
        }
        r = requests.post(url, json=payload, headers=headers, timeout=10)
        return r.status_code in (200, 201)
    except Exception:
        return False


def monitor_loop():
    global last_alert_at
    while True:
        try:
            # short and long windows
            short = compute_rates(window_seconds=300)  # 5 minutes
            long = compute_rates(window_seconds=MONITOR_WINDOW_SECONDS)

            # condition: short window rate high OR spike vs long window
            spike = (short['rate'] - long['rate'])
            if (short['rate'] >= ALERT_PHISH_RATE) or (spike >= ALERT_SPIKE_DELTA and short['total'] >= 10):
                # avoid alerting too frequently
                now = time.time()
                if not last_alert_at or (now - last_alert_at) > MONITOR_WINDOW_SECONDS / 4:
                    msg = f'Alert: high phishing rate detected. 5m_rate={short["rate"]:.2f}, 1h_rate={long["rate"]:.2f}, total_5m={short["total"]}'
                    ok = send_alert_to_supabase(msg)
                    last_alert_at = now
        except Exception:
            pass
        time.sleep(MONITOR_INTERVAL)


# start monitor thread
monitor_thread = threading.Thread(target=monitor_loop, daemon=True)
monitor_thread.start()


@app.post('/retrain')
def retrain(trigger_token: str | None = None):
    """Trigger retraining. Provide `RETRAIN_TOKEN` via environment or send header/query param `trigger_token`.
    This starts retraining in a background thread and returns a job id.
    """
    expected = os.environ.get('RETRAIN_TOKEN')
    if expected and trigger_token != expected:
        raise HTTPException(status_code=403, detail='Invalid retrain token')

    job_id = str(uuid.uuid4())
    retrain_jobs[job_id] = {'status': 'queued', 'started_at': None, 'finished_at': None, 'error': None}

    def _run_job(jid: str):
        retrain_jobs[jid]['status'] = 'running'
        retrain_jobs[jid]['started_at'] = now = __import__('time').time()
        try:
            # run retrain script as a subprocess so it has isolated imports and env
            proc = Popen(['python', os.path.join(os.path.dirname(__file__), 'retrain_model.py')])
            ret = proc.wait()
            if ret != 0:
                retrain_jobs[jid]['status'] = 'failed'
                retrain_jobs[jid]['error'] = f'retrain script exited with code {ret}'
            else:
                retrain_jobs[jid]['status'] = 'completed'
        except Exception as e:
            retrain_jobs[jid]['status'] = 'failed'
            retrain_jobs[jid]['error'] = str(e)
        finally:
            retrain_jobs[jid]['finished_at'] = __import__('time').time()

    t = threading.Thread(target=_run_job, args=(job_id,), daemon=True)
    t.start()

    return {'job_id': job_id, 'status': retrain_jobs[job_id]['status']}


@app.get('/retrain/status/{job_id}')
def retrain_status(job_id: str):
    job = retrain_jobs.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail='Job not found')
    return job


@app.get('/health')
def health():
    return {'status': 'ok'}


@app.get('/monitor/status')
def monitor_status():
    short = compute_rates(window_seconds=300)
    long = compute_rates(window_seconds=MONITOR_WINDOW_SECONDS)
    return {
        'last_alert_at': last_alert_at,
        'short_window': short,
        'long_window': long,
    }


@app.post('/predict')
def predict_url(req: URLRequest | FeatureRequest, debug: bool = False):
    # try to load model
    try:
        model, features = load_model()
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    body = req.dict()
    if 'url' in body and body['url']:
        feats = extract_features_from_url(body['url'])
    elif 'features' in body and body['features']:
        feats = body['features']
    else:
        raise HTTPException(status_code=400, detail='Invalid request; provide `url` or `features`')

    # ensure order
    X = [feats.get(f, 0) for f in features]
    try:
        proba = model.predict_proba([X])[0][1]
        pred = int(model.predict([X])[0])
    except Exception as e:
        raise HTTPException(status_code=500, detail=f'Prediction failed: {e}')

    resp = { 'prediction': int(pred), 'probability': float(proba) }
    # log for monitoring
    try:
        log_prediction(bool(pred))
    except Exception:
        pass
    if debug:
        # include the raw extracted features and the ordered feature vector for debugging
        resp['extracted_features'] = feats
        resp['feature_order'] = list(features)
        resp['feature_vector'] = {f: feats.get(f, 0) for f in features}
    return resp
