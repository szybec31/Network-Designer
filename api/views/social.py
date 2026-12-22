"""Znajomi i opinie o aplikacji."""
import logging

from django.db import transaction
from django.db.models import Q
from langdetect import LangDetectException, detect
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from api.exceptions import ApiError, NotFound
from api.live.broadcast import user_event
from api.models import Friendship, Opinions, ProjectShare, UserModel
from api.nlp_predict import SUPPORTED_LANGUAGES, ModelUnavailable, predict_sentiment
from api.serializers import FriendRequestSerializer, FriendSerializer, OpinionSerializer
from api.views.members import revoke_shares

logger = logging.getLogger(__name__)


# --- Znajomi ---
#
# Znajomość to dwa rekordy Friendship (A -> B i B -> A) ze statusem "accepted".
# Zaproszenie to jeden rekord "pending" od zapraszającego. Zmiany trafiają na żywo
# do drugiej osoby (zdarzenie "friends.changed" przez WebSocket).

def friends_changed(*user_ids):
    user_event(user_ids, "friends.changed")


def make_friends(user_a, user_b):
    for from_user, to_user in ((user_a, user_b), (user_b, user_a)):
        Friendship.objects.update_or_create(from_user=from_user, to_user=to_user,
                                            defaults={"status": "accepted"})


class FriendListView(APIView):

    def get(self, request):
        friends = (Friendship.objects.filter(from_user=request.user, status="accepted")
                   .select_related("to_user").order_by("to_user__username"))
        return Response(FriendSerializer(friends, many=True).data)


class FriendDetailView(APIView):
    """DELETE – usunięcie znajomego; odbiera też wzajemne udostępnienia projektów."""

    def delete(self, request, user_id):
        friendships = Friendship.objects.filter(
            Q(from_user=request.user, to_user_id=user_id) | Q(from_user_id=user_id, to_user=request.user)
        )
        if not friendships.filter(status="accepted").exists():
            raise NotFound("Ten użytkownik nie jest Twoim znajomym.", "friend_not_found")

        with transaction.atomic():
            friendships.delete()
            revoke_shares(ProjectShare.objects.filter(
                Q(project__user=request.user, user_id=user_id) | Q(project__user_id=user_id, user=request.user)
            ))
            friends_changed(request.user.id, user_id)
        return Response(status=status.HTTP_204_NO_CONTENT)


class FriendRequestListView(APIView):
    """GET – zaproszenia otrzymane (incoming) i wysłane (outgoing), POST – wysłanie zaproszenia."""

    def get(self, request):
        context = {"user": request.user}
        incoming = (Friendship.objects.filter(to_user=request.user, status="pending")
                    .select_related("from_user").order_by("-created_at"))
        outgoing = (Friendship.objects.filter(from_user=request.user, status="pending")
                    .select_related("to_user").order_by("-created_at"))
        return Response({
            "incoming": FriendRequestSerializer(incoming, many=True, context=context).data,
            "outgoing": FriendRequestSerializer(outgoing, many=True, context=context).data,
        })

    def post(self, request):
        username = (request.data.get("username") or "").strip()
        if not username:
            raise ApiError("Podaj login użytkownika.", "username_missing")

        to_user = UserModel.objects.filter(username=username).first()
        if to_user is None:
            raise NotFound("Użytkownik nie istnieje.", "user_not_found")
        if to_user == request.user:
            raise ApiError("Nie możesz zaprosić samego siebie.", "friend_self")

        existing = Friendship.objects.filter(from_user=request.user, to_user=to_user).first()
        if existing is not None:
            if existing.status == "accepted":
                raise ApiError("Ten użytkownik jest już Twoim znajomym.", "friend_already")
            raise ApiError("Zaproszenie zostało już wysłane.", "friend_request_exists")

        with transaction.atomic():
            reverse = Friendship.objects.filter(from_user=to_user, to_user=request.user, status="pending").first()
            if reverse is not None:
                # druga osoba już zaprosiła nas – zaproszenie w drugą stronę oznacza akceptację
                make_friends(request.user, to_user)
                friends_changed(request.user.id, to_user.id)
                return Response({"detail": "Jesteście teraz znajomymi.", "status": "accepted"},
                                status=status.HTTP_201_CREATED)

            Friendship.objects.create(from_user=request.user, to_user=to_user)
            friends_changed(to_user.id)
        return Response({"detail": "Zaproszenie wysłane.", "status": "pending"}, status=status.HTTP_201_CREATED)


class FriendRequestDetailView(APIView):
    """
    POST – akceptacja ({"action": "accept"}) lub odrzucenie ({"action": "reject"}) otrzymanego zaproszenia,
    DELETE – wycofanie wysłanego zaproszenia.
    """

    def post(self, request, pk):
        action = request.data.get("action")
        if action not in ("accept", "reject"):
            raise ApiError("Nieprawidłowa akcja.", "invalid_action")

        friendship = Friendship.objects.filter(id=pk, to_user=request.user, status="pending").first()
        if friendship is None:
            raise NotFound("Zaproszenie nie istnieje.", "friend_request_not_found")

        with transaction.atomic():
            if action == "reject":
                friendship.delete()
                detail = "Zaproszenie odrzucone."
            else:
                make_friends(friendship.from_user, request.user)
                detail = "Zaproszenie zaakceptowane."
            friends_changed(request.user.id, friendship.from_user_id)
        return Response({"detail": detail})

    def delete(self, request, pk):
        friendship = Friendship.objects.filter(id=pk, from_user=request.user, status="pending").first()
        if friendship is None:
            raise NotFound("Zaproszenie nie istnieje.", "friend_request_not_found")
        to_user_id = friendship.to_user_id
        friendship.delete()
        friends_changed(to_user_id)
        return Response(status=status.HTTP_204_NO_CONTENT)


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
