from django.contrib.auth import get_user_model
from rest_framework import serializers
from .models import UserModel


# Serializer od użytkownika
class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserModel  # Powiązanie z modelem od klienta
        fields = ['login', 'password','email']  # Pola do serializacji z bazy danych
        extra_kwargs = {"password": {"write_only": True}}  # Hasło dostępne tylko do zapisu niewidoczne w odpowiedzi

    # Tworzenie użytkownika
    def create(self, validated_data):
        user = UserModel.objects.create_user(
            login=validated_data['login'],
            password=validated_data['password'],
            email=validated_data['email'],
        )
        return user

class User_InfoSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserModel  # Powiązanie z modelem od klienta
        fields = ['login', 'email','last_login','date_joined']