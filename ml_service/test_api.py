import json
import sys
from urllib.request import Request, urlopen


def get_health(base="http://localhost:8000"):
    url = base + "/health"
    req = Request(url)
    with urlopen(req, timeout=5) as r:
        return r.read().decode()


def post_predict(url_to_scan, base="http://localhost:8000"):
    url = base + "/predict"
    data = json.dumps({"url": url_to_scan}).encode()
    req = Request(url, data=data, headers={"Content-Type": "application/json"}, method="POST")
    with urlopen(req, timeout=10) as r:
        return r.read().decode()


def post_predict_debug(url_to_scan, base="http://localhost:8000"):
    url = base + "/predict?debug=1"
    data = json.dumps({"url": url_to_scan}).encode()
    req = Request(url, data=data, headers={"Content-Type": "application/json"}, method="POST")
    with urlopen(req, timeout=10) as r:
        return r.read().decode()


def main():
    base = "http://localhost:8000"
    try:
        print("GET /health ->")
        print(get_health(base))
    except Exception as e:
        print("Health check failed:", e)

    samples = [
        "http://example.com", 
        "http://login-paypal.com/account",
        "http://192.168.0.1/login",
    ]
    for s in samples:
        try:
            print(f"\nPOST /predict with url={s} ->")
            print(post_predict(s, base))
        except Exception as e:
            print("Predict failed:", e)
        try:
            print(f"\nPOST /predict?debug=1 with url={s} ->")
            print(post_predict_debug(s, base))
        except Exception as e:
            print("Predict debug failed:", e)


if __name__ == '__main__':
    main()
