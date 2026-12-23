"""
Moduły projektu przechowywane jako JSON w modelu Projects:
mapa myśli, grupy robocze, kosztorys, waluty, VLAN-y, adresacja IPv4, schemat logiczny (topologia), modele urządzeń.

Konwencja: GET zwraca dane modułu, PUT przyjmuje te same dane (w tym samym formacie),
zapisuje je w całości i zwraca zapisane dane,
.../export/ zwraca plik CSV.

Odczyt: każdy, komu udostępniono projekt; zapis: właściciel i rola "editor".
Każdy zapis zwiększa wersję modułu i trafia na żywo do innych osób w projekcie
(api/live/documents.py) – te same moduły można też edytować operacjami przez WebSocket.
"""
import logging
import math
import uuid

import requests
from django.core.cache import cache
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from api.addressing import generate_subnets
from api.exceptions import ApiError
from api.live.documents import replace_module
from api.views.common import csv_response, get_project


def require_list(value):
    if not isinstance(value, list):
        raise ApiError("Dane muszą być listą JSON.", "invalid_format")
    return value


def require_object(value):
    if not isinstance(value, dict):
        raise ApiError("Dane muszą być obiektem JSON.", "invalid_format")
    return value


logger = logging.getLogger(__name__)

# --- Kosztorys ---
#
# Wiersz: {item, quantity, price, currency, total}; total w walucie wiersza (PLN, EUR, USD).

class CostEstimateView(APIView):

    def get(self, request, pk):
        return Response(get_project(request, pk).cost_estimate or [])

    def put(self, request, pk):
        project = get_project(request, pk, "write")
        return Response(replace_module(project, "cost", require_list(request.data), request.user))


class CostEstimateExportView(APIView):

    def get(self, request, pk):
        rows = get_project(request, pk).cost_estimate or []
        return csv_response(
            f"kosztorys_projekt_{pk}.csv",
            ["Nazwa", "Liczba", "Koszt", "Waluta", "Suma"],
            [[r.get("item", ""), r.get("quantity", ""), r.get("price", ""), r.get("currency") or "PLN",
              r.get("total", "")] for r in rows],
        )


# --- Waluty ---
#
# Ustawienia projektu: {display: "PLN"|"EUR"|"USD", rates: {"EUR": 4.25, "USD": 3.9}, date, source}.
# Kursy to cena 1 jednostki waluty w PLN – przeliczają ceny kosztorysu i modeli urządzeń na walutę podsumowania.

CURRENCIES = ("EUR", "USD")
NBP_URL = "https://api.nbp.pl/api/exchangerates/tables/A/?format=json"
NBP_TIMEOUT = 6
NBP_CACHE_KEY = "nbp_rates"
NBP_CACHE_SECONDS = 60 * 60


class CurrencyView(APIView):

    def get(self, request, pk):
        return Response(get_project(request, pk).currency or {})

    def put(self, request, pk):
        project = get_project(request, pk, "write")
        return Response(replace_module(project, "currency", require_object(request.data), request.user))


class ExchangeRatesView(APIView):
    """Średnie kursy NBP (tabela A) dla EUR i USD – pobierane przez backend i zapamiętywane na godzinę."""

    def get(self, request):
        data = cache.get(NBP_CACHE_KEY)
        if data is None:
            try:
                response = requests.get(NBP_URL, timeout=NBP_TIMEOUT)
                response.raise_for_status()
                table = response.json()[0]
                rates = {r["code"]: r["mid"] for r in table["rates"] if r.get("code") in CURRENCIES}
                if set(rates) != set(CURRENCIES):
                    raise ValueError("brak kursów w tabeli NBP")
                data = {"rates": rates, "date": table.get("effectiveDate", ""), "source": "NBP"}
            except (requests.RequestException, KeyError, IndexError, TypeError, ValueError):
                logger.exception("Błąd pobierania kursów NBP")
                raise ApiError("Nie udało się pobrać kursów walut z NBP. Wpisz kursy ręcznie.",
                               "rates_unavailable", status.HTTP_502_BAD_GATEWAY)
            cache.set(NBP_CACHE_KEY, data, NBP_CACHE_SECONDS)
        return Response(data)


