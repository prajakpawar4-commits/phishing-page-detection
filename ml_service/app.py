import math
import os
import re
from typing import Any, Dict
from urllib.parse import ParseResult, urlparse

from dotenv import load_dotenv

# ============================================================
# LOAD .ENV FIRST
# ============================================================

ROOT = os.path.dirname(os.path.abspath(__file__))

# Explicitly load .env from ml_service
ENV_PATH = os.path.join(ROOT, ".env")
load_dotenv(ENV_PATH)

SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip()
SUPABASE_ANON_KEY = os.getenv("SUPABASE_ANON_KEY", "").strip()

# ============================================================
# THIRD-PARTY IMPORTS
# ============================================================

import joblib
import pandas as pd

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

try:
    from supabase import create_client, Client
except ImportError:
    create_client = None
    Client = None


# ============================================================
# PATHS
# ============================================================

MODEL_PATH = os.path.join(ROOT, "model.joblib")
FEATURES_PATH = os.path.join(ROOT, "features.joblib")
METADATA_PATH = os.path.join(ROOT, "model_metadata.joblib")

MAX_URL_LENGTH = 2000

ALLOWED_SCHEMES = {"http", "https"}


# ============================================================
# APP
# ============================================================

app = FastAPI(
    title="Phishing Detection ML Service",
    version="2.2"
)


# ============================================================
# CORS
# ============================================================

app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=(
        r"^(https?://localhost(:\d+)?"
        r"|https?://127\.0\.0\.1(:\d+)?"
        r"|chrome-extension://.*)$"
    ),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ============================================================
# REQUEST MODELS
# ============================================================

class URLRequest(BaseModel):
    url: str


class FeatureRequest(BaseModel):
    features: dict


# ============================================================
# MODEL CACHE
# ============================================================

model = None
feature_order = None
metadata = {}


# ============================================================
# SUPABASE CLIENT
# ============================================================

supabase = None


def initialize_supabase():
    global supabase

    print("=" * 60)
    print("INITIALIZING SUPABASE")
    print("=" * 60)

    if create_client is None:
        print("ERROR: supabase package is not installed.")
        print("Run: python -m pip install supabase")
        return

    if not SUPABASE_URL:
        print("WARNING: SUPABASE_URL is not configured.")
        return

    if not SUPABASE_ANON_KEY:
        print("WARNING: SUPABASE_ANON_KEY is not configured.")
        return

    try:
        supabase = create_client(
            SUPABASE_URL,
            SUPABASE_ANON_KEY
        )

        print("SUPABASE CONNECTED")
        print("URL:", SUPABASE_URL)
        print("=" * 60)

    except Exception as e:
        supabase = None

        print("WARNING: Supabase connection failed:")
        print(type(e).__name__, str(e))


initialize_supabase()


# ============================================================
# URL VALIDATION
# ============================================================

def validate_url(url: str) -> ParseResult:

    if not isinstance(url, str):
        raise ValueError("URL must be a string.")

    url = url.strip()

    if not url:
        raise ValueError("URL cannot be empty.")

    if len(url) > MAX_URL_LENGTH:
        raise ValueError(
            f"URL length must be <= {MAX_URL_LENGTH}"
        )

    if not re.match(
        r"^https?://",
        url,
        re.IGNORECASE
    ):
        url = "http://" + url

    parsed = urlparse(url)

    if parsed.scheme.lower() not in ALLOWED_SCHEMES:
        raise ValueError(
            "URL scheme must be http or https."
        )

    if not parsed.netloc:
        raise ValueError(
            "URL must contain a valid host."
        )

    return parsed


# ============================================================
# SAFE FLOAT
# ============================================================

def safe_float(value: Any) -> float:

    try:
        value = float(value)

        if math.isnan(value) or math.isinf(value):
            return 0.0

        return value

    except Exception:
        return 0.0


# ============================================================
# ENTROPY
# ============================================================

def path_entropy(text: str) -> float:

    if not text:
        return 0.0

    from collections import Counter

    counts = Counter(text)

    total = len(text)

    entropy = 0.0

    for count in counts.values():

        probability = count / total

        entropy -= (
            probability *
            math.log2(probability)
        )

    return float(entropy)


# ============================================================
# VOWEL / CONSONANT RATIO
# ============================================================

