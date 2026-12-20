"""Projekty użytkownika: lista, tworzenie, edycja, usuwanie, etapy projektu."""
from django.db import transaction
from django.utils.timezone import now
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from api.exceptions import ApiError
from api.models import FloorPlans, Projects
from api.serializers import ProjectSerializer
from api.views.common import get_project


class ProjectListView(APIView):

    def get(self, request):
        projects = Projects.objects.filter(user=request.user).order_by("-date_created")
        return Response(ProjectSerializer(projects, many=True).data)

    def post(self, request):
        serializer = ProjectSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(user=request.user)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class ProjectDetailView(APIView):

    def get(self, request, pk):
        project = get_project(request, pk)
        project.last_visited = now()
        project.save(update_fields=["last_visited"])
        return Response(ProjectSerializer(project).data)

    def patch(self, request, pk):
        """Zmiana tytułu i/lub opisu projektu."""
        project = get_project(request, pk)
        serializer = ProjectSerializer(project, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    def delete(self, request, pk):
        project = get_project(request, pk)
        images = [floor.image for floor in FloorPlans.objects.filter(building__project_id=project)]
        project.delete()
        # pliki usuwamy dopiero po udanym usunięciu rekordów
        transaction.on_commit(lambda: [image.delete(save=False) for image in images])
        return Response(status=status.HTTP_204_NO_CONTENT)


class ProjectStepToggleView(APIView):
    """Zaznacza / odznacza etap projektu jako zatwierdzony."""

    def post(self, request, pk):
        project = get_project(request, pk)
        step = request.data.get("step")
        if not step or not isinstance(step, str):
            raise ApiError("Nie podano etapu.", "step_missing")

        approved = list(project.approved_steps or [])
        if step in approved:
            approved.remove(step)
        else:
            approved.append(step)

        project.approved_steps = approved
        project.save(update_fields=["approved_steps"])
        return Response({"approved_steps": approved})
