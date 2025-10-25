import json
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
from api.models import UserModel, Projects
from api.serializers import UserSerializer, User_InfoSerializer, ProjectSerializer
from django.core.cache import cache
from .generator import generate_verify_code
from rest_framework import status
from .mail import ConfirmCodeMail, activate_account
from .models import Projects
from django.shortcuts import get_object_or_404
import csv
from django.http import HttpResponse
from .Adresacja_IP import generuj_podsieci,  wypisz_tabele, serialize_ipv4_table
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
from django.contrib.auth import login
from django.db.models import Max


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
            activation_link = f"http://localhost:8000/activate/{uid}/{token}/"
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
            custom_errors["password"] = "Hasło nie spełnia wymagań."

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
                code = generate_verify_code() # Tymczasowo wyłączony  !!!!
                cache.set(f"2fa_code_user_{code}", user.email, timeout=300)
                ConfirmCodeMail(user.email,code)               # Tymczasowo wyłączony  !!!!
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

        if not user.check_password(old_password):
            return Response({"Szczegóły": "Stare hasło jest niepoprawne"})

        user.set_password(new_password)
        user.save()
        return Response({"Szczegóły": "Hasło zostało zmienione."})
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
    def put(self, request,pk):
        try:
            title = request.data.get("title")
            description = request.data.get("description")

            if len(description) > 200 or len(title) > 30:
                return Response({"error": "Za duża ilość znaków"})

            project = Projects.objects.get(pk=pk, user=request.user)
            project.title = title
            project.description = description
            project.save()
            return Response({"details": "Projekt zmodyfikowany"})
        except Projects.DoesNotExist:
            return Response({"error":"Projekt nie istnieje"})

class ProjectDetails(APIView):
    permission_classes = [IsAuthenticated]
    # Szczegóły projektu
    def get(self,request,pk):
        try:
            project = Projects.objects.get(pk=pk,user=request.user)

            # Zaktualizuj pole `last_visited`
            project.last_visited = now()
            project.save(update_fields=["last_visited"])
            serializer = ProjectSerializer(project)
            return Response(serializer.data)
        except Projects.DoesNotExist:
            return Response({"error":"Projekt nie istnieje"})
    # Usunięcie projektu
    def delete(self,request,pk):
        try:
            project = Projects.objects.get(pk=pk, user=request.user)
            project.delete()
            return Response({"details": "Projekt usunięty"})
        except Projects.DoesNotExist:
            return Response({"error":"Projekt nie istnieje"})

# Kosztorys
class CostEstimateView (APIView):
    permission_classes = [IsAuthenticated]

    # Zapisanie kosztorysu do bazy danych
    def patch(self,request,pk):
        cost_estimate = request.data.get("cost_estimate")
        project = get_object_or_404(Projects,pk=pk, user=request.user)
        project.cost_estimate = cost_estimate
        project.save()
        return Response({"message": "Kosztorys zapisany."}, status=status.HTTP_200_OK)

    # Pobranie kosztorysu z bazy danych
    def get(self,request,pk):
        project = get_object_or_404(Projects,pk=pk, user=request.user)
        data = project.cost_estimate
        return Response({"cost_estimate": data})

