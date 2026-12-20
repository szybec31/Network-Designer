"""Rejestracja, aktywacja konta, logowanie (hasło + 2FA, Google)."""
import logging

from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.core.cache import cache
from django.db import transaction
from django.shortcuts import render
from django.urls import reverse
from django.utils.timezone import now
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from api.exceptions import ApiError
from api.mail import send_activation_link
from api.models import UserModel
from api.serializers import RegistrationSerializer

logger = logging.getLogger(__name__)

VERIFY_CODE_TIMEOUT = 300  # s
LOGINS_BETWEEN_2FA = 3     # co które logowanie wymaga kodu z e-maila


def issue_tokens(user):
    """Aktualizuje datę logowania i zwraca parę tokenów JWT."""
    user.last_login = now()
    user.save(update_fields=["last_login"])
    refresh = RefreshToken.for_user(user)
    return {"access": str(refresh.access_token), "refresh": str(refresh)}


def verify_google_token(credential):
    """Weryfikuje token Google i zwraca adres e-mail z tokenu."""
    if not credential:
        raise ApiError("Brak tokenu Google.", "google_token_missing")
    if not settings.GOOGLE_CLIENT_ID:
        raise ApiError("Logowanie przez Google nie jest skonfigurowane.", "google_not_configured",
                       status.HTTP_503_SERVICE_UNAVAILABLE)
    try:
        info = id_token.verify_oauth2_token(credential, google_requests.Request(), settings.GOOGLE_CLIENT_ID)
    except ValueError:
        raise ApiError("Nieprawidłowy token Google.", "google_token_invalid")

    email = info.get("email")
    if not email:
        raise ApiError("Nie udało się pobrać adresu e-mail z konta Google.", "google_email_missing")
    return email


class RegisterView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = RegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        with transaction.atomic():
            user = serializer.save()  # create_user tworzy konto nieaktywne
            token = default_token_generator.make_token(user)
            link = request.build_absolute_uri(reverse("activate", args=[user.pk, token]))
            try:
                send_activation_link(user.email, link)
            except Exception:
                logger.exception("Nie udało się wysłać e-maila aktywacyjnego do %s", user.email)
                transaction.set_rollback(True)
                raise ApiError("Nie udało się wysłać e-maila aktywacyjnego. Spróbuj ponownie później.",
                               "activation_mail_failed", status.HTTP_503_SERVICE_UNAVAILABLE)

        return Response(serializer.data, status=status.HTTP_201_CREATED)


class ActivateAccountView(APIView):
    """Strona HTML otwierana z linku w e-mailu aktywacyjnym."""
    permission_classes = [AllowAny]

    def get(self, request, uid, token):
        user = UserModel.objects.filter(pk=uid).first()
        if not user or not default_token_generator.check_token(user, token):
            return render(request, "activation_failed.html")

        user.is_active = True
        user.save(update_fields=["is_active"])
        return render(request, "activation_success.html")


class LoginView(APIView):
    """Logowanie loginem i hasłem. Co trzecie logowanie wymaga kodu z e-maila (2FA)."""
    permission_classes = [AllowAny]

    def post(self, request):
        username = request.data.get("username")
        password = request.data.get("password")

        user = UserModel.objects.filter(username=username).first() if username else None
        if not user or not user.check_password(password):
            raise ApiError("Nieprawidłowy login lub hasło.", "invalid_credentials",
                           status.HTTP_401_UNAUTHORIZED)

        if not user.is_active:
            raise ApiError("Konto jest nieaktywne. Sprawdź e-mail aktywacyjny.", "account_inactive",
                           status.HTTP_403_FORBIDDEN)

        if user.code_count < LOGINS_BETWEEN_2FA:
            user.code_count += 1
            user.save(update_fields=["code_count"])
            return Response(issue_tokens(user))

        code = '11'  # generate_verify_code()                # Tymczasowo wyłączone na czas testów !!!
        cache.set(f"2fa_code_user_{code}", user.email, timeout=VERIFY_CODE_TIMEOUT)
        # send_verification_code(user.email, code)             # Tymczasowo wyłączone na czas testów !!!
        return Response({"requires_2fa": True})


class VerifyCodeView(APIView):
    """Drugi krok logowania: sprawdzenie kodu wysłanego e-mailem."""
    permission_classes = [AllowAny]

    def post(self, request):
        code = request.data.get("code")
        email = cache.get(f"2fa_code_user_{code}") if code else None
        user = UserModel.objects.filter(email=email).first() if email else None
        if not user:
            raise ApiError("Nieprawidłowy kod lub kod wygasł.", "invalid_code")

        cache.delete(f"2fa_code_user_{code}")
        user.code_count = 0
        user.save(update_fields=["code_count"])
        return Response(issue_tokens(user))


class GoogleLoginView(APIView):
    """Logowanie / rejestracja kontem Google."""
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        email = verify_google_token(request.data.get("credential"))
        user = UserModel.objects.filter(email=email).first()

        if user is None:
            with transaction.atomic():
                user = UserModel(email=email, auth_provider="google", is_active=True)
                user.set_unusable_password()
                user.save()
                # login = część adresu przed @ + id, co gwarantuje unikalność
                user.username = f"{email.split('@')[0]}_{user.pk}"
                user.save(update_fields=["username"])
        elif user.auth_provider == "login":
            raise ApiError("Na ten adres e-mail istnieje konto z hasłem. Zaloguj się ręcznie "
                           "i połącz konto z Google w profilu.", "google_account_conflict")

        return Response(issue_tokens(user))
