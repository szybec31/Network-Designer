"""
Infrastruktura fizyczna: budynki, plany pięter, schemat fizyczny piętra.

Po każdej zmianie inne osoby w projekcie dostają zdarzenie przez WebSocket
("buildings.changed" albo "physical.changed") i wczytują dane ponownie.
"""
import logging

from rest_framework import status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from api.exceptions import ApiError
from api.live.broadcast import project_event
from api.models import Building, FloorPlans
from api.serializers import BuildingSerializer, FloorPlanSerializer
from api.views.common import get_building, get_floor, get_project

logger = logging.getLogger(__name__)

PHYSICAL_COLLECTIONS = ("devices", "racks", "sockets", "vertices", "edges")
DEFAULT_SCALE = {
    "pixelDistance": 0,
    "realDistance": 0,
    "ratio": 0,
    "isCalibrated": False,
    "calibrationPoints": [],
}


def user_info(user):
    return {"id": user.id, "username": user.username}


def buildings_changed(project, user):
    project_event(project.pk, "buildings.changed", by=user_info(user))


def delete_floor_images(floors):
    for floor in floors:
        if floor.image:
            floor.image.delete(save=False)


class BuildingListView(APIView):

    def get(self, request, pk):
        project = get_project(request, pk)
        buildings = Building.objects.filter(project_id=project).prefetch_related("floorplans")
        return Response(BuildingSerializer(buildings, many=True).data)

    def post(self, request, pk):
        project = get_project(request, pk, "write")
        serializer = BuildingSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(project_id=project)
        buildings_changed(project, request.user)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class BuildingDetailView(APIView):

    def delete(self, request, pk, building_id):
        project = get_project(request, pk, "write")
        building = get_building(project, building_id)
        delete_floor_images(building.floorplans.all())
        building.delete()  # CASCADE usuwa rekordy pięter
        buildings_changed(project, request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)


class FloorListView(APIView):
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request, pk, building_id):
        building = get_building(get_project(request, pk), building_id)
        return Response(FloorPlanSerializer(building.floorplans.all(), many=True).data)

    def post(self, request, pk, building_id):
        project = get_project(request, pk, "write")
        building = get_building(project, building_id)
        serializer = FloorPlanSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(building=building)
        buildings_changed(project, request.user)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class FloorDetailView(APIView):

    def delete(self, request, pk, building_id, floor_id):
        project = get_project(request, pk, "write")
        floor = get_floor(project, floor_id, building=get_building(project, building_id))
        delete_floor_images([floor])
        floor.delete()
        buildings_changed(project, request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)


EDGE_ENDPOINT_COLLECTIONS = {"device": "devices", "rack": "racks", "socket": "sockets", "vertex": "vertices"}


def _point(obj_type, obj_id, collections):
    """Zwraca współrzędne (x, y) obiektu schematu albo None."""
    items = collections.get(EDGE_ENDPOINT_COLLECTIONS.get(obj_type))
    obj = next((o for o in items or [] if o.get("id") == obj_id), None)
    if obj and "x" in obj and "y" in obj:
        return obj["x"], obj["y"]
    return None


def edge_length_m(edge, collections, ratio):
    """Długość krawędzi (kabla) w metrach; `ratio` = liczba pikseli na metr."""
    start = _point(edge.get("fromType"), edge.get("from"), collections)
    end = _point(edge.get("toType"), edge.get("to"), collections)
    if not start or not end or ratio <= 0:
        return 0
    try:
        distance_px = ((end[0] - start[0]) ** 2 + (end[1] - start[1]) ** 2) ** 0.5
    except TypeError:
        return 0
    return round(distance_px / ratio, 2)


class PhysicalDiagramView(APIView):
    """Schemat fizyczny piętra: urządzenia, szafy, gniazda, trasy kabli i skala planu."""

    def get(self, request, pk, floor_id):
        floor = get_floor(get_project(request, pk), floor_id)
        data = floor.physical or {}
        result = {key: data.get(key, []) for key in PHYSICAL_COLLECTIONS}
        result["scale"] = data.get("scale", DEFAULT_SCALE)
        result["socket_counter"] = data.get("socket_counter", 1)
        # dane piętra (tytuł, obraz planu) – edytor nie musi ich dostawać z poprzedniej strony
        result["floor"] = FloorPlanSerializer(floor).data
        return Response(result)

    def put(self, request, pk, floor_id):
        project = get_project(request, pk, "write")
        floor = get_floor(project, floor_id)
        data = request.data
        if not isinstance(data, dict):
            raise ApiError("Dane muszą być obiektem JSON.", "invalid_format")

        # długości kabli liczymy, gdy plan ma skalibrowaną skalę
        scale = data.get("scale") or {}
        try:
            ratio = float(scale.get("ratio") or 0)
        except (TypeError, ValueError):
            ratio = 0
        if scale.get("isCalibrated") and ratio > 0:
            collections = {key: data.get(key) or [] for key in PHYSICAL_COLLECTIONS}
            for edge in data.get("edges") or []:
                edge["length_m"] = edge_length_m(edge, collections, ratio)

        floor.physical = data
        floor.save(update_fields=["physical"])
        project_event(project.pk, "physical.changed", floor=floor.floor_id, by=user_info(request.user))
        return Response(data)
