from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.contrib.auth.models import PermissionsMixin
from django.db import models
from django.utils.timezone import now
from django.conf import settings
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
        user = self.model(username=username, **extra_fields)
        '''
        user = self.model(username=username, auth_provider=auth_provider, **extra_fields) # Google Version
        '''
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

    #auth_provider = models.CharField(
    #    max_length=50,
    #    default="login",   # domyślnie rejestracja
    #    db_column="auth_provider"
    #)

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

    cost_estimate = models.JSONField(null=True, blank=True)
    vlan = models.JSONField(null=True, blank=True)
    ipv4 = models.JSONField(null=True, blank=True)
    devices = models.JSONField(default=list)
    topology = models.JSONField(null=True, blank=True)
    ai = models.JSONField(null=True, blank=True)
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