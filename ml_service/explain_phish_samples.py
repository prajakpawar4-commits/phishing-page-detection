import csv
import json
from urllib import request, error

PRED_URL = 'http://127.0.0.1:8000/predict'
EXPLAIN_URL = 'http://127.0.0.1:8000/explain'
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


def main(limit=200):
    phish_samples = []
    stats = {'total': 0, 'pred_phish': 0, 'errors': 0}

    with open(CSV, newline='', encoding='utf-8') as f:
        reader = csv.DictReader(f)
        for i, row in enumerate(reader):
            if i >= limit:
                break
            stats['total'] += 1
            code, body = post(PRED_URL, {'url': row['url']})
            if not body or 'prediction' not in body:
                stats['errors'] += 1
                continue
            if int(body['prediction']) == 1:
                stats['pred_phish'] += 1
                # call explain
                ccode, cbody = post(EXPLAIN_URL, {'url': row['url']})
                if cbody and 'contributions' in cbody:
                    phish_samples.append({'url': row['url'], 'probability': body.get('probability'), 'contributions': cbody['contributions']})
                else:
                    phish_samples.append({'url': row['url'], 'probability': body.get('probability'), 'contributions': []})

    # aggregate contributions
    agg = {}
    for s in phish_samples:
        for c in s['contributions']:
            name = c.get('feature')
            impact = abs(float(c.get('impact', 0)))
            agg[name] = agg.get(name, 0.0) + impact

    agg_list = sorted([(k, v) for k, v in agg.items()], key=lambda x: x[1], reverse=True)

    print('Checked rows:', stats['total'])
    print('Predicted phish count:', stats['pred_phish'])
    print('Errors:', stats['errors'])
    print('\nTop contributing features (by cumulative absolute impact):')
    for name, val in agg_list[:20]:
        print(f'{name}: {val:.4f}')

    if phish_samples:
        avg_prob = sum(float(s.get('probability', 0) or 0) for s in phish_samples) / len(phish_samples)
        print(f'\nAverage predicted probability for phish samples: {avg_prob:.4f}')

    print(f'Collected explanations for {len(phish_samples)} samples')


if __name__ == '__main__':
    main(200)
