"""Znajomi i opinie o aplikacji."""
import logging

from django.db import transaction
from langdetect import LangDetectException, detect
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from api.exceptions import ApiError, NotFound
from api.models import Friendship, Opinions, UserModel
from api.nlp_predict import SUPPORTED_LANGUAGES, ModelUnavailable, predict_sentiment
from api.serializers import FriendRequestSerializer, FriendSerializer, OpinionSerializer

logger = logging.getLogger(__name__)


# --- Znajomi ---

class FriendListView(APIView):

    def get(self, request):
        friends = Friendship.objects.filter(from_user=request.user, status="accepted").select_related("to_user")
        return Response(FriendSerializer(friends, many=True).data)


class FriendRequestListView(APIView):
    """GET – otrzymane oczekujące zaproszenia, POST – wysłanie zaproszenia."""

    def get(self, request):
        pending = Friendship.objects.filter(to_user=request.user, status="pending").select_related("from_user")
        return Response(FriendRequestSerializer(pending, many=True).data)

    def post(self, request):
        username = request.data.get("username")
        if not username:
            raise ApiError("Podaj login użytkownika.", "username_missing")

        to_user = UserModel.objects.filter(username=username).first()
        if to_user is None:
            raise NotFound("Użytkownik nie istnieje.", "user_not_found")
        if to_user == request.user:
            raise ApiError("Nie możesz zaprosić samego siebie.", "friend_self")

        _, created = Friendship.objects.get_or_create(from_user=request.user, to_user=to_user)
        if not created:
            raise ApiError("Zaproszenie zostało już wysłane.", "friend_request_exists")

        return Response({"detail": "Zaproszenie wysłane."}, status=status.HTTP_201_CREATED)


class FriendRequestRespondView(APIView):
    """Akceptacja ({"action": "accept"}) lub odrzucenie ({"action": "reject"}) zaproszenia."""

    def post(self, request, pk):
        action = request.data.get("action")
        if action not in ("accept", "reject"):
            raise ApiError("Nieprawidłowa akcja.", "invalid_action")

        friendship = Friendship.objects.filter(id=pk, to_user=request.user, status="pending").first()
        if friendship is None:
            raise NotFound("Zaproszenie nie istnieje.", "friend_request_not_found")

        if action == "reject":
            friendship.delete()
            return Response({"detail": "Zaproszenie odrzucone."})

        with transaction.atomic():
            friendship.status = "accepted"
            friendship.save(update_fields=["status"])
            # relacja w drugą stronę (mogło już istnieć zaproszenie od drugiej osoby)
            Friendship.objects.update_or_create(
                from_user=request.user, to_user=friendship.from_user,
                defaults={"status": "accepted"},
            )
        return Response({"detail": "Zaproszenie zaakceptowane."})


# --- Opinie ---

class OpinionCreateView(APIView):
    """Zapis opinii z automatyczną oceną wydźwięku (model ML)."""

    def post(self, request):
        ui_lang = request.data.get("ui_lang")
        serializer = OpinionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        text = serializer.validated_data["opinion"]

        try:
            lang = detect(text)
        except LangDetectException:
            lang = ui_lang
        if lang not in SUPPORTED_LANGUAGES:
            lang = ui_lang if ui_lang in SUPPORTED_LANGUAGES else "pl"

        try:
            prediction = predict_sentiment(text, lang)
        except ModelUnavailable:
            logger.exception("Brak modelu wydźwięku dla języka %s", lang)
            raise ApiError("Ocena wydźwięku jest chwilowo niedostępna.", "sentiment_unavailable",
                           status.HTTP_503_SERVICE_UNAVAILABLE)

        opinion = serializer.save(user=request.user, lang=lang, prediction=prediction)
        return Response(OpinionSerializer(opinion).data, status=status.HTTP_201_CREATED)
