"""Wspólne narzędzia widoków: dostęp do projektów i eksport CSV."""
import csv

from django.http import HttpResponse

from api.exceptions import Forbidden, NotFound
from api.models import Building, FloorPlans, Projects, ProjectShare

# Poziomy dostępu do projektu (od najniższego):
#   read  – podgląd (właściciel i każdy, komu udostępniono projekt),
#   write – edycja modułów (właściciel i rola "editor"),
#   owner – zarządzanie projektem: tytuł, usuwanie, członkowie, asystent AI.
ROLE_OWNER = "owner"
ACCESS_ROLES = {
    "read": {ROLE_OWNER, ProjectShare.ROLE_EDITOR, ProjectShare.ROLE_VIEWER},
    "write": {ROLE_OWNER, ProjectShare.ROLE_EDITOR},
    "owner": {ROLE_OWNER},
}


def project_role(project, user):
    """Rola użytkownika w projekcie: "owner", "editor", "viewer" albo None (brak dostępu)."""
    if project.user_id == user.id:
        return ROLE_OWNER
    share = ProjectShare.objects.filter(project=project, user=user).only("role").first()
    return share.role if share else None


def check_access(role, access):
    """Zgłasza 403, gdy rola nie wystarcza do danego poziomu dostępu."""
    if role is None:
        raise Forbidden("Brak dostępu do tego projektu.", "project_forbidden")
    if role not in ACCESS_ROLES[access]:
        if access == "write":
            raise Forbidden("Masz dostęp do tego projektu tylko do odczytu.", "project_read_only")
        raise Forbidden("Tę operację może wykonać tylko właściciel projektu.", "project_owner_only")


def get_project(request, pk, access="read"):
    """
    Zwraca projekt, do którego zalogowany użytkownik ma wymagany dostęp
    (`access`: "read", "write" albo "owner"), albo zgłasza błąd 404/403.
    Rola użytkownika jest dostępna jako `project.role`.
    """
    try:
        project = Projects.objects.get(pk=pk)
    except Projects.DoesNotExist:
        raise NotFound("Projekt nie istnieje.", "project_not_found")

    project.role = project_role(project, request.user)
    check_access(project.role, access)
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
