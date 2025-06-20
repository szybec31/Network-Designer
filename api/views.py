from django.contrib.auth import get_user_model
from django.contrib.auth.middleware import get_user
from django.contrib.auth.tokens import default_token_generator
from django.shortcuts import render
from django.views.static import serve
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView
from django.utils.timezone import now
from api.models import UserModel
from api.serializers import UserSerializer, User_InfoSerializer
from django.core.cache import cache
#from generator import generate_verify_code
from rest_framework import status
from .mail import ConfirmCode, activate_account

# Create your views here.

class Registration(APIView):
    permission_classes = [AllowAny]
    def post(self,request):
        print(request.data)
        serializer = UserSerializer(data=request.data)
        if serializer.is_valid():
            user = serializer.save()
            user.is_active = False
            user.save()

            token = default_token_generator.make_token(user)
            uid = user.pk
            activation_link = f"http://localhost:8000/activate/{uid}/{token}/"
            activate_account(user.email,activation_link)
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

class ActivateAccount(APIView):
    permission_classes = [AllowAny]

    def get(self, request, uid, token):
        try:
            user = UserModel.objects.get(pk=uid)
        except UserModel.DoesNotExist:
            return render(request, 'activation_failed.html')

        if default_token_generator.check_token(user, token):
            user.is_active = True
            user.save()
            return render(request, 'activation_success.html')
        else:
            return render(request, 'activation_failed.html')

class CustomTokenObtainPairView(TokenObtainPairView):
    def post(self, request, *args, **kwargs):
        login = request.data.get("login")
        password = request.data.get("password")
        user = get_user_model().objects.filter(login=login).first()
        email = user.email
        if user and user.check_password(password):
            if user.code_count != 3:
                refresh = RefreshToken.for_user(user)
                user.last_login = now()
                user.code_count+=1
                user.save()  # Zapisywanie zmian w bazie danych
                return Response({
                    "refresh": str(refresh),
                    "access": str(refresh.access_token),
                })
            else:
                code =  "11" #generate_verify_code() # Tymczasowo wyłączony  !!!!
                cache.set(f"2fa_code_user_{code}", email, timeout=300)
                # new_mail(email,code)               # Tymczasowo wyłączony  !!!!
                print(email)
                print(code)
                return Response("Kod weryfikacyjny wysłany na email")
        return Response("nieprawidłowy login lub hasło")

class ConfirmCode(APIView):
    permission_classes = [AllowAny]
    def post(self,request):
        code = request.data.get("code")
        email = cache.get(f"2fa_code_user_{code}")
        if not email:
            return Response("Nieprawidłowy kod lub kod wygasł")

        user = get_user_model().objects.get(email=email)
        refresh = RefreshToken.for_user(user)
        user.last_login = now()
        user.code_count = 0
        user.save()  # Zapisywanie zmian w bazie danych
        return Response({
            "refresh": str(refresh),
            "access": str(refresh.access_token),
        })

class User_Info(APIView):
    permission_classes = [IsAuthenticated]
    def get(self,request):
        id = request.user.id
        user = get_user_model()
        user_info = user.objects.get(id=id)
        serializer = User_InfoSerializer(user_info)
        return Response(serializer.data)

    def post(self,request):
        user = request.user
        old_password = request.data.get("old_password")
        new_password = request.data.get("new_password")

        if not user.check_password(old_password):
            return Response({"Szczegóły": "Stare hasło jest niepoprawne"})

        user.set_password(new_password)
        user.save()
        return Response({"Szczegóły": "Hasło zostało zmienione."})

    def put(self, request):
        user = request.user
        new_email = request.data.get("new_email")
        user.email = new_email
        user.save()
        return Response("Zmieniono email")