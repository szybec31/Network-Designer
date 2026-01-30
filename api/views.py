import json
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.contrib.auth import get_user_model
from django.contrib.auth.middleware import get_user
from django.contrib.auth.tokens import default_token_generator
from django.core.serializers import serialize
from django.shortcuts import render
from django.views.static import serve
from dotenv import load_dotenv
from markdown_it.rules_block import table
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView
from django.utils.timezone import now
from urllib3 import request
from django.db import IntegrityError
from api.models import UserModel, Projects, FloorPlans, Building, Friendship
from api.serializers import UserSerializer, User_InfoSerializer, ProjectSerializer, FloorPlanSerializer, \
    BuildingSerializer, FriendSerializer
from django.core.cache import cache
from .generator import generate_verify_code
from rest_framework import status
from .mail import ConfirmCodeMail, activate_account
from .models import Projects
from django.shortcuts import get_object_or_404
import csv
from django.http import HttpResponse
from .addressing import generuj_podsieci,  wypisz_tabele, serialize_ipv4_table
from .models import Threat
from .serializers import ThreatSerializer
from django.http import FileResponse
import os
from django.conf import settings
import requests
from django.http import JsonResponse
from google.oauth2 import id_token
from google.auth.transport import requests as google_request
from django.views.decorators.csrf import csrf_exempt
#from django.contrib.auth import login
from django.db.models import Max
import logging

# Create your views here.

#Rejestracja nowego użytkownika
class Registration(APIView):
    permission_classes = [AllowAny]
    def post(self,request):
        print(request.data)
        serializer = UserSerializer(data=request.data)
        if serializer.is_valid():
            user = serializer.save()
            user.is_active = False
            user.save()
            # Uwtorzenie liku do aktywacji konta
            token = default_token_generator.make_token(user)
            uid = user.pk
            activation_link = f"http://127.0.0.1:8000/activate/{uid}/{token}/"
            activate_account(user.email,activation_link)    # Wysłanie emaila z linkiem
            return Response(serializer.data, status=status.HTTP_201_CREATED)

        # Własne komunikaty błędów
        errors = serializer.errors
        custom_errors = {}

        if "username" in errors:
            custom_errors["username"] = "Taki login już istnieje. Wybierz inny."
        if "email" in errors:
            custom_errors["email"] = "Podany adres email jest już zajęty."
        if "password" in errors:
            custom_errors["password"] = errors["password"]

        # Jeżeli są inne błędy, przekaż je dalej
        if not custom_errors:
            custom_errors = errors

        return Response(custom_errors, status=status.HTTP_400_BAD_REQUEST)

# Aktywacja konta użytkownika
class ActivateAccount(APIView):
    permission_classes = [AllowAny]

    def get(self, request, uid, token):
        # Sprawdzenie czy użytkonik istnieje
        try:
            user = UserModel.objects.get(pk=uid)
        except UserModel.DoesNotExist:
            return render(request, 'activation_failed.html')

        # Sprawdzenie tokenu aktywacyjnego i aktywacja konta
        if default_token_generator.check_token(user, token):
            user.is_active = True
            user.save()
            return render(request, 'activation_success.html')
        else:
            return render(request, 'activation_failed.html')



# Logowanie
class CustomTokenObtainPairView(TokenObtainPairView):
    def post(self, request, *args, **kwargs):
        username = request.data.get("username")
        password = request.data.get("password")
        user = get_user_model().objects.filter(username=username).first()

        if not user:
            return Response(
                {"detail": "Nieprawidłowy login lub hasło."},
                status=status.HTTP_401_UNAUTHORIZED
            )

        if not user.check_password(password):
            return Response(
                {"detail": "Nieprawidłowy login lub hasło."},
                status=status.HTTP_401_UNAUTHORIZED
            )

        # sprawdź aktywację konta
        if not user.is_active:
            return Response(
                {"detail": "Konto jest nieaktywne. Sprawdź maila aktywacyjnego."},
                status=status.HTTP_403_FORBIDDEN
            )
        # pierwsze i co trzecie logowanie wysyła kod weryfikacyjny na email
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
                code = '11' #generate_verify_code() # Tymczasowo wyłączony  !!!!
                cache.set(f"2fa_code_user_{code}", user.email, timeout=300)
                #ConfirmCodeMail(user.email,code)               # Tymczasowo wyłączony  !!!!
                print(user.email)
                print(code)
                return Response({"requires_2fa": "true"})
        return Response("nieprawidłowy login lub hasło")

