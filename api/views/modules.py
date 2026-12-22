"""
Moduły projektu przechowywane jako JSON w modelu Projects:
kosztorys, VLAN-y, adresacja IPv4, schemat logiczny (topologia), modele urządzeń.

Konwencja: GET zwraca dane modułu, PUT przyjmuje te same dane (w tym samym formacie),
zapisuje je w całości i zwraca zapisane dane,
.../export/ zwraca plik CSV.

Odczyt: każdy, komu udostępniono projekt; zapis: właściciel i rola "editor".
Każdy zapis zwiększa wersję modułu i trafia na żywo do innych osób w projekcie
(api/live/documents.py) – te same moduły można też edytować operacjami przez WebSocket.
"""
import uuid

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


# --- Kosztorys ---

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
            ["Nazwa", "Liczba", "Koszt", "Suma"],
            [[r.get("item", ""), r.get("quantity", ""), r.get("price", ""), r.get("total", "")] for r in rows],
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
