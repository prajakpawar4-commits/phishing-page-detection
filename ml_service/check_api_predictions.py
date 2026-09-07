import csv
import json
from urllib import request, error

URL = 'http://127.0.0.1:8000/predict'
CSV = '../synthetic_merged_dataset_7k.csv'

def post(url, payload):
    data = json.dumps(payload).encode('utf-8')
    req = request.Request(url, data=data, headers={'Content-Type': 'application/json'}, method='POST')
    try:
        with request.urlopen(req, timeout=10) as r:
            return r.getcode(), json.load(r)
    except error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode())
        except Exception:
            return e.code, None
    except Exception as e:
        return None, None

def main():
    preds = {0:0, 1:0}
    rows = 0
    with open(CSV, newline='', encoding='utf-8') as f:
        reader = csv.DictReader(f)
        for i, row in enumerate(reader):
            if i >= 200:
                break
            code, body = post(URL, {'url': row['url']})
            if body and 'prediction' in body:
                p = int(body['prediction'])
                preds[p] = preds.get(p,0)+1
            else:
                preds['err'] = preds.get('err',0)+1
            rows += 1

    print('Checked', rows, 'rows')
    print('Predictions distribution:', preds)

if __name__ == '__main__':
    main()