# Sprawdzenie poprawności kodu weryfikacyjnego do przypisanego emaila użytkownika
class ConfirmCode(APIView):
    permission_classes = [AllowAny]
    def post(self,request):
        code = request.data.get("code")
        email = cache.get(f"2fa_code_user_{code}")
        if not email:
            return Response({"detail": "Nieprawidłowy kod lub kod wygasł"}, status=status.HTTP_400_BAD_REQUEST)

        user = get_user_model().objects.get(email=email)
        refresh = RefreshToken.for_user(user)
        user.last_login = now()
        user.code_count = 0
        user.save()  # Zapisywanie zmian w bazie danych
        return Response({
            "refresh": str(refresh),
            "access": str(refresh.access_token),
        })

# Dane zalogowanego użytkownika
class User_Info(APIView):
    permission_classes = [IsAuthenticated]
    # Wyświetlenie informacji o zalogowanym użytkowniku
    def get(self,request):
        id = request.user.id
        user = get_user_model()
        user_info = user.objects.get(id=id)
        serializer = User_InfoSerializer(user_info)
        return Response(serializer.data)
    # Zmiana hasła użytkownika
    def post(self,request):
        user = request.user

        # blokada dla kont Google (password == "" albo None)
        if not user.has_usable_password():
            return Response(
                {"error": "Użytkownicy zalogowani przez Google nie mogą zmieniać hasła."},
                status=status.HTTP_400_BAD_REQUEST
            )

        old_password = request.data.get("old_password")
        new_password = request.data.get("new_password")

        # sprawdzenie starego hasła
        if not user.check_password(old_password):
            return Response(
                {"old_password": ["Stare hasło jest niepoprawne."]},
                status=status.HTTP_400_BAD_REQUEST
            )

        # walidacja nowego hasła
        try:
            validate_password(new_password, user=user)
        except DjangoValidationError as e:
            return Response({"password": e.messages}, status=status.HTTP_400_BAD_REQUEST)

        # ustawienie nowego hasła
        user.set_password(new_password)
        user.save()

        return Response({"detail": "Hasło zostało zmienione."}, status=status.HTTP_200_OK)

    # Zmiana emaila użytkownika
    def put(self, request):
        user = request.user

        # blokada dla kont Google (password == "" albo None)
        if not user.has_usable_password():
            return Response(
                {"error": "Użytkownicy zalogowani przez Google nie mogą zmieniać hasła."},
                status=status.HTTP_400_BAD_REQUEST
            )

        new_email = request.data.get("new_email")
        if new_email:
            try:
                user.email = new_email
                user.save()
            except IntegrityError:
                return Response(
                    {"error": "Ten adres e-mail jest już zajęty."},
                    status=status.HTTP_400_BAD_REQUEST
                )
        return Response("Zmieniono email")

    # Zmiana loginu użytkownika
    def patch(self, request):
        user = request.user
        new_username = request.data.get("new_username")

        if new_username:
            try:
                user.username = new_username
                user.save()
            except IntegrityError:
                return Response(
                    {"error": "Ten login jest już zajęty."},
                    status=status.HTTP_400_BAD_REQUEST
                )
        return Response("Zmieniono Login")