# Eksport kosztorysu do CSV
class ExportCostEstimateCSV(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        project = get_object_or_404(Projects, pk=pk, user=request.user)
        cost_estimate = project.cost_estimate or []

        if not cost_estimate:
            return HttpResponse("Brak danych kosztorysu", content_type="text/plain")

        # Przygotowanie odpowiedzi CSV
        response = HttpResponse(content_type='text/csv')
        response['Content-Disposition'] = f'attachment; filename="kosztorys_projekt_{pk}.csv"'
        response.write('\ufeff')

        writer = csv.writer(response)
        writer.writerow(['Nazwa', 'Liczba', 'Koszt', 'Total'])
        for row in cost_estimate:
            writer.writerow([row.get('item', ''), row.get('quantity', ''), row.get('price', ''), row.get('total', '')])

        return response

class VlanView (APIView):
    permission_classes = [IsAuthenticated]

    # Zapis vlanów do bazy
    def patch(self,request,pk):
        vlan = request.data.get("vlan")
        project = get_object_or_404(Projects,pk=pk, user=request.user)
        project.vlan = vlan
        project.save()
        return Response({"message": "VLAN zapisany."}, status=status.HTTP_200_OK)

    # Odczyt vlanów z bazy
    def get(self,request,pk):
        project = get_object_or_404(Projects,pk=pk, user=request.user)
        data = project.vlan
        return Response({"vlan": data})

# Eksport VLAN do CSV
class ExportVlanCSV(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        project = get_object_or_404(Projects, pk=pk, user=request.user)
        vlan = project.vlan or []

        if not vlan:
            return HttpResponse("Brak danych kosztorysu", content_type="text/plain")

        # Przygotowanie odpowiedzi CSV
        response = HttpResponse(content_type='text/csv')
        response['Content-Disposition'] = f'attachment; filename="vlan_projekt_{pk}.csv"'
        response.write('\ufeff')

        writer = csv.writer(response)
        writer.writerow(['Id', 'Grupa Robocza', 'Ilość hostów'])
        for row in vlan:
            writer.writerow([row.get('id', ''), row.get('work_group', ''), row.get('hosts', '')])

        return response

# Adresacja IPv4
class IPv4View(APIView):
    permission_classes = [IsAuthenticated]

    # Zapis adresacji do bazy
    def post(self,request,pk):
        project = get_object_or_404(Projects, pk=pk, user=request.user)
        adres_sieci = request.data.get("adres")
        wektor = request.data.get("wektor")
        try:
            tabela = generuj_podsieci(adres_sieci, wektor)
            wypisz_tabele(tabela)
            tabela_serialized = serialize_ipv4_table(tabela)
            project.ipv4 = tabela_serialized
            project.save()
            return Response(tabela_serialized)
        except ValueError as e:
            print("Błąd:", e)
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    # Pobranie adresacji z bazy danych
    def get(self,request,pk):
        project = get_object_or_404(Projects,pk=pk, user=request.user)
        data = project.ipv4
        return Response({"ipv4": data})

# Eksport tabeli adresacji do CSV
class ExportIPv4CSV(APIView):
    permission_classes = [IsAuthenticated]
    def get(self,request,pk):
        project = get_object_or_404(Projects, pk=pk, user=request.user)
        print(project.ipv4)
        ipv4 = project.ipv4 or []

        if not ipv4:
            return HttpResponse("Brak danych adresacji", content_type="text/plain")

        # Przygotowanie odpowiedzi CSV
        response = HttpResponse(content_type='text/csv')
        response['Content-Disposition'] = f'attachment; filename="ipv4_projekt_{pk}.csv"'
        response.write('\ufeff')

        writer = csv.writer(response)
        writer.writerow(['Numer', 'Hosty', 'Adres sieci', 'Pierwszy host', 'Ostatni host', 'Broadcast', 'Maska', 'Prefiks', 'VLAN'])
        for row in ipv4:
            writer.writerow([
            row.get('Numer', ''), row.get('Hosty', ''), row.get('Adres sieci', ''),
            row.get('Pierwszy host', ''), row.get('Ostatni host', ''), row.get('Broadcast', ''),
            row.get('Maska', ''), row.get('Prefiks', ''), row.get('VLAN', '')])

        return response

# Schemat logiczny sieci
class Diagram(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        project = get_object_or_404(Projects,pk=pk, user=request.user)
        diagram_data = project.topology

        return Response(diagram_data)

    def post(self, request, pk):
        diagram_data = request.data
        project = get_object_or_404(Projects,pk=pk, user=request.user)

        try:
            project.topology = diagram_data
            print(diagram_data)
            project.save()
            return Response(diagram_data)
        except ValueError as e:
            print("Błąd:", e)
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

# Dodawanie modeli urządzeń
class DeviceModels(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        project = get_object_or_404(Projects, pk=pk, user=request.user)
        return Response(project.devices or [])

    def post(self, request, pk):
        project = get_object_or_404(Projects, pk=pk, user=request.user)
        devices = project.devices or []

        new_device = {
            "name": request.data.get("name"),
            "shop_url": request.data.get("shop_url"),
            "specs": request.data.get("specs", [])
        }

        devices.append(new_device)
        project.devices = devices
        project.save()

        return Response({"status": "ok", "devices": project.devices})

    def delete(self, request, pk):
        project = get_object_or_404(Projects, pk=pk, user=request.user)
        devices = project.devices
        if not isinstance(devices, list):
            devices = []

        try:
            index = int(request.query_params.get("index"))
        except (TypeError, ValueError):
            return Response({"error": "Invalid index"}, status=400)

        if 0 <= index < len(devices):
            devices.pop(index)
            project.devices = devices
            project.save()
            return Response(project.devices)
        else:
            return Response({"error": "Index out of range"}, status=400)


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

    def get(self, request, pk):
        """Pobranie historii czatu"""
        try:
            project = Projects.objects.get(pk=pk, user=request.user)
        except Projects.DoesNotExist:
            return Response({"error": "Projekt nie istnieje"}, status=404)

        history = project.ai
        if isinstance(history, str):
            try:
                history = json.loads(history)
            except json.JSONDecodeError:
                history = []

        return Response({"ai": history})

    def post(self, request, *args, **kwargs):
        pk = kwargs.get("pk")
        user_message = request.data.get("message", "")
        topology = request.data.get("topology", None)  # ← opcjonalna topologia JSON

        if not user_message:
            return JsonResponse({"error": "Brak wiadomości"}, status=400)

        if not DEEPSEEK_API_KEY:
            return JsonResponse({"error": "Brak klucza API DeepSeek"}, status=500)

        try:
            project = Projects.objects.get(pk=pk, user=request.user)
        except Projects.DoesNotExist:
            return JsonResponse({"error": "Projekt nie istnieje"}, status=404)

        # --- 🔑 Ujednolicenie historii czatu ---
        history = project.ai
        if isinstance(history, str):
            try:
                history = json.loads(history)
            except json.JSONDecodeError:
                history = []
        if not isinstance(history, list):
            history = []

        # dodaj nową wiadomość użytkownika (bez topologii)
        history.append({"role": "user", "content": user_message})

        headers = {
            "Authorization": f"Bearer {DEEPSEEK_API_KEY}",
            "Content-Type": "application/json"
        }

        # --- Zbudowanie pełnego kontekstu dla AI ---
        messages = [
            {"role": "system", "content": (
                "Jesteś ekspertem od projektowania i bezpieczeństwa sieci komputerowych. "
                "Odpowiadaj tylko na pytania związane z sieciami (np. routing, adresacja, protokoły, bezpieczeństwo, topologie). "
                "Jeśli pytanie nie dotyczy sieci, odpowiedz krótko: 'To pytanie nie jest związane z tematyką sieci.' "
                "Twoje odpowiedzi mają być zwięzłe, jasne i poprawne technicznie, maksymalnie kilka akapitów."
            )}
        ] + history

        # --- Jeśli użytkownik przesłał topologię, dodaj ją tylko do tego zapytania ---
        if topology:
            try:
                # zamieniamy na czytelny JSON-tekst
                topology_str = json.dumps(topology, ensure_ascii=False, indent=2)
                messages.append({
                    "role": "user",
                    "content": f"Oto aktualna topologia sieci (w formacie JSON, tylko do analizy — nie zapamiętuj jej):\n{topology_str}"
                })
                print(f"[INFO] Topologia została dołączona do zapytania dla projektu {pk}")
            except Exception as e:
                print(f"[WARN] Błąd przy konwersji topologii: {e}")

        payload = {
            "model": "mistralai/mistral-7b-instruct",
            "messages": messages
        }

        # --- Wysłanie zapytania do API AI ---
        response = requests.post(
            "https://openrouter.ai/api/v1/chat/completions",
            headers=headers,
            json=payload
        )

        if response.status_code != 200:
            return JsonResponse(
                {"error": "Błąd w komunikacji z AI", "details": response.text},
                status=response.status_code
            )

        try:
            data = response.json()
            ai_reply = data["choices"][0]["message"]["content"]
        except Exception as e:
            return JsonResponse(
                {"error": "Błąd parsowania odpowiedzi", "details": str(e), "raw": response.text},
                status=500
            )

        # --- Zapis tylko wiadomości tekstowych ---
        history.append({"role": "assistant", "content": ai_reply})
        project.ai = history
        project.save(update_fields=["ai"])

        return JsonResponse({
            "reply": ai_reply,
            "project_id": pk,
            "topology_used": bool(topology)  # info pomocnicze dla frontendu
        })


GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID")

@csrf_exempt
def login_google(request):
    data = json.loads(request.body)
    token = data.get("credential")

    # Weryfikacja ID token od Google
    idinfo = id_token.verify_oauth2_token(token, google_request.Request(), GOOGLE_CLIENT_ID)
    email = idinfo["email"]
    base_username = email.split("@")[0]

    User = get_user_model()

    # Szukamy użytkownika po emailu
    user = User.objects.filter(email=email).first()

    if user:
        # Konto już istnieje
        if user.auth_provider == "login":
            return JsonResponse({
                "error": "Na ten adres email istnieje konto z hasłem. "
                         "Zaloguj się ręcznie za pomocą formularza"
            }, status=400)
        # Jeśli provider to Google (lub oba, jeśli tak rozwiniesz w przyszłości) → OK, logujemy
    else:
        # Znajdź max id (żeby zrobić unikalną nazwę użytkownika)
        max_id_result = User.objects.aggregate(max_id=Max('id'))
        max_id = max_id_result['max_id'] or 0
        next_id = max_id + 1

        # Tworzymy konto z Google
        user = User.objects.create(
            email=email,
            username=f"{base_username}_{next_id}",
            auth_provider="google",
            is_active=True,
        )
        user.set_unusable_password()  # brak hasła dla kont Google
        user.save()

    # Update last_login
    user.last_login = now()
    user.save(update_fields=["last_login"])

    # Wygenerowanie JWT
    refresh = RefreshToken.for_user(user)
    return JsonResponse({
        "access": str(refresh.access_token),
        "refresh": str(refresh),
        "email": user.email,
        "last_login": user.last_login
    })


class ConnectToGoogle(APIView):
    permission_classes = [IsAuthenticated]
    def post(self, request):

        data = json.loads(request.body)
        token = data.get("credential")

        # Weryfikacja tokenu Google
        idinfo = id_token.verify_oauth2_token(token, google_request.Request(), GOOGLE_CLIENT_ID)
        email = idinfo["email"]

        user = request.user

        # Sprawdzamy, czy email się zgadza
        if user.email != email:
            return Response(
                {"error": "Email z Google nie zgadza się z Twoim kontem."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Zmieniamy provider → both
        if user.auth_provider == "login":
            user.auth_provider = "both"
            user.save(update_fields=["auth_provider"])
            return Response({"success": "Konto zostało połączone z Google."})

        return Response({"info": "To konto jest już połączone z Google."})
