import os

from django.contrib.auth import get_user_model
from rest_framework import serializers
from .models import UserModel, Projects, Threat, FloorPlans, Building
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from .models import Friendship
from django.utils.timezone import now

# Serializer od użytkownika
class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserModel  # Powiązanie z modelem od klienta
        fields = ['username', 'password','email']  # Pola do serializacji z bazy danych
        extra_kwargs = {"password": {"write_only": True}}  # Hasło dostępne tylko do zapisu niewidoczne w odpowiedzi

    def validate_password(self, value):
        try:
            validate_password(value)
        except ValidationError as e:
            raise serializers.ValidationError(e.messages)
        return value

    # Tworzenie użytkownika
    def create(self, validated_data):
        user = UserModel.objects.create_user(
            username=validated_data['username'],
            password=validated_data['password'],
            email=validated_data['email'],
        )
        return user

class User_InfoSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserModel  # Powiązanie z modelem od klienta
        fields = ['username', 'email','last_login','date_joined',"auth_provider"]

class ProjectSerializer(serializers.ModelSerializer):
    class Meta:
        model = Projects  # Powiązanie z modelem projekt
        fields = ['project_id','user', 'title','description','date_created','last_visited']
        extra_kwargs = {
            'date_created': {'required': False},
            'last_visited': {'required': False},
        }

    def validate_title(self, value):
        if len(value) > 30:
            raise serializers.ValidationError("Tytuł nie może mieć więcej niż 30 znaków.")
        return value

    def validate_description(self, value):
        if len(value) > 200:
            raise serializers.ValidationError("Opis nie może mieć więcej niż 200 znaków.")
        return value

class ThreatSerializer(serializers.ModelSerializer):
    class Meta:
        model = Threat
        fields = ['id', 'name', 'description', 'mitigation']


class FloorPlanSerializer(serializers.ModelSerializer):
    class Meta:
        model = FloorPlans
        fields = ["floor_id", "title", "image", "building"]
        read_only_fields = ["floor_id", "building"]


class BuildingSerializer(serializers.ModelSerializer):
    floors = FloorPlanSerializer(
        many=True,
        read_only=True,
        source="floorplans"
    )

    class Meta:
        model = Building
        fields = [
            "building_id",
            "name",
            "floors"
        ]

# Dodawanie znajomych
class FriendSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source="to_user.username", read_only=True)
    last_seen = serializers.DateTimeField(source="to_user.last_seen", read_only=True)

    is_online = serializers.SerializerMethodField()

    class Meta:
        model = Friendship
        fields = ["id", "username", "status", "last_seen", "is_online"]

    def get_is_online(self, obj):
        if obj.to_user.last_seen:
            return (now() - obj.to_user.last_seen).seconds < 30
        return False