class ProjectView(APIView):
    permission_classes = [IsAuthenticated]
    # Wyświetlenie wszystkich projektów użytkownika
    def get(self,request):
        projects = Projects.objects.filter(user=request.user).order_by('-date_created')
        serializer = ProjectSerializer(projects,many=True)
        return Response(serializer.data)

    # Utworzenie nowego projektu
    def post(self,request):
        user = request.user
        data = request.data
        data['user'] = user.id
        data['date_created'] = now()
        data['last_visited'] = now()
        serializer = ProjectSerializer(data=data)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data)
        else:
            return Response(serializer.errors)
    # Modyfikacja nazwy istniejącego projektu
    def put(self, request, pk):
        try:
            project = Projects.objects.get(pk=pk)
        except Projects.DoesNotExist:
            return Response({"error": "Projekt nie istnieje."}, status=status.HTTP_404_NOT_FOUND)

        # Sprawdzenie właściciela
        if project.user != request.user:
            return Response({"error": "Brak dostępu do tego projektu."}, status=status.HTTP_403_FORBIDDEN)

        title = request.data.get("title", project.title)
        description = request.data.get("description", project.description)

        if len(title) > 30 or len(description) > 200:
            return Response({"error": "Za duża ilość znaków."}, status=status.HTTP_400_BAD_REQUEST)

        project.title = title
        project.description = description
        project.save()

        return Response({"details": "Projekt zmodyfikowany"}, status=status.HTTP_200_OK)


class ProjectDetails(APIView):
    permission_classes = [IsAuthenticated]

    # Szczegóły projektu
    def get(self, request, pk):
        try:
            project = Projects.objects.get(pk=pk)
        except Projects.DoesNotExist:
            return Response({"error": "Projekt nie istnieje."}, status=status.HTTP_404_NOT_FOUND)

        # Sprawdź, czy użytkownik jest właścicielem projektu
        if project.user != request.user:
            return Response({"error": "Brak dostępu do tego projektu."}, status=status.HTTP_403_FORBIDDEN)

        # Aktualizacja `last_visited`
        project.last_visited = now()
        project.save(update_fields=["last_visited"])

        serializer = ProjectSerializer(project)
        return Response(serializer.data, status=status.HTTP_200_OK)

    # Usunięcie projektu
    def delete(self, request, pk):
        try:
            project = Projects.objects.get(pk=pk)
        except Projects.DoesNotExist:
            return Response({"error": "Projekt nie istnieje."}, status=status.HTTP_404_NOT_FOUND)

        if project.user != request.user:
            return Response({"error": "Brak dostępu do tego projektu."}, status=status.HTTP_403_FORBIDDEN)

        floors = FloorPlans.objects.filter(building__project_id=project)
        for floor in floors:
            floor.image.delete(save=False)

        project.delete()
        return Response({"details": "Projekt usunięty."}, status=status.HTTP_204_NO_CONTENT)

# Kosztorys użytkownika
class CostEstimateView(APIView):
    permission_classes = [IsAuthenticated]

    # Zapisanie kosztorysu
    def patch(self, request, pk):
        try:
            project = Projects.objects.get(pk=pk)
        except Projects.DoesNotExist:
            return Response({"error": "Projekt nie istnieje."}, status=status.HTTP_404_NOT_FOUND)

        if project.user != request.user:
            return Response({"error": "Brak dostępu do tego projektu."}, status=status.HTTP_403_FORBIDDEN)

        cost_estimate = request.data.get("cost_estimate")
        project.cost_estimate = cost_estimate
        project.save()

        return Response({"message": "Kosztorys zapisany."}, status=status.HTTP_200_OK)

    # Pobranie kosztorysu
    def get(self, request, pk):
        try:
            project = Projects.objects.get(pk=pk)
        except Projects.DoesNotExist:
            return Response({"error": "Projekt nie istnieje."}, status=status.HTTP_404_NOT_FOUND)

        if project.user != request.user:
            return Response({"error": "Brak dostępu do tego projektu."}, status=status.HTTP_403_FORBIDDEN)

        data = project.cost_estimate
        return Response({"cost_estimate": data}, status=status.HTTP_200_OK)

