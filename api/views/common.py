"""Wspólne narzędzia widoków: dostęp do projektów i eksport CSV."""
import csv

from django.http import HttpResponse

from api.exceptions import Forbidden, NotFound
from api.models import Building, FloorPlans, Projects


def get_project(request, pk):
    """Zwraca projekt zalogowanego użytkownika albo zgłasza błąd 404/403."""
    try:
        project = Projects.objects.get(pk=pk)
    except Projects.DoesNotExist:
        raise NotFound("Projekt nie istnieje.", "project_not_found")

    if project.user_id != request.user.id:
        raise Forbidden("Brak dostępu do tego projektu.", "project_forbidden")

    return project


def get_building(project, building_id):
    """Zwraca budynek należący do projektu albo zgłasza błąd 404."""
    try:
        return Building.objects.get(building_id=building_id, project_id=project)
    except Building.DoesNotExist:
        raise NotFound("Budynek nie istnieje.", "building_not_found")


def get_floor(project, floor_id, building=None):
    """Zwraca piętro należące do projektu (i opcjonalnie budynku) albo zgłasza błąd 404."""
    filters = {"floor_id": floor_id, "building__project_id": project}
    if building is not None:
        filters["building"] = building
    try:
        return FloorPlans.objects.get(**filters)
    except FloorPlans.DoesNotExist:
        raise NotFound("Plan piętra nie istnieje.", "floor_not_found")


def csv_response(filename, header, rows):
    """Odpowiedź CSV z BOM, żeby Excel poprawnie odczytał polskie znaki."""
    response = HttpResponse(content_type="text/csv; charset=utf-8")
    response["Content-Disposition"] = f'attachment; filename="{filename}"'
    response.write("\ufeff")

    writer = csv.writer(response)
    writer.writerow(header)
    writer.writerows(rows)
    return response
