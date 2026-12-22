"""
Projekty: lista (własne i udostępnione), tworzenie, edycja, usuwanie, etapy projektu.

Tytuł, opis i usuwanie projektu – tylko właściciel. Zaznaczanie etapów – każdy z prawem edycji.
Zmiany trafiają na żywo do innych osób w projekcie (zdarzenia WebSocket).
"""
from django.db import transaction
from django.utils.timezone import now
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from api.exceptions import ApiError
from api.live.broadcast import project_event, user_event
from api.models import FloorPlans, Projects, ProjectShare
from api.serializers import ProjectSerializer
from api.views.common import ROLE_OWNER, get_project


class ProjectListView(APIView):

    def get(self, request):
        own = list(Projects.objects.filter(user=request.user).select_related("user").order_by("-date_created"))
        for project in own:
            project.role = ROLE_OWNER

        shares = (ProjectShare.objects.filter(user=request.user)
                  .select_related("project", "project__user").order_by("-created_at"))
        shared = []
        for share in shares:
            share.project.role = share.role
            shared.append(share.project)

        return Response(ProjectSerializer(own + shared, many=True).data)

    def post(self, request):
        serializer = ProjectSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(user=request.user)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


def member_ids(project):
    return list(ProjectShare.objects.filter(project=project).values_list("user_id", flat=True))


class ProjectDetailView(APIView):

    def get(self, request, pk):
        project = get_project(request, pk)
        if project.role == ROLE_OWNER:
            project.last_visited = now()
            project.save(update_fields=["last_visited"])
        return Response(ProjectSerializer(project).data)

    def patch(self, request, pk):
        """Zmiana tytułu i/lub opisu projektu."""
        project = get_project(request, pk, "owner")
        serializer = ProjectSerializer(project, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        project_event(project.pk, "project.updated", project=project.pk,
                      title=project.title, description=project.description)
        user_event(member_ids(project), "projects.changed")
        return Response(serializer.data)

    def delete(self, request, pk):
        project = get_project(request, pk, "owner")
        members = member_ids(project)
        images = [floor.image for floor in FloorPlans.objects.filter(building__project_id=project)]
        project_id = project.pk
        project.delete()
        # pliki usuwamy dopiero po udanym usunięciu rekordów
        transaction.on_commit(lambda: [image.delete(save=False) for image in images])
        project_event(project_id, "project.deleted", project=project_id)
        user_event(members, "projects.changed")
        return Response(status=status.HTTP_204_NO_CONTENT)


class ProjectStepToggleView(APIView):
    """Zaznacza / odznacza etap projektu jako zatwierdzony."""

    def post(self, request, pk):
        project = get_project(request, pk, "write")
        step = request.data.get("step")
        if not step or not isinstance(step, str):
            raise ApiError("Nie podano etapu.", "step_missing")

        with transaction.atomic():
            project = Projects.objects.select_for_update().get(pk=project.pk)
            approved = list(project.approved_steps or [])
            if step in approved:
                approved.remove(step)
            else:
                approved.append(step)
            project.approved_steps = approved
            project.save(update_fields=["approved_steps"])

        project_event(project.pk, "project.updated", project=project.pk, approved_steps=approved)
        return Response({"approved_steps": approved})
