from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

from api.views.auth import ActivateAccountView

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include("api.urls")),
    # strona HTML otwierana z linku w e-mailu aktywacyjnym
    path("activate/<int:uid>/<str:token>/", ActivateAccountView.as_view(), name="activate"),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
