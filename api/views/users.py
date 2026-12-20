"""Profil zalogowanego użytkownika."""
from django.utils.timezone import now
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from api.exceptions import ApiError
from api.serializers import PasswordChangeSerializer, UserInfoSerializer
from api.views.auth import verify_google_token


class MeView(APIView):
    """GET – dane profilu, PATCH – zmiana loginu i/lub e-maila."""

    def get(self, request):
        return Response(UserInfoSerializer(request.user).data)

    def patch(self, request):
        user = request.user
        if "email" in request.data and user.auth_provider != "login":
            raise ApiError("Adresu e-mail konta połączonego z Google nie można zmienić.",
                           "google_email_locked")

        serializer = UserInfoSerializer(user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class PasswordChangeView(APIView):

    def post(self, request):
        user = request.user
        if not user.has_usable_password():
            raise ApiError("Konta Google nie mają hasła do zmiany.", "google_password_locked")

        serializer = PasswordChangeSerializer(data=request.data, context={"user": user})
        serializer.is_valid(raise_exception=True)

        user.set_password(serializer.validated_data["new_password"])
        user.save(update_fields=["password"])
        return Response({"detail": "Hasło zostało zmienione."})


class ConnectGoogleView(APIView):
    """Połączenie konta z hasłem z kontem Google o tym samym adresie e-mail."""

    def post(self, request):
        email = verify_google_token(request.data.get("credential"))
        user = request.user

        if user.email != email:
            raise ApiError("E-mail konta Google nie zgadza się z e-mailem Twojego konta.",
                           "google_email_mismatch")

        if user.auth_provider == "login":
            user.auth_provider = "both"
            user.save(update_fields=["auth_provider"])
            return Response({"detail": "Konto zostało połączone z Google."})

        return Response({"detail": "Konto jest już połączone z Google."})


class PingView(APIView):
    """Wywoływany cyklicznie przez frontend – utrzymuje status online."""

    def post(self, request):
        request.user.last_seen = now()
        request.user.save(update_fields=["last_seen"])
        return Response(status=status.HTTP_204_NO_CONTENT)
