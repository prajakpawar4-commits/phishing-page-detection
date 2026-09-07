import csv
import json
from urllib import request, error

PRED_URL = 'http://127.0.0.1:8000/predict'
EXPLAIN_URL = 'http://127.0.0.1:8000/explain'
CSV = '../synthetic_merged_dataset_7k.csv'
OUT = 'hard_cases.csv'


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


def main(limit=None):
    rows_checked = 0
    mismatches = []
    with open(CSV, newline='', encoding='utf-8') as f:
        reader = csv.DictReader(f)
        for i, row in enumerate(reader):
            if limit and i >= limit:
                break
            url = row['url']
            true_label = int(row.get('label', 0))
            code, body = post(PRED_URL, {'url': url})
            rows_checked += 1
            if not body or 'prediction' not in body:
                continue
            pred = int(body['prediction'])
            prob = float(body.get('probability', 0.0))
            if pred != true_label:
                # fetch explanation (best-effort)
                ccode, cbody = post(EXPLAIN_URL, {'url': url})
                top_feature = ''
                if cbody and 'contributions' in cbody and len(cbody['contributions'])>0:
                    top_feature = cbody['contributions'][0]['feature']
                mismatches.append({'url': url, 'label': true_label, 'prediction': pred, 'probability': prob, 'top_feature': top_feature})

    # write CSV
    if mismatches:
        with open(OUT, 'w', newline='', encoding='utf-8') as f:
            writer = csv.DictWriter(f, fieldnames=['url','label','prediction','probability','top_feature'])
            writer.writeheader()
            for r in mismatches:
                writer.writerow(r)

    print('Rows checked:', rows_checked)
    print('Mismatches found:', len(mismatches))
    if mismatches:
        print('Saved hard cases to', OUT)


if __name__ == '__main__':
    main()