def vowel_consonant_ratio(text: str) -> float:

    if not text:
        return 0.0

    text = text.lower()

    vowels = sum(
        1
        for c in text
        if c in "aeiou"
    )

    consonants = sum(
        1
        for c in text
        if c.isalpha()
        and c not in "aeiou"
    )

    if consonants == 0:
        return float(vowels)

    return float(vowels / consonants)


# ============================================================
# FEATURE EXTRACTION
# ============================================================

def extract_features_from_url(
    original_url: str
) -> Dict[str, float]:

    parsed = validate_url(original_url)

    url = original_url.strip()

    analysis_url = url

    if not re.match(
        r"^https?://",
        analysis_url,
        re.IGNORECASE
    ):
        analysis_url = "http://" + analysis_url

    parsed = urlparse(analysis_url)

    domain = (
        parsed.hostname or ""
    ).lower()

    netloc = (
        parsed.netloc or ""
    )

    path = (
        parsed.path or ""
    )

    query = (
        parsed.query or ""
    )

    full_text = (
        domain +
        path +
        query
    ).lower()

    # --------------------------------------------------------
    # Basic URL features
    # --------------------------------------------------------

    num_dots = url.count(".")
    num_hyphens = url.count("-")
    num_underscores = url.count("_")
    num_slashes = url.count("/")
    num_questionmarks = url.count("?")
    num_equals = url.count("=")
    num_ampersand = url.count("&")
    num_hash = url.count("#")

    num_digits = sum(
        character.isdigit()
        for character in url
    )

    # --------------------------------------------------------
    # IP address
    # --------------------------------------------------------

    has_ip_address = int(
        bool(
            re.fullmatch(
                r"(?:\d{1,3}\.){3}\d{1,3}",
                domain
            )
        )
    )

    # --------------------------------------------------------
    # HTTP / HTTPS
    # --------------------------------------------------------

    has_http = int(
        parsed.scheme.lower() == "http"
    )

    has_https = int(
        parsed.scheme.lower() == "https"
    )

    # --------------------------------------------------------
    # Domain
    # --------------------------------------------------------

    domain_length = len(domain)

    # --------------------------------------------------------
    # @ symbol
    # --------------------------------------------------------

    has_at_symbol = int(
        "@" in url
    )

    # --------------------------------------------------------
    # Port
    # --------------------------------------------------------

    try:

        has_port = int(
            parsed.port is not None
        )

    except ValueError:

        has_port = 1

    # --------------------------------------------------------
    # Suspicious words
    # --------------------------------------------------------

    suspicious_words = [
        "login",
        "signin",
        "secure",
        "update",
        "confirm",
        "account",
        "verify",
        "password",
        "credential",
        "payment",
        "wallet",
        "security",
        "unlock"
    ]

    has_suspicious_words = int(
        any(
            word in full_text
            for word in suspicious_words
        )
    )

    # --------------------------------------------------------
    # Subdomains
    # --------------------------------------------------------

    domain_parts = [
        part
        for part in domain.split(".")
        if part
    ]

    subdomain_count = max(
        0,
        len(domain_parts) - 2
    )

    # --------------------------------------------------------
    # Brand tokens
    # --------------------------------------------------------

    brand_tokens = [
        "paypal",
        "apple",
        "google",
        "amazon",
        "microsoft",
        "bank",
        "facebook",
        "instagram",
        "github"
    ]

    brand_token_match = int(
        any(
            token in full_text
            for token in brand_tokens
        )
    )

    # --------------------------------------------------------
    # TLD
    # --------------------------------------------------------

    tld = ""

    if "." in domain:

        tld = "." + domain.rsplit(
            ".",
            1
        )[-1]

    suspicious_tlds = {
        ".xyz",
        ".top",
        ".club",
        ".info",
        ".biz",
        ".tk",
        ".ml",
        ".ga",
        ".cf"
    }

    tld_suspicious = int(
        tld.lower() in suspicious_tlds
    )

    # --------------------------------------------------------
    # Path
    # --------------------------------------------------------

    path_length = len(path)

    has_www = int(
        domain.startswith("www.")
    )

    # --------------------------------------------------------
    # EXACT 24 FEATURES
    # --------------------------------------------------------

    features = {

        "url_length":
            float(len(url)),

        "num_dots":
            float(num_dots),

        "num_hyphens":
            float(num_hyphens),

        "num_underscores":
            float(num_underscores),

        "num_slashes":
            float(num_slashes),

        "num_questionmarks":
            float(num_questionmarks),

        "num_equals":
            float(num_equals),

        "num_ampersand":
            float(num_ampersand),

        "num_hash":
            float(num_hash),

        "num_digits":
            float(num_digits),

        "has_ip_address":
            float(has_ip_address),

        "has_http":
            float(has_http),

        "has_https":
            float(has_https),

        "domain_length":
            float(domain_length),

        "has_suspicious_words":
            float(has_suspicious_words),

        "has_at_symbol":
            float(has_at_symbol),

        "has_port":
            float(has_port),

        "subdomain_count":
            float(subdomain_count),

        "path_entropy":
            safe_float(
                path_entropy(path)
            ),

        "vowel_consonant_ratio":
            safe_float(
                vowel_consonant_ratio(
                    path + domain
                )
            ),

        "brand_token_match":
            float(brand_token_match),

        "tld_suspicious":
            float(tld_suspicious),

        "path_length":
            float(path_length),

        "has_www":
            float(has_www)
    }

    return features


