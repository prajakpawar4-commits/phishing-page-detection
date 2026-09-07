import pytest
from fastapi.testclient import TestClient
import os

from app import app


@pytest.fixture
def client():
    return TestClient(app)


def test_health(client):
    r = client.get('/health')
    assert r.status_code == 200
    assert r.json().get('status') == 'ok'


def test_predict_example(client):
    r = client.post('/predict', json={'url': 'http://example.com'})
    assert r.status_code == 200
    body = r.json()
    assert 'prediction' in body
    assert 0.0 <= float(body.get('probability', 0)) <= 1.0


def test_predict_debug(client):
    r = client.post('/predict?debug=1', json={'url': 'http://example.com'})
    assert r.status_code == 200
    body = r.json()
    assert 'extracted_features' in body
    assert 'feature_order' in body
