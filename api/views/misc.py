"""Zasoby ogólne: lista zagrożeń, legenda schematu."""
from django.conf import settings
from django.http import FileResponse
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from api.models import Threat
from api.serializers import ThreatSerializer


class ThreatListView(APIView):

    def get(self, request):
        return Response(ThreatSerializer(Threat.objects.all(), many=True).data)


class LegendView(APIView):
    """Plik PNG z legendą schematu (pobierany zwykłym linkiem, bez tokenu)."""
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        path = settings.BASE_DIR / "static" / "legend.png"
        return FileResponse(open(path, "rb"), as_attachment=True, filename="legend.png")
