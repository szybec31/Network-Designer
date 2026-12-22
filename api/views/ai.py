"""Asystent AI (OpenRouter) z historią rozmowy zapisywaną w projekcie."""
import json
import logging
import os

import requests
from dotenv import load_dotenv
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from api.exceptions import ApiError
from api.views.common import get_project

load_dotenv()
logger = logging.getLogger(__name__)

OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"
OPENROUTER_API_KEY = os.getenv("DEEPSEEK_API_KEY")
AI_MODEL = "mistralai/mistral-7b-instruct"
AI_TIMEOUT = 60           # s
AI_CONTEXT_MESSAGES = 20  # ile ostatnich wiadomości z historii trafia do modelu

SYSTEM_PROMPT = (
    "Jesteś ekspertem od projektowania i bezpieczeństwa sieci komputerowych. "
    "Odpowiadaj w języku, w którym zadano pytanie (polskim lub angielskim). "
    "Odpowiadaj tylko na pytania związane z sieciami. "
    "Jeśli pytanie nie dotyczy sieci, odpowiedz krótko: 'To pytanie nie jest związane z tematyką sieci.'"
)


def load_history(project):
    history = project.ai
    if isinstance(history, str):  # starsze rekordy mogły być zapisane jako tekst
        try:
            history = json.loads(history)
        except json.JSONDecodeError:
            history = []
    return history if isinstance(history, list) else []


class AiAssistantView(APIView):
    """
    GET – historia rozmowy, POST – nowe pytanie (opcjonalnie z topologią do analizy).
    Tylko dla właściciela projektu (narzędzie zarządzające, płatne zapytania do API).
    """

    def get(self, request, pk):
        return Response(load_history(get_project(request, pk, "owner")))

    def post(self, request, pk):
        project = get_project(request, pk, "owner")
        message = (request.data.get("message") or "").strip()
        topology = request.data.get("topology")

        if not message:
            raise ApiError("Wiadomość nie może być pusta.", "message_missing")
        if not OPENROUTER_API_KEY:
            raise ApiError("Asystent AI nie jest skonfigurowany.", "ai_not_configured",
                           status.HTTP_503_SERVICE_UNAVAILABLE)

        history = load_history(project)
        history.append({"role": "user", "content": message})

        messages = [{"role": "system", "content": SYSTEM_PROMPT}] + history[-AI_CONTEXT_MESSAGES:]
        if topology:
            messages.append({
                "role": "user",
                "content": "Oto topologia sieci (tylko do analizy, nie zapisuj jej):\n"
                           + json.dumps(topology, ensure_ascii=False, indent=2),
            })

        try:
            response = requests.post(
                OPENROUTER_URL,
                headers={"Authorization": f"Bearer {OPENROUTER_API_KEY}"},
                json={"model": AI_MODEL, "messages": messages},
                timeout=AI_TIMEOUT,
            )
            response.raise_for_status()
            reply = response.json()["choices"][0]["message"]["content"]
        except (requests.RequestException, KeyError, IndexError, ValueError):
            logger.exception("Błąd komunikacji z OpenRouter")
            # 502, a nie status z OpenRouter – np. jego 401 wylogowałby użytkownika we frontendzie
            raise ApiError("Błąd komunikacji z asystentem AI. Spróbuj ponownie.", "ai_error",
                           status.HTTP_502_BAD_GATEWAY)

        history.append({"role": "assistant", "content": reply})
        project.ai = history
        project.save(update_fields=["ai"])

        return Response({"reply": reply, "topology_used": bool(topology)})