# ============================================================
# LOAD MODEL
# ============================================================

def load_model():

    global model
    global feature_order
    global metadata

    if model is not None:
        return model, feature_order, metadata

    if not os.path.exists(MODEL_PATH):
        raise RuntimeError("model.joblib not found.")

    if not os.path.exists(FEATURES_PATH):
        raise RuntimeError("features.joblib not found.")

    model = joblib.load(MODEL_PATH)

    feature_order = joblib.load(FEATURES_PATH)

    if os.path.exists(METADATA_PATH):
        metadata = joblib.load(METADATA_PATH)

    if not isinstance(feature_order, list):
        raise RuntimeError(
            "features.joblib is invalid."
        )

    expected_count = None

    if hasattr(model, "n_features_in_"):
        expected_count = model.n_features_in_

    elif hasattr(model, "feature_importances_"):
        expected_count = len(
            model.feature_importances_
        )

    if (
        expected_count is not None
        and expected_count != len(feature_order)
    ):
        raise RuntimeError(
            f"MODEL/FEATURE MISMATCH: "
            f"model expects {expected_count} "
            f"features but features.joblib "
            f"contains {len(feature_order)}."
        )

    available_features = set(
        extract_features_from_url(
            "https://example.com"
        ).keys()
    )

    missing_features = (
        set(feature_order) -
        available_features
    )

    if missing_features:
        raise RuntimeError(
            "The live feature extractor is "
            "missing model features: "
            + ", ".join(
                sorted(missing_features)
            )
        )

    print("=" * 60)
    print("MODEL LOADED")
    print("Model:", type(model).__name__)
    print("Feature count:", len(feature_order))
    print(
        "Threshold:",
        metadata.get(
            "prediction_threshold",
            0.5
        )
    )
    print("=" * 60)

    return model, feature_order, metadata


# ============================================================
# SAVE SCAN TO SUPABASE
# ============================================================

def save_scan_to_supabase(
    url: str,
    prediction: int,
    probability: float,
    threshold: float
):

    if supabase is None:
        print(
            "WARNING: Supabase unavailable. "
            "Scan was not saved."
        )
        return None

    try:

        data = {
            "url": url,
            "prediction": int(prediction),
            "probability": float(probability),
            "threshold": float(threshold)
        }

        print("\nSaving scan to Supabase...")
        print("Table: scan_history")
        print("Data:", data)

        result = (
            supabase
            .table("scan_history")
            .insert(data)
            .execute()
        )

        print("SUPABASE INSERT RESULT:")
        print(result.data)

        if result.data:
            saved = result.data[0]

            print(
                "Scan saved successfully."
            )

            print(
                "Scan ID:",
                saved.get("id")
            )

            return saved

        print(
            "WARNING: Supabase returned "
            "no inserted row."
        )

        return None

    except Exception as e:

        print("=" * 60)
        print("WARNING: FAILED TO SAVE SCAN TO SUPABASE")
        print("Error type:", type(e).__name__)
        print("Error:", str(e))
        print("=" * 60)

        return None


# ============================================================
# HEALTH
# ============================================================

@app.get("/health")
def health():

    try:

        model, features, metadata = load_model()

        return {
            "status": "ok",
            "model_loaded": True,
            "feature_count": len(features),
            "threshold": metadata.get(
                "prediction_threshold",
                0.5
            ),
            "supabase_connected":
                supabase is not None
        }

    except Exception as e:

        raise HTTPException(
            status_code=500,
            detail=str(e)
        )