# Eksport kosztorysu do csv
class ExportCostEstimateCSV(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        try:
            project = Projects.objects.get(pk=pk)
        except Projects.DoesNotExist:
            return Response({"error": "Projekt nie istnieje."}, status=status.HTTP_404_NOT_FOUND)

        if project.user != request.user:
            return Response({"error": "Brak dostępu do tego projektu."}, status=status.HTTP_403_FORBIDDEN)

        cost_estimate = project.cost_estimate or []

        if not cost_estimate:
            return Response({"error": "Brak danych kosztorysu."}, status=status.HTTP_404_NOT_FOUND)

        # Przygotowanie odpowiedzi CSV
        response = HttpResponse(content_type='text/csv')
        response['Content-Disposition'] = f'attachment; filename="kosztorys_projekt_{pk}.csv"'
        response.write('\ufeff')  # BOM dla Excel

        writer = csv.writer(response)
        writer.writerow(['Nazwa', 'Liczba', 'Koszt', 'Total'])
        for row in cost_estimate:
            writer.writerow([
                row.get('item', ''),
                row.get('quantity', ''),
                row.get('price', ''),
                row.get('total', '')
            ])

        return response

class VlanView(APIView):
    permission_classes = [IsAuthenticated]

    # Zapis VLANów
    def patch(self, request, pk):
        try:
            project = Projects.objects.get(pk=pk)
        except Projects.DoesNotExist:
            return Response({"error": "Projekt nie istnieje."}, status=status.HTTP_404_NOT_FOUND)

        if project.user != request.user:
            return Response({"error": "Brak dostępu do tego projektu."}, status=status.HTTP_403_FORBIDDEN)

        vlan = request.data.get("vlan")
        project.vlan = vlan
        project.save()
        return Response({"message": "VLAN zapisany."}, status=status.HTTP_200_OK)

    # Odczyt VLANów
    def get(self, request, pk):
        try:
            project = Projects.objects.get(pk=pk)
        except Projects.DoesNotExist:
            return Response({"error": "Projekt nie istnieje."}, status=status.HTTP_404_NOT_FOUND)

        if project.user != request.user:
            return Response({"error": "Brak dostępu do tego projektu."}, status=status.HTTP_403_FORBIDDEN)

        data = project.vlan
        return Response({"vlan": data}, status=status.HTTP_200_OK)

# Eksport VLAN do CSV
class ExportVlanCSV(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        # Pobranie projektu
        try:
            project = Projects.objects.get(pk=pk)
        except Projects.DoesNotExist:
            return Response({"error": "Projekt nie istnieje."}, status=status.HTTP_404_NOT_FOUND)

        if project.user != request.user:
            return Response({"error": "Brak dostępu do tego projektu."}, status=status.HTTP_403_FORBIDDEN)

        vlan = project.vlan or []

        if not vlan:
            return Response({"error": "Brak danych VLAN."}, status=status.HTTP_404_NOT_FOUND)

        # Przygotowanie odpowiedzi CSV
        response = HttpResponse(content_type='text/csv')
        response['Content-Disposition'] = f'attachment; filename="vlan_projekt_{pk}.csv"'
        response.write('\ufeff')  # BOM dla Excela

        writer = csv.writer(response)
        writer.writerow(['Id', 'Grupa Robocza', 'Ilość hostów'])
        for row in vlan:
            writer.writerow([
                row.get('id', ''),
                row.get('work_group', ''),
                row.get('hosts', '')
            ])

        return response

# Adresacja IPv4
class IPv4View(APIView):
    permission_classes = [IsAuthenticated]

    # Zapis adresacji
    def post(self, request, pk):
        try:
            project = Projects.objects.get(pk=pk)
        except Projects.DoesNotExist:
            return Response({"error": "Projekt nie istnieje."}, status=status.HTTP_404_NOT_FOUND)

        if project.user != request.user:
            return Response({"error": "Brak dostępu do tego projektu."}, status=status.HTTP_403_FORBIDDEN)

        adres_sieci = request.data.get("adres")
        wektor = request.data.get("wektor")
        try:
            tabela = generuj_podsieci(adres_sieci, wektor)
            wypisz_tabele(tabela)
            tabela_serialized = serialize_ipv4_table(tabela)
            project.ipv4 = tabela_serialized
            project.save()
            return Response(tabela_serialized, status=status.HTTP_200_OK)
        except ValueError as e:
            print("Blad:", e)
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    # Pobranie adresacji
    def get(self, request, pk):
        try:
            project = Projects.objects.get(pk=pk)
        except Projects.DoesNotExist:
            return Response({"error": "Projekt nie istnieje."}, status=status.HTTP_404_NOT_FOUND)

        if project.user != request.user:
            return Response({"error": "Brak dostępu do tego projektu."}, status=status.HTTP_403_FORBIDDEN)

        ipv4 = project.ipv4
        if isinstance(ipv4, str):
            try:
                ipv4 = json.loads(ipv4)
            except json.JSONDecodeError:
                return Response({"error": "Błąd formatu danych IPv4."}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
        ipv4 = ipv4 or []

        return Response({"ipv4": ipv4}, status=status.HTTP_200_OK)

# Eksport tabeli adresacji do CSV
class ExportIPv4CSV(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        # Pobranie projektu
        try:
            project = Projects.objects.get(pk=pk)
        except Projects.DoesNotExist:
            return Response({"error": "Projekt nie istnieje."}, status=status.HTTP_404_NOT_FOUND)

        if project.user != request.user:
            return Response({"error": "Brak dostępu do tego projektu."}, status=status.HTTP_403_FORBIDDEN)

        ipv4 = project.ipv4 or []

        if not ipv4:
            return Response({"error": "Brak danych adresacji IPv4."}, status=status.HTTP_404_NOT_FOUND)

        # Przygotowanie odpowiedzi CSV
        response = HttpResponse(content_type='text/csv')
        response['Content-Disposition'] = f'attachment; filename="ipv4_projekt_{pk}.csv"'
        response.write('\ufeff')  # BOM dla Excela

        writer = csv.writer(response)
        writer.writerow([
            'Numer', 'Hosty', 'Adres sieci', 'Pierwszy host', 'Ostatni host',
            'Broadcast', 'Maska', 'Prefiks', 'VLAN'
        ])
        for row in ipv4:
            writer.writerow([
                row.get('Numer', ''),
                row.get('Hosty', ''),
                row.get('Adres sieci', ''),
                row.get('Pierwszy host', ''),
                row.get('Ostatni host', ''),
                row.get('Broadcast', ''),
                row.get('Maska', ''),
                row.get('Prefiks', ''),
                row.get('VLAN', '')
            ])

        return response

# Schemat logiczny sieci
class Diagram(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        try:
            project = Projects.objects.get(pk=pk)
        except Projects.DoesNotExist:
            return Response({"error": "Projekt nie istnieje."}, status=status.HTTP_404_NOT_FOUND)

        if project.user != request.user:
            return Response({"error": "Brak dostępu do tego projektu."}, status=status.HTTP_403_FORBIDDEN)

        diagram_data = project.topology or {}
        return Response(diagram_data, status=status.HTTP_200_OK)

    def post(self, request, pk):
        try:
            project = Projects.objects.get(pk=pk)
        except Projects.DoesNotExist:
            return Response({"error": "Projekt nie istnieje."}, status=status.HTTP_404_NOT_FOUND)

        if project.user != request.user:
            return Response({"error": "Brak dostępu do tego projektu."}, status=status.HTTP_403_FORBIDDEN)

        diagram_data = request.data
        try:
            project.topology = diagram_data
            project.save()
            return Response(diagram_data, status=status.HTTP_200_OK)
        except ValueError as e:
            print("Blad:", e)
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

# Dodawanie modeli urządzeń
class DeviceModels(APIView):
    permission_classes = [IsAuthenticated]

    def get_project(self, pk, user):
        try:
            project = Projects.objects.get(pk=pk)
        except Projects.DoesNotExist:
            return None, Response({"error": "Projekt nie istnieje."}, status=status.HTTP_404_NOT_FOUND)

        if project.user != user:
            return None, Response({"error": "Brak dostępu do tego projektu."}, status=status.HTTP_403_FORBIDDEN)

        return project, None

    def get(self, request, pk):
        project, error = self.get_project(pk, request.user)
        if error:
            return error
        return Response(project.devices or [], status=status.HTTP_200_OK)

    def post(self, request, pk):
        project, error = self.get_project(pk, request.user)
        if error:
            return error

        devices = project.devices or []
        new_device = {
            "name": request.data.get("name"),
            "shop_url": request.data.get("shop_url"),
            "specs": request.data.get("specs", [])
        }
        devices.append(new_device)
        project.devices = devices
        project.save()
        return Response({"status": "ok", "devices": project.devices}, status=status.HTTP_200_OK)

    def delete(self, request, pk):
        project, error = self.get_project(pk, request.user)
        if error:
            return error

        devices = project.devices or []

        try:
            index = int(request.query_params.get("index"))
        except (TypeError, ValueError):
            return Response({"error": "Nieprawidłowy indeks"}, status=status.HTTP_400_BAD_REQUEST)

        if 0 <= index < len(devices):
            devices.pop(index)
            project.devices = devices
            project.save()
            return Response(project.devices, status=status.HTTP_200_OK)
        else:
            return Response({"error": "Indeks poza zakresem"}, status=status.HTTP_400_BAD_REQUEST)


class ThreatListView(APIView):
    permission_classes = [IsAuthenticated]
    def get(self, request):
        threats = Threat.objects.all()
        serializer = ThreatSerializer(threats, many=True)
        return Response(serializer.data)


def get_legend(request):
    filepath = os.path.join(settings.BASE_DIR, "static/legend.png")
    return FileResponse(open(filepath, "rb"), as_attachment=True, filename="legend.png")

# Wysyłanie zapytań do modelu AI i otrzymywanie odpowiedzi na temat sieci OpenRouter.ai
load_dotenv()
DEEPSEEK_API_KEY = os.getenv("DEEPSEEK_API_KEY")

class AI_assistantView(APIView):
    permission_classes = [IsAuthenticated]

    def get_project(self, pk, user):
        try:
            project = Projects.objects.get(pk=pk)
        except Projects.DoesNotExist:
            return None, Response({"error": "Projekt nie istnieje"}, status=status.HTTP_404_NOT_FOUND)

        if project.user != user:
            return None, Response({"error": "Brak dostępu do tego projektu"}, status=status.HTTP_403_FORBIDDEN)

        return project, None

    def get(self, request, pk):
        project, error = self.get_project(pk, request.user)
        if error:
            return error

        history = project.ai
        if isinstance(history, str):
            try:
                history = json.loads(history)
            except json.JSONDecodeError:
                history = []

        return Response({"ai": history}, status=status.HTTP_200_OK)

    def post(self, request, pk, *args, **kwargs):
        project, error = self.get_project(pk, request.user)
        if error:
            return error

        user_message = request.data.get("message", "")
        topology = request.data.get("topology")  # opcjonalna topologia JSON

        if not user_message:
            return Response({"error": "Brak wiadomości"}, status=status.HTTP_400_BAD_REQUEST)

        if not DEEPSEEK_API_KEY:
            return Response({"error": "Brak klucza API DeepSeek"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        # --- Historia czatu ---
        history = project.ai
        if isinstance(history, str):
            try:
                history = json.loads(history)
            except json.JSONDecodeError:
                history = []
        if not isinstance(history, list):
            history = []

        history.append({"role": "user", "content": user_message})

        headers = {
            "Authorization": f"Bearer {DEEPSEEK_API_KEY}",
            "Content-Type": "application/json"
        }

        messages = [
                       {"role": "system", "content": (
                           "Jesteś ekspertem od projektowania i bezpieczeństwa sieci komputerowych. "
                           "Odpowiadaj tylko na pytania związane z sieciami. "
                           "Jeśli pytanie nie dotyczy sieci, odpowiedz krótko: 'To pytanie nie jest związane z tematyką sieci.'"
                       )}
                   ] + history

        if topology:
            try:
                topology_str = json.dumps(topology, ensure_ascii=False, indent=2)
                messages.append({
                    "role": "user",
                    "content": f"Oto topologia sieci (tylko do analizy, nie zapisuj jej):\n{topology_str}"
                })
            except Exception as e:
                print(f"[WARN] Blad przy konwersji topologii: {e}")

        payload = {
            "model": "mistralai/mistral-7b-instruct:free",
            "messages": messages
        }

        response = requests.post(
            "https://openrouter.ai/api/v1/chat/completions",
            headers=headers,
            json=payload
        )

        if response.status_code != 200:
            return Response(
                {"error": "Błąd w komunikacji z AI", "details": response.text},
                status=response.status_code
            )

        try:
            data = response.json()
            ai_reply = data["choices"][0]["message"]["content"]
        except Exception as e:
            return Response(
                {"error": "Błąd parsowania odpowiedzi", "details": str(e), "raw": response.text},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

        history.append({"role": "assistant", "content": ai_reply})
        project.ai = history
        project.save(update_fields=["ai"])

        return Response({
            "reply": ai_reply,
            "project_id": pk,
            "topology_used": bool(topology)
        }, status=status.HTTP_200_OK)




GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID")

@csrf_exempt
def login_google(request):
    try:
        data = json.loads(request.body)
        token = data.get("credential")

        if not token:
            return JsonResponse({"error": "Brak tokenu Google"}, status=400)

        if not GOOGLE_CLIENT_ID:
            return JsonResponse({"error": "GOOGLE_CLIENT_ID nie ustawiony"}, status=500)

        idinfo = id_token.verify_oauth2_token(token, google_request.Request(), GOOGLE_CLIENT_ID)
        email = idinfo.get("email")
        if not email:
            return JsonResponse({"error": "Nie udało się pobrać emaila z tokenu"}, status=400)

        base_username = email.split("@")[0]
        User = get_user_model()
        user = User.objects.filter(email=email).first()

        if user:
            if user.auth_provider == "login":
                return JsonResponse({
                    "error": "Na ten adres email istnieje konto z hasłem. Zaloguj się ręcznie."
                }, status=400)
        else:
            max_id = User.objects.aggregate(max_id=Max('id'))['max_id'] or 0
            next_id = max_id + 1
            user = User.objects.create(
                email=email,
                username=f"{base_username}_{next_id}",
                auth_provider="google",
                is_active=True,
            )
            user.set_unusable_password()
            user.save()

        # Update last_login
        user.last_login = now()
        user.save(update_fields=["last_login"])

        refresh = RefreshToken.for_user(user)
        return JsonResponse({
            "access": str(refresh.access_token),
            "refresh": str(refresh),
            "email": user.email,
            "last_login": user.last_login
        })

    except ValueError as e:
        # Błąd weryfikacji tokenu Google
        return JsonResponse({"error": f"Niepoprawny token Google: {str(e)}"}, status=400)
    except Exception as e:
        # Inne błędy
        return JsonResponse({"error": str(e)}, status=500)


class ConnectToGoogle(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):

        data = json.loads(request.body)
        token = data.get("credential")

        # Weryfikacja tokenu Google
        try:
            idinfo = id_token.verify_oauth2_token(token, google_request.Request(), GOOGLE_CLIENT_ID)
        except ValueError:
            return Response({"error": "Nieprawidłowy token Google"}, status=400)

        email = idinfo.get("email")
        user = request.user

        if user.email != email:
            return Response({"error": "Email z Google nie zgadza się z Twoim kontem."}, status=400)

        if user.auth_provider == "login":
            user.auth_provider = "both"
            user.save(update_fields=["auth_provider"])
            return Response({"success": "Konto zostało połączone z Google."})

        return Response({"info": "Konto jest już połączone z Google."})


# Po pracy dyplomowej

class AddBuilding(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        buildings = Building.objects.filter(project_id=pk)
        serializer = BuildingSerializer(buildings, many=True)
        return Response(serializer.data)

    def post(self, request, pk):
        try:
            project = Projects.objects.get(project_id=pk)
        except Projects.DoesNotExist:
            return Response(
                {"error": "Projekt nie istnieje"},
                status=404
            )

        serializer = BuildingSerializer(data=request.data)
        if serializer.is_valid():
            serializer.save(project_id=project)
            return Response(serializer.data, status=201)

        return Response(serializer.errors, status=400)

    def delete(self, request, pk):
        building = get_object_or_404(Building, building_id=pk)

        # ręcznie usuń pliki pięter
        floors = FloorPlans.objects.filter(building=building)
        for floor in floors:
            if floor.image:
                floor.image.delete(save=False)

        # teraz usuń budynek (CASCADE usunie rekordy)
        building.delete()
        return Response(status=204)

class AddFloorPlan(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        try:
            building = Building.objects.get(building_id=pk)
        except Building.DoesNotExist:
            return Response({"error": "Budynek nie istnieje"}, status=404)

        # filtrujemy po building_id, bo tak nazywa się pole w modelu
        plans = FloorPlans.objects.filter(building_id=pk)
        serializer = FloorPlanSerializer(plans, many=True)
        return Response(serializer.data)

    def post(self, request, pk):
        building = get_object_or_404(Building, building_id=pk)
        serializer = FloorPlanSerializer(data=request.data)
        if serializer.is_valid():
            serializer.save(building=building)
            return Response(serializer.data, status=201)
        return Response(serializer.errors, status=400)

    def delete(self, request, pk):
        floor = get_object_or_404(FloorPlans, floor_id=pk)
        floor.image.delete(save=False)
        floor.delete()
        return Response(
            {"message": "Piętro usunięte"},
            status=204
        )

# Dodawanie znajomych
class AddFriendView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        username = request.data.get("username")
        User = get_user_model()

        if not username:
            return Response({"error": "Brak loginu"}, status=400)

        try:
            to_user = User.objects.get(username=username)
        except User.DoesNotExist:
            return Response({"error": "Użytkownik nie istnieje"}, status=404)

        if to_user == request.user:
            return Response({"error": "Nie możesz dodać siebie"}, status=400)

        friendship, created = Friendship.objects.get_or_create(
            from_user=request.user,
            to_user=to_user
        )

        if not created:
            return Response({"error": "Zaproszenie już istnieje"}, status=400)

        return Response({"message": "Zaproszenie wysłane"})

class FriendRequestsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        requests = Friendship.objects.filter(
            to_user=request.user,
            status="pending"
        )
        return Response([
            {
                "id": r.id,
                "username": r.from_user.username
            } for r in requests
        ])
class RespondFriendRequestView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        action = request.data.get("action")

        friendship = Friendship.objects.get(
            id=pk,
            to_user=request.user
        )

        if action == "accept":
            friendship.status = "accepted"
            friendship.save()

            # relacja w drugą stronę
            Friendship.objects.get_or_create(
                from_user=request.user,
                to_user=friendship.from_user,
                status="accepted"
            )

        elif action == "reject":
            friendship.status = "rejected"
            friendship.delete()

        return Response({"message": "OK"})

class FriendsListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        friends = Friendship.objects.filter(
            from_user=request.user,
            status="accepted"
        )
        serializer = FriendSerializer(friends, many=True)
        return Response(serializer.data)

class PingView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if not request.user.is_authenticated:
            return Response(status=401)

        request.user.last_seen = now()
        request.user.save(update_fields=["last_seen"])
        return Response({"status": "ok"})

