"""
Klasyfikacja wydźwięku opinii (model sklearn zapisany w ml_models/*.pkl).

Modele są wczytywane leniwie przy pierwszym użyciu, więc brak plików .pkl
nie blokuje startu aplikacji, tylko samego dodawania opinii.
"""
import os
import re
from functools import lru_cache

import joblib

MODELS_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ml_models")
SUPPORTED_LANGUAGES = ("en", "pl")

LABELS = {0: "positive", 1: "negative", 2: "neutral"}


class ModelUnavailable(Exception):
    pass


def preprocessing(text: str) -> str:
    text = text.lower()
    text = re.sub(r"[^a-zA-ZąćęłńóśźżĄĆĘŁŃÓŚŹŻ0-9\s]", "", text)  # tylko litery, cyfry, spacje
    return re.sub(r"\s+", " ", text).strip()


@lru_cache(maxsize=None)
def get_model(lang: str):
    if lang not in SUPPORTED_LANGUAGES:
        raise ModelUnavailable(f"Nieobsługiwany język: {lang}")

    model_path = os.path.join(MODELS_DIR, f"{lang}_model.pkl")
    vectorizer_path = os.path.join(MODELS_DIR, f"{lang}_vectorizer.pkl")
    if not (os.path.exists(model_path) and os.path.exists(vectorizer_path)):
        raise ModelUnavailable(f"Brak modelu dla języka: {lang}")

    return joblib.load(model_path), joblib.load(vectorizer_path)


def predict_sentiment(text: str, lang: str) -> str:
    model, vectorizer = get_model(lang)
    vectorized = vectorizer.transform([preprocessing(text)])
    return LABELS.get(model.predict(vectorized)[0], "unknown")