# ============================================================
# PREDICT
# ============================================================

@app.post("/predict")
def predict_url(
    req: URLRequest | FeatureRequest,
    debug: bool = False
):

    # --------------------------------------------------------
    # Load model
    # --------------------------------------------------------

    try:

        model, features, metadata = load_model()

    except Exception as e:

        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    # --------------------------------------------------------
    # Request body
    # --------------------------------------------------------

    body = req.dict()

    # --------------------------------------------------------
    # URL input
    # --------------------------------------------------------

    if "url" in body and body["url"]:

        try:

            feats = extract_features_from_url(
                body["url"]
            )

        except ValueError as e:

            raise HTTPException(
                status_code=400,
                detail=str(e)
            )

    # --------------------------------------------------------
    # Direct feature input
    # --------------------------------------------------------

    elif "features" in body and body["features"]:

        feats = body["features"]

    else:

        raise HTTPException(
            status_code=400,
            detail=(
                "Invalid request. "
                "Provide 'url' or 'features'."
            )
        )

    # --------------------------------------------------------
    # STRICT FEATURE CHECK
    # --------------------------------------------------------

    missing = [
        name
        for name in features
        if name not in feats
    ]

    if missing:

        raise HTTPException(
            status_code=500,
            detail={
                "error": "Feature mismatch",
                "missing_features": missing,
                "model_features": features
            }
        )

    # --------------------------------------------------------
    # Build vector in exact saved order
    # --------------------------------------------------------

    feature_vector = [
        safe_float(feats[name])
        for name in features
    ]

    if len(feature_vector) != len(features):

        raise HTTPException(
            status_code=500,
            detail="Feature vector length mismatch."
        )

    # --------------------------------------------------------
    # DataFrame
    # --------------------------------------------------------

    X = pd.DataFrame(
        [feature_vector],
        columns=features
    )

    # --------------------------------------------------------
    # Prediction
    # --------------------------------------------------------

    try:

        probability = float(
            model.predict_proba(X)[0][1]
        )

    except Exception as e:

        raise HTTPException(
            status_code=500,
            detail=(
                f"Prediction failed: "
                f"{type(e).__name__}: {e}"
            )
        )

    probability = max(
        0.0,
        min(
            probability,
            1.0
        )
    )

    # --------------------------------------------------------
    # Threshold
    # --------------------------------------------------------

    threshold = metadata.get(
        "prediction_threshold",
        0.5
    )

    try:

        threshold = float(
            os.environ.get(
                "PREDICTION_THRESHOLD",
                threshold
            )
        )

    except Exception:

        threshold = 0.5

    threshold = max(
        0.0,
        min(
            threshold,
            1.0
        )
    )

    # --------------------------------------------------------
    # Final prediction
    # --------------------------------------------------------

    prediction = int(
        probability >= threshold
    )

    # --------------------------------------------------------
    # Save scan
    # --------------------------------------------------------

    saved_scan = None

    request_url = body.get("url")

    if request_url:

        saved_scan = save_scan_to_supabase(
            url=request_url,
            prediction=prediction,
            probability=probability,
            threshold=threshold
        )

    # --------------------------------------------------------
    # Logging
    # --------------------------------------------------------

    print("\n" + "=" * 60)
    print("URL:", request_url)
    print("Probability:", probability)
    print("Threshold:", threshold)
    print("Prediction:", prediction)
    print(
        "Status:",
        "PHISHING"
        if prediction == 1
        else "SAFE"
    )
    print(
        "Saved to Supabase:",
        saved_scan is not None
    )
    print("=" * 60)

    # --------------------------------------------------------
    # Response
    # --------------------------------------------------------

    response = {
        "prediction": prediction,
        "probability": probability,
        "threshold": threshold,
        "scan_id": (
            saved_scan.get("id")
            if saved_scan
            else None
        ),
        "saved_to_supabase": (
            saved_scan is not None
        )
    }

    # --------------------------------------------------------
    # Debug
    # --------------------------------------------------------

    if debug:

        response["extracted_features"] = feats

        response["feature_order"] = list(
            features
        )

        response["feature_vector"] = {
            name: value
            for name, value in zip(
                features,
                feature_vector
            )
        }

    return response