# --- Mapa myśli ---
#
# {nodes: [{id, parent, text, x, y, kind, color, note, collapsed}]}; parent = null dla węzła głównego.

class MindMapView(APIView):

    def get(self, request, pk):
        return Response(get_project(request, pk).mindmap or {})

    def put(self, request, pk):
        project = get_project(request, pk, "write")
        return Response(replace_module(project, "mindmap", require_object(request.data), request.user))


# --- Szacowanie ruchu ---
#
# {settings: {concurrency, growth, utilization}, profiles: {zasób: {dest, down, up, basis}},
#  groups: {klucz grupy roboczej: {concurrency}}}. Wyniki liczy frontend z grup roboczych.

class TrafficView(APIView):

    def get(self, request, pk):
        return Response(get_project(request, pk).traffic or {})

    def put(self, request, pk):
        project = get_project(request, pk, "write")
        return Response(replace_module(project, "traffic", require_object(request.data), request.user))


# --- Grupy robocze ---
#
# Wiersz: {name, users, devices_per_user, shared_devices, resources: [...], location,
#          access, sensitivity, priority, notes}. Zasoby to klucze z katalogu (np. "erp")
#          albo własne nazwy wpisane przez użytkownika.

WORKGROUP_RESOURCES = {
    "internet": "Internet", "email": "Poczta e-mail", "file_server": "Serwer plików",
    "erp": "System ERP / księgowy", "crm": "System CRM", "database": "Bazy danych",
    "printers": "Drukarki", "voip": "Telefonia VoIP", "video": "Wideokonferencje",
    "web_apps": "Aplikacje wewnętrzne", "cloud": "Usługi w chmurze", "remote_access": "Dostęp zdalny (VPN)",
    "cameras": "Monitoring wizyjny", "backup": "Kopie zapasowe",
}
WORKGROUP_ACCESS = {"wired": "Przewodowy", "wireless": "Bezprzewodowy", "both": "Przewodowy i Wi-Fi"}
WORKGROUP_SENSITIVITY = {"public": "Publiczne", "internal": "Wewnętrzne", "confidential": "Poufne",
                         "restricted": "Ściśle poufne"}
WORKGROUP_PRIORITY = {"low": "Niski", "medium": "Średni", "high": "Wysoki"}


def _number(value):
    try:
        return max(0.0, float(value))
    except (TypeError, ValueError):
        return 0.0


def workgroup_hosts(row):
    """Szacowana liczba hostów: użytkownicy × urządzenia na osobę + urządzenia współdzielone."""
    per_user = row.get("devices_per_user")
    per_user = 1 if per_user in (None, "") else _number(per_user)
    return math.ceil(_number(row.get("users")) * per_user + _number(row.get("shared_devices")))


class WorkgroupView(APIView):

    def get(self, request, pk):
        return Response(get_project(request, pk).workgroups or [])

    def put(self, request, pk):
        project = get_project(request, pk, "write")
        return Response(replace_module(project, "workgroups", require_list(request.data), request.user))


class WorkgroupExportView(APIView):

    def get(self, request, pk):
        rows = [r for r in get_project(request, pk).workgroups or [] if isinstance(r, dict)]
        return csv_response(
            f"grupy_robocze_projekt_{pk}.csv",
            ["Nazwa grupy", "Użytkownicy", "Urządzenia na użytkownika", "Urządzenia współdzielone",
             "Szacowana liczba hostów", "Zasoby", "Lokalizacja", "Dostęp", "Poufność danych",
             "Priorytet ruchu", "Uwagi"],
            [[
                r.get("name", ""), r.get("users", ""), r.get("devices_per_user", ""), r.get("shared_devices", ""),
                workgroup_hosts(r),
                ", ".join(WORKGROUP_RESOURCES.get(x, x) for x in r.get("resources") or [] if isinstance(x, str)),
                r.get("location", ""),
                WORKGROUP_ACCESS.get(r.get("access"), ""),
                WORKGROUP_SENSITIVITY.get(r.get("sensitivity"), ""),
                WORKGROUP_PRIORITY.get(r.get("priority"), ""),
                r.get("notes", ""),
            ] for r in rows],
        )


