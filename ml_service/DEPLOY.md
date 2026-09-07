Deployment guide for `ml_service`

Run locally (development):

```powershell
cd "D:\Phishing page detection (1)\Phishing page detection\ml_service"
uvicorn app:app --host 0.0.0.0 --port 8000 --reload
```

Recommended production options:

- Use a process manager (systemd, supervisord) or container.
- Bind to 127.0.0.1 behind a reverse proxy (nginx) if exposing publicly.

Minimal Dockerfile:

```dockerfile
FROM python:3.12-slim
WORKDIR /app
COPY . /app
RUN pip install --no-cache-dir -r requirements.txt
EXPOSE 8000
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000"]
```

Environment variables used by the service:

- `SUPABASE_URL` — optional; used by alerting helpers
- `SUPABASE_ANON_KEY` / `SUPABASE_SERVICE_ROLE_KEY` — optional

Notes:
- `requests` is imported lazily by alerting code; it's not required to start the server.
- Ensure `model.joblib`, `features.joblib`, and `model_metadata.joblib` are present in the service directory before starting.
- For high-availability, run multiple workers behind a load balancer and store the model artifacts in a shared volume or container image.
