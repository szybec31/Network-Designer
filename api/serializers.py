from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils.timezone import now
from rest_framework import serializers
from rest_framework.validators import UniqueValidator
from PIL import Image

from .models import Building, FloorPlans, Friendship, Opinions, Projects, ProjectShare, Threat, UserModel

# Użytkownik jest "online", jeśli odezwał się (ping co 30 s) w tym oknie czasowym
ONLINE_THRESHOLD_SECONDS = 60

USERNAME_TAKEN = "Taki login już istnieje. Wybierz inny."
EMAIL_TAKEN = "Podany adres e-mail jest już zajęty."


def _unique(message):
    return UniqueValidator(queryset=UserModel.objects.all(), message=message)


# --- Użytkownicy ---

class RegistrationSerializer(serializers.ModelSerializer):
    username = serializers.CharField(max_length=150, validators=[_unique(USERNAME_TAKEN)])
    email = serializers.EmailField(validators=[_unique(EMAIL_TAKEN)])
    password = serializers.CharField(write_only=True)

    class Meta:
        model = UserModel
        fields = ["username", "email", "password"]

    def validate_password(self, value):
        try:
            validate_password(value)
        except DjangoValidationError as e:
            raise serializers.ValidationError(e.messages)
        return value

    def create(self, validated_data):
        return UserModel.objects.create_user(**validated_data)


class UserInfoSerializer(serializers.ModelSerializer):
    """Dane zalogowanego użytkownika; przy PATCH można zmienić login i e-mail."""
    username = serializers.CharField(max_length=150, validators=[_unique(USERNAME_TAKEN)])
    email = serializers.EmailField(validators=[_unique(EMAIL_TAKEN)])

    class Meta:
        model = UserModel
        fields = ["username", "email", "last_login", "date_joined", "auth_provider"]
        read_only_fields = ["last_login", "date_joined", "auth_provider"]


class PasswordChangeSerializer(serializers.Serializer):
    old_password = serializers.CharField()
    new_password = serializers.CharField()

    def validate_old_password(self, value):
        if not self.context["user"].check_password(value):
            raise serializers.ValidationError("Stare hasło jest niepoprawne.")
        return value

    def validate_new_password(self, value):
        try:
            validate_password(value, user=self.context["user"])
        except DjangoValidationError as e:
            raise serializers.ValidationError(e.messages)
        return value


# --- Projekty ---

class ProjectSerializer(serializers.ModelSerializer):
    owner = serializers.CharField(source="user.username", read_only=True)
    # rola zalogowanego użytkownika: "owner", "editor" albo "viewer" (ustawiana w widoku)
    role = serializers.SerializerMethodField()

    class Meta:
        model = Projects
        fields = ["project_id", "user", "owner", "role", "title", "description", "date_created", "last_visited",
                  "approved_steps"]
        read_only_fields = ["project_id", "user", "date_created", "last_visited", "approved_steps"]
        extra_kwargs = {
            "title": {"error_messages": {"max_length": "Tytuł nie może mieć więcej niż 30 znaków."}},
            "description": {
                "allow_blank": True,
                "error_messages": {"max_length": "Opis nie może mieć więcej niż 200 znaków."},
            },
        }

    def get_role(self, obj):
        return getattr(obj, "role", "owner")


class ThreatSerializer(serializers.ModelSerializer):
    class Meta:
        model = Threat
        fields = ["id", "name", "description", "mitigation"]


# --- Infrastruktura fizyczna ---

def _validate_scale(value):
    """Skala planu: dwa punkty na obrazie i odległość między nimi w metrach."""
    if value is None:
        return None
    try:
        points = value["points"]
        (x1, y1), (x2, y2) = [(float(x), float(y)) for x, y in points]
        distance_m = float(value["distance_m"])
    except (KeyError, TypeError, ValueError):
        raise serializers.ValidationError("Skala musi zawierać dwa punkty i odległość w metrach.", "invalid_scale")
    pixels = ((x2 - x1) ** 2 + (y2 - y1) ** 2) ** 0.5
    if distance_m <= 0 or pixels < 1:
        raise serializers.ValidationError("Punkty skali muszą być różne, a odległość większa od zera.", "invalid_scale")
    return {"points": [[x1, y1], [x2, y2]], "distance_m": distance_m, "px_per_m": round(pixels / distance_m, 4)}


class FloorPlanSerializer(serializers.ModelSerializer):
    """Piętro bez schematu fizycznego (ten ma własny endpoint) – lista budynków zostaje lekka."""

    class Meta:
        model = FloorPlans
        fields = ["floor_id", "title", "level", "image", "image_width", "image_height", "scale", "building"]
        read_only_fields = ["floor_id", "image_width", "image_height", "building"]
        extra_kwargs = {"title": {"error_messages": {"blank": "Nazwa piętra jest wymagana."}}}

    def validate_scale(self, value):
        return _validate_scale(value)

    @staticmethod
    def _with_dimensions(validated_data):
        image = validated_data.get("image")
        if image:
            image.seek(0)
            validated_data["image_width"], validated_data["image_height"] = Image.open(image).size
            image.seek(0)
        return validated_data

    def create(self, validated_data):
        return super().create(self._with_dimensions(validated_data))

    def update(self, instance, validated_data):
        return super().update(instance, self._with_dimensions(validated_data))


class BuildingSerializer(serializers.ModelSerializer):
    floors = FloorPlanSerializer(many=True, read_only=True, source="floorplans")

    class Meta:
        model = Building
        fields = ["building_id", "name", "description", "floors"]
        extra_kwargs = {"name": {"error_messages": {"blank": "Nazwa budynku jest wymagana."}}}


# --- Znajomi i opinie ---

def is_online(user):
    last_seen = user.last_seen
    return bool(last_seen) and (now() - last_seen).total_seconds() < ONLINE_THRESHOLD_SECONDS


class FriendSerializer(serializers.ModelSerializer):
    """Znajomy (relacja Friendship od zalogowanego użytkownika)."""
    user_id = serializers.IntegerField(source="to_user.id", read_only=True)
    username = serializers.CharField(source="to_user.username", read_only=True)
    last_seen = serializers.DateTimeField(source="to_user.last_seen", read_only=True)
    is_online = serializers.SerializerMethodField()

    class Meta:
        model = Friendship
        fields = ["id", "user_id", "username", "status", "last_seen", "is_online"]

    def get_is_online(self, obj):
        return is_online(obj.to_user)


class FriendRequestSerializer(serializers.ModelSerializer):
    """Zaproszenie; `username` to druga osoba (nadawca otrzymanego albo adresat wysłanego)."""
    username = serializers.SerializerMethodField()

    class Meta:
        model = Friendship
        fields = ["id", "username", "created_at"]

    def get_username(self, obj):
        other = obj.to_user if obj.from_user_id == self.context["user"].id else obj.from_user
        return other.username


class ProjectMemberSerializer(serializers.ModelSerializer):
    user_id = serializers.IntegerField(source="user.id", read_only=True)
    username = serializers.CharField(source="user.username", read_only=True)
    is_online = serializers.SerializerMethodField()

    class Meta:
        model = ProjectShare
        fields = ["user_id", "username", "role", "is_online", "created_at"]

    def get_is_online(self, obj):
        return is_online(obj.user)


class OpinionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Opinions
        fields = ["opinion", "lang", "user_label", "prediction"]
        read_only_fields = ["lang", "prediction"]
