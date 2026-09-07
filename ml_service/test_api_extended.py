import sys
import json
from urllib import request, error

BASE = 'http://127.0.0.1:8000'

def ok(cond, msg):
    if cond:
        print('PASS:', msg)
    else:
        print('FAIL:', msg)
        sys.exit(2)

def http_get(path):
    try:
        with request.urlopen(BASE + path) as r:
            return r.getcode(), json.load(r)
    except error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode())
        except Exception:
            return e.code, None
    except Exception:
        return None, None

def http_post(path, payload=None):
    data = None
    headers = {'Content-Type': 'application/json'}
    if payload is not None:
        data = json.dumps(payload).encode('utf-8')
    req = request.Request(BASE + path, data=data, headers=headers, method='POST')
    try:
        with request.urlopen(req) as r:
            return r.getcode(), json.load(r)
    except error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode())
        except Exception:
            return e.code, None
    except Exception:
        return None, None

def test_health():
    code, body = http_get('/health')
    ok(code == 200 and body and body.get('status') == 'ok', '/health')

def test_predict_valid():
    code, body = http_post('/predict', {'url': 'http://example.com'})
    ok(code == 200 and body and 'prediction' in body and 0.0 <= body.get('probability', -1) <= 1.0, 'predict valid')

def test_predict_debug():
    code, body = http_post('/predict?debug=1', {'url': 'http://example.com'})
    ok(code == 200 and body and 'extracted_features' in body and 'feature_order' in body, 'predict debug')

def test_missing_body():
    code, body = http_post('/predict', None)
    ok(code in (400, 422), 'missing body returns 400/422')

def test_missing_key():
    code, body = http_post('/predict', {'not_url': 'x'})
    ok(code in (400, 422), 'missing url key returns 400/422')

def test_empty_url():
    code, body = http_post('/predict', {'url': ''})
    ok(code == 400, 'empty url returns 400')

def test_malformed_url():
    code, body = http_post('/predict', {'url': 'http:////bad'})
    ok(code == 400, 'malformed url returns 400')

def run_all():
    test_health()
    test_predict_valid()
    test_predict_debug()
    test_missing_body()
    test_missing_key()
    test_empty_url()
    test_malformed_url()
    print('All extended tests passed')

if __name__ == '__main__':
    run_all()
