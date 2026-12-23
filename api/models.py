import os
import uuid

from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.contrib.auth.models import PermissionsMixin
from django.db import models
from django.utils.timezone import now
from django.conf import settings
from api.validators import validate_image_type, validate_image_size


# Create your models here.

# Model Admina
class CustomUserManager(BaseUserManager):
    def create_user(self, username, password=None,auth_provider="login", **extra_fields):  # Tworzenie nowego użytkownika
        if not username:  # Sprawdzanie, czy podano login
            raise ValueError('The Username field must be set')

        # Ustawienie domyślnych wartości dla opcjonalnych pól
        extra_fields.setdefault('is_superuser', 0)
        extra_fields.setdefault('last_login', now())
        extra_fields.setdefault('date_joined', now())
        extra_fields.setdefault('code_count', 3)
        #user = self.model(username=username, **extra_fields)

        user = self.model(username=username, auth_provider=auth_provider, **extra_fields) # Google Version

        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()

        user.save(using=self._db)  # Zapis użytkownika w bazie danych
        return user

# model Usera
class UserModel(AbstractBaseUser, PermissionsMixin):

    id = models.BigAutoField(primary_key=True, db_column='id')
    username = models.CharField(max_length=150,unique=True, null=True, blank=True, db_column='login')
    email = models.EmailField(unique=True,db_column='email')
    code_count = models.IntegerField(default=3, db_column='code_count')
    #username = models.CharField(max_length=150, unique=False, null=True, blank=True)

    is_superuser = models.IntegerField(default=0,db_column='is_superuser')
    is_staff = models.IntegerField(default=0,db_column='is_staff')
    is_active = models.BooleanField(default=False,db_column='is_active')
    last_login = models.DateTimeField(db_column='last_login', default=now)
    date_joined = models.DateTimeField(db_column='date_joined', default=now)
    last_seen = models.DateTimeField(null=True, blank=True)

    auth_provider = models.CharField(
        max_length=50,
        default="login",   # domyślnie rejestracja
        db_column="auth_provider"
    )

    objects = CustomUserManager()

    REQUIRED_FIELDS = ["username"]
    USERNAME_FIELD = "email"

    class Meta:
        db_table = "users"

    def __str__(self):
        return self.username

class Projects(models.Model):
    project_id = models.BigAutoField(primary_key=True, db_column='project_id')
    user = models.ForeignKey(UserModel, on_delete=models.CASCADE, related_name="projects", db_column="owner_id")
    title = models.CharField(max_length=30, db_column='title')
    description = models.CharField(max_length=200, db_column='description')
    date_created = models.DateTimeField(db_column='date_created', default=now)
    last_visited = models.DateTimeField(db_column='last_visited', default=now)
    approved_steps = models.JSONField(default=list, blank=True)

    cost_estimate = models.JSONField(null=True, blank=True)
    # mapa myśli: {nodes: [{id, parent, text, x, y, kind, color, note, collapsed}]}
    mindmap = models.JSONField(null=True, blank=True)
    workgroups = models.JSONField(null=True, blank=True)
    # szacowanie ruchu: {settings: {...}, profiles: {zasób: {...}}, groups: {klucz grupy: {...}}}
    traffic = models.JSONField(null=True, blank=True)
    # waluta podsumowań i kursy walut: {display, rates: {EUR, USD}, date, source}
    currency = models.JSONField(null=True, blank=True)
    vlan = models.JSONField(null=True, blank=True)
    ipv4 = models.JSONField(null=True, blank=True)
    devices = models.JSONField(default=list)
    topology = models.JSONField(null=True, blank=True)
    ai = models.JSONField(null=True, blank=True)
    # numer wersji każdego modułu edytowanego na żywo, np. {"vlan": 12} – patrz api/live/
    live_versions = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = "projects"

class Threat(models.Model):
    name = models.CharField(max_length=255)  # Typ zagrożenia, np. "Atak DDoS"
    description = models.TextField()         # Opis zagrożenia
    mitigation = models.TextField()          # Mechanizm zabezpieczenia

    class Meta:
        db_table = "threats"


class EndpointLog(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL
    )
    method = models.CharField(max_length=10)
    path = models.CharField(max_length=255)
    status_code = models.PositiveIntegerField()
    timestamp = models.DateTimeField(default=now)

    def __str__(self):
        return f"[{self.method}] {self.path} | {self.user or 'Anonymous'} | {self.status_code}"

