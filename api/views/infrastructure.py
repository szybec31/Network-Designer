"""
Infrastruktura fizyczna: budynki, plany pięter, schemat fizyczny piętra.

Po zmianie budynków lub pięter inne osoby w projekcie dostają zdarzenie "buildings.changed".
Schemat fizyczny piętra jest edytowany na żywo jak pozostałe moduły (api/live/documents.py).
"""
import logging

from rest_framework import status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from api.live.broadcast import project_event
from api.live.documents import floor_module, replace_module
from api.models import Building, FloorPlans
from api.serializers import BuildingSerializer, FloorPlanSerializer
from api.views.common import get_building, get_floor, get_project
from api.views.modules import require_object

logger = logging.getLogger(__name__)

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

    def patch(self, request, pk, building_id):
        project = get_project(request, pk, "write")
        building = get_building(project, building_id)
        serializer = BuildingSerializer(building, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        buildings_changed(project, request.user)
        return Response(serializer.data)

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
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def patch(self, request, pk, building_id, floor_id):
        """Zmiana nazwy, kondygnacji, skali albo podmiana obrazu planu (multipart z polem image)."""
        project = get_project(request, pk, "write")
        floor = get_floor(project, floor_id, building=get_building(project, building_id))
        old_image = floor.image.name if floor.image else None
        serializer = FloorPlanSerializer(floor, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        if "image" in serializer.validated_data and "scale" not in serializer.validated_data:
            # nowy obraz ma inne wymiary – dotychczasowa skala przestaje pasować
            serializer.validated_data["scale"] = None
        floor = serializer.save()
        if old_image and floor.image.name != old_image:
            floor.image.storage.delete(old_image)
        buildings_changed(project, request.user)
        return Response(FloorPlanSerializer(floor).data)

    def delete(self, request, pk, building_id, floor_id):
        project = get_project(request, pk, "write")
        floor = get_floor(project, floor_id, building=get_building(project, building_id))
        delete_floor_images([floor])
        floor.delete()
        buildings_changed(project, request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)


class PhysicalDiagramView(APIView):
    """
    Schemat fizyczny piętra (dokument edytowany na żywo jako moduł "physical:<floor_id>"):
    {version: 2, items: [...], routes: [...], cables: [...], settings: {...}}.
    Długości kabli liczy edytor ze skali piętra (FloorPlans.scale).
    """

    def get(self, request, pk, floor_id):
        floor = get_floor(get_project(request, pk), floor_id)
        return Response(floor.physical or {})

    def put(self, request, pk, floor_id):
        project = get_project(request, pk, "write")
        floor = get_floor(project, floor_id)
        return Response(replace_module(project, floor_module(floor.floor_id), require_object(request.data), request.user))