# --- VLAN ---

class VlanView(APIView):

    def get(self, request, pk):
        return Response(get_project(request, pk).vlan or [])

    def put(self, request, pk):
        project = get_project(request, pk, "write")
        return Response(replace_module(project, "vlan", require_list(request.data), request.user))


class VlanExportView(APIView):

    def get(self, request, pk):
        rows = get_project(request, pk).vlan or []
        return csv_response(
            f"vlan_projekt_{pk}.csv",
            ["Id", "Grupa robocza", "Liczba hostów"],
            [[r.get("id", ""), r.get("work_group", ""), r.get("hosts", "")] for r in rows],
        )


# --- Adresacja IPv4 ---

IPV4_COLUMNS = [
    ("number", "Numer"),
    ("hosts", "Hosty"),
    ("network", "Adres sieci"),
    ("first_host", "Pierwszy host"),
    ("last_host", "Ostatni host"),
    ("broadcast", "Broadcast"),
    ("mask", "Maska"),
    ("prefix", "Prefiks"),
    ("vlan", "VLAN"),
]


class IPv4View(APIView):
    """GET – zapisana tabela adresacji, POST – wyliczenie i zapis nowej tabeli."""

    def get(self, request, pk):
        return Response(get_project(request, pk).ipv4 or [])

    def post(self, request, pk):
        project = get_project(request, pk, "write")
        network = request.data.get("network")
        subnets = request.data.get("subnets")

        if not network or not isinstance(network, str):
            raise ApiError("Podaj adres sieci, np. 192.168.0.0/24.", "network_missing")
        if not isinstance(subnets, list) or not subnets:
            raise ApiError("Podaj co najmniej jedną podsieć.", "subnets_missing")

        try:
            table = generate_subnets(network, subnets)
        except ValueError as e:
            raise ApiError(str(e), "addressing_error")

        return Response(replace_module(project, "ipv4", table, request.user))


class IPv4ExportView(APIView):

    def get(self, request, pk):
        rows = get_project(request, pk).ipv4 or []
        return csv_response(
            f"adresacja_projekt_{pk}.csv",
            [label for _, label in IPV4_COLUMNS],
            [[r.get(key, "") for key, _ in IPV4_COLUMNS] for r in rows],
        )


# --- Schemat logiczny ---

class TopologyView(APIView):
    """Schemat logiczny: {devices, connections, zones, notes}."""

    def get(self, request, pk):
        return Response(get_project(request, pk).topology or {})

    def put(self, request, pk):
        project = get_project(request, pk, "write")
        return Response(replace_module(project, "topology", require_object(request.data), request.user))


# --- Modele urządzeń ---

class DeviceModelListView(APIView):

    def get(self, request, pk):
        return Response(get_project(request, pk).devices or [])

    def put(self, request, pk):
        project = get_project(request, pk, "write")
        return Response(replace_module(project, "devices", require_list(request.data), request.user))

    def post(self, request, pk):
        project = get_project(request, pk, "write")
        name = (request.data.get("name") or "").strip()
        if not name:
            raise ApiError("Podaj nazwę modelu urządzenia.", "device_name_missing")

        devices = list(project.devices or [])
        devices.append({
            "_key": uuid.uuid4().hex,
            "name": name,
            "shop_url": request.data.get("shop_url") or "",
            "specs": request.data.get("specs") or [],
        })
        return Response(replace_module(project, "devices", devices, request.user), status=status.HTTP_201_CREATED)


class DeviceModelDetailView(APIView):

    def delete(self, request, pk, index):
        project = get_project(request, pk, "write")
        devices = list(project.devices or [])
        if not 0 <= index < len(devices):
            raise ApiError("Model urządzenia nie istnieje.", "device_not_found", status.HTTP_404_NOT_FOUND)

        devices.pop(index)
        return Response(replace_module(project, "devices", devices, request.user))