class Building(models.Model):
    building_id = models.BigAutoField(primary_key=True,db_column="building_id")
    project_id = models.ForeignKey(Projects, on_delete=models.CASCADE, db_column="project_id")
    name = models.CharField(max_length=150,db_column="title")
    # adres, przeznaczenie, uwagi (np. "Biurowiec, ul. Prosta 1")
    description = models.CharField(max_length=300, blank=True, default="")

    class Meta:
        db_table = "buildings"
        ordering = ["building_id"]


def numbered_upload_path(instance, filename):
    """Unikalna nazwa pliku planu: project_B<budynek>_<losowy fragment>.<rozszerzenie>."""
    ext = filename.rsplit('.', 1)[-1].lower() if '.' in filename else 'png'
    building = instance.building.building_id if instance.building_id else 'new'
    return os.path.join("UserPlans", f"project_B{building}_{uuid.uuid4().hex[:12]}.{ext}")


class FloorPlans(models.Model):
    floor_id = models.BigAutoField(primary_key=True,db_column="floor_id")
    title = models.CharField(max_length=150,db_column="title")
    # kondygnacja: -1 piwnica, 0 parter, 1 pierwsze piętro...
    level = models.IntegerField(default=0)
    image = models.ImageField(upload_to=numbered_upload_path,validators=[validate_image_type,validate_image_size],db_column="image")
    # wymiary obrazu ustawiane przy wgraniu pliku (bez odczytu pliku przy każdym pobraniu piętra)
    image_width = models.PositiveIntegerField(null=True, blank=True)
    image_height = models.PositiveIntegerField(null=True, blank=True)
    # skala planu w pikselach oryginalnego obrazu:
    # {points: [[x1, y1], [x2, y2]], distance_m, px_per_m}
    scale = models.JSONField(null=True, blank=True)
    building = models.ForeignKey(Building,on_delete=models.CASCADE,db_column="building_id", related_name="floorplans",)
    physical = models.JSONField(null=True, blank=True)
    wifi = models.JSONField(null=True, blank=True, db_column="wifi")

    class Meta:
        db_table = "floorplans"
        ordering = ["level", "floor_id"]


User = settings.AUTH_USER_MODEL
class Friendship(models.Model):
    STATUS_CHOICES = (
        ("pending", "Pending"),
        ("accepted", "Accepted"),
        ("rejected", "Rejected"),
    )

    from_user = models.ForeignKey(
        User, related_name="sent_requests", on_delete=models.CASCADE
    )
    to_user = models.ForeignKey(
        User, related_name="received_requests", on_delete=models.CASCADE
    )
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default="pending")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("from_user", "to_user")

class ProjectShare(models.Model):
    """Udostępnienie projektu znajomemu: viewer – tylko odczyt, editor – odczyt i edycja modułów."""
    ROLE_VIEWER = "viewer"
    ROLE_EDITOR = "editor"
    ROLE_CHOICES = (
        (ROLE_VIEWER, "Odczyt"),
        (ROLE_EDITOR, "Edycja"),
    )

    project = models.ForeignKey(Projects,on_delete=models.CASCADE,related_name="shared_with")
    user = models.ForeignKey(User,on_delete=models.CASCADE,related_name="shared_projects")
    shared_by = models.ForeignKey(User,on_delete=models.CASCADE,related_name="projects_shared_by_me")
    role = models.CharField(max_length=10, choices=ROLE_CHOICES, default=ROLE_VIEWER)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("project", "user")

class Opinions(models.Model):
    SENTIMENT_CHOICES = [
        ('positive', 'Pozytywny'),
        ('negative', 'Negatywny'),
        ('neutral', 'Neutralny'),
    ]
    opinion_id = models.BigAutoField(primary_key=True,db_column="opinion_id")
    user = models.ForeignKey(UserModel, on_delete=models.CASCADE, db_column="user_id")
    opinion = models.TextField(max_length=500,db_column="opinion")
    lang = models.CharField(max_length=2,db_column="lang")
    user_label = models.CharField(max_length=10,choices=SENTIMENT_CHOICES,db_column="user_label")
    prediction = models.CharField(max_length=10,db_column="prediction")