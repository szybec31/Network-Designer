"""
Członkowie projektu (udostępnianie).

Właściciel udostępnia projekt znajomym z rolą:
    viewer – podgląd wszystkich modułów,
    editor – podgląd i edycja modułów (bez narzędzi zarządzających projektem).
Członek może sam opuścić projekt (DELETE members/me/).
"""
from django.db import transaction
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from api.exceptions import ApiError, Forbidden, NotFound
from api.live.broadcast import project_event, user_event
from api.models import Friendship, ProjectShare, UserModel
from api.serializers import ProjectMemberSerializer, is_online
from api.views.common import ROLE_OWNER, get_project

ROLES = {ProjectShare.ROLE_VIEWER, ProjectShare.ROLE_EDITOR}


def require_role(value):
    if value not in ROLES:
        raise ApiError("Nieprawidłowa rola. Dozwolone: viewer, editor.", "invalid_role")
    return value


def members_changed(project):
    project_event(project.pk, "members.changed", project=project.pk)


def access_changed(project, user_id, role):
    """Informuje członka o nowej roli (role=None – utrata dostępu)."""
    user_event([user_id], "access.changed", project=project.pk, role=role, title=project.title)


def revoke_shares(shares):
    """Usuwa udostępnienia i powiadamia zainteresowanych (np. po usunięciu znajomego)."""
    for share in shares.select_related("project"):
        project = share.project
        user_id = share.user_id
        share.delete()
        access_changed(project, user_id, None)
        members_changed(project)


class ProjectMemberListView(APIView):
    """GET – właściciel i członkowie projektu, POST – udostępnienie znajomemu."""

    def get(self, request, pk):
        project = get_project(request, pk)
        shares = ProjectShare.objects.filter(project=project).select_related("user").order_by("created_at")
        owner = project.user
        return Response({
            "owner": {"user_id": owner.id, "username": owner.username, "role": ROLE_OWNER,
                      "is_online": is_online(owner)},
            "members": ProjectMemberSerializer(shares, many=True).data,
            "role": project.role,
        })

    def post(self, request, pk):
        project = get_project(request, pk, "owner")
        username = (request.data.get("username") or "").strip()
        role = require_role(request.data.get("role") or ProjectShare.ROLE_VIEWER)

        if not username:
            raise ApiError("Podaj login znajomego.", "username_missing")
        user = UserModel.objects.filter(username=username).first()
        if user is None:
            raise NotFound("Użytkownik nie istnieje.", "user_not_found")
        if user.id == request.user.id:
            raise ApiError("Jesteś właścicielem tego projektu.", "member_self")
        if not Friendship.objects.filter(from_user=request.user, to_user=user, status="accepted").exists():
            raise ApiError("Projekt możesz udostępnić tylko znajomym.", "member_not_friend")

        share, created = ProjectShare.objects.get_or_create(
            project=project, user=user, defaults={"shared_by": request.user, "role": role},
        )
        if not created:
            raise ApiError("Ten użytkownik ma już dostęp do projektu.", "member_exists")

        access_changed(project, user.id, role)
        members_changed(project)
        return Response(ProjectMemberSerializer(share).data, status=status.HTTP_201_CREATED)


class ProjectMemberDetailView(APIView):
    """PATCH – zmiana roli (właściciel), DELETE – odebranie dostępu (właściciel) lub opuszczenie projektu."""

    def _share(self, project, user_id):
        share = ProjectShare.objects.filter(project=project, user_id=user_id).select_related("user").first()
        if share is None:
            raise NotFound("Ten użytkownik nie jest członkiem projektu.", "member_not_found")
        return share

    def patch(self, request, pk, user_id):
        project = get_project(request, pk, "owner")
        share = self._share(project, user_id)
        share.role = require_role(request.data.get("role"))
        share.save(update_fields=["role"])
        access_changed(project, user_id, share.role)
        members_changed(project)
        return Response(ProjectMemberSerializer(share).data)

    def delete(self, request, pk, user_id):
        project = get_project(request, pk)
        if project.role != ROLE_OWNER and user_id != request.user.id:
            raise Forbidden("Tę operację może wykonać tylko właściciel projektu.", "project_owner_only")
        with transaction.atomic():
            self._share(project, user_id).delete()
            access_changed(project, user_id, None)
            members_changed(project)
        return Response(status=status.HTTP_204_NO_CONTENT)


class ProjectLeaveView(APIView):
    """DELETE – zalogowany członek opuszcza projekt."""

    def delete(self, request, pk):
        return ProjectMemberDetailView().delete(request, pk, request.user.id)
