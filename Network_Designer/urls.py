"""
URL configuration for Network_Designer project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/5.2/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.contrib import admin
from django.conf import settings
from django.urls import path, include, re_path
from django.views.generic import TemplateView
from django.conf.urls.static import static

from django.contrib import admin
from django.urls import path, include
from api.views import Registration, ActivateAccount, get_legend
from api.views import User_Info
from api.views import CustomTokenObtainPairView
from api.views import ConfirmCode
from api.views import ProjectView
from api.views import ProjectDetails
from api.views import CostEstimateView, ExportCostEstimateCSV
from api.views import VlanView, ExportVlanCSV
from api.views import IPv4View, ExportIPv4CSV
from api.views import Diagram
from api.views import DeviceModels
from api.views import ThreatListView
from api.views import AI_assistantView
#from api.views import login_google
#from api.views import ConnectToGoogle

urlpatterns = [
    path('api/projects/<int:pk>/ai/', AI_assistantView.as_view(), name="AI"),
    path('admin/', admin.site.urls),
    path('api/users/', Registration.as_view(), name='create-user'),
    path('api/users_info/', User_Info.as_view(), name='user-info'),
    path('api/login/', CustomTokenObtainPairView.as_view(), name='user-login'),
    path('api/code/', ConfirmCode.as_view(), name='user-info'),
    path('activate/<int:uid>/<str:token>/', ActivateAccount.as_view(), name='activate'),
    path('api/projects/', ProjectView.as_view(), name='projects'),
    path('api/projects/<int:pk>/', ProjectDetails.as_view(), name="project-detail"),
    path('api/projects/<int:pk>/costs/', CostEstimateView .as_view(), name="project-detail-cost"),
    path("api/projects/<int:pk>/export_cost_estimate/", ExportCostEstimateCSV.as_view(), name="export-cost-csv"),
    path('api/projects/<int:pk>/vlan/', VlanView.as_view(), name="project-vlan"),
    path('api/projects/<int:pk>/export_vlan/', ExportVlanCSV.as_view(), name="project-vlan"),
    path('api/projects/<int:pk>/ipv4/', IPv4View.as_view(), name="project-ipv4"),
    path('api/projects/<int:pk>/export_ipv4/', ExportIPv4CSV.as_view(), name="project-ipv4"),
    path('api/projects/<int:pk>/modify/', ProjectView.as_view(), name="project-modify"),
    path('api/projects/<int:pk>/topology/', Diagram.as_view(), name="Diagram"),
    path('api/projects/<int:pk>/devices/', DeviceModels.as_view(), name="DeviceModels"),
    path('api/security/', ThreatListView.as_view(), name="Treat"),
    path("api/legend/", get_legend, name="get_legend"),
    #path("api/connect_google/", ConnectToGoogle.as_view(), name="connect_google"),


    #path("auth/", include("dj_rest_auth.urls")),
    #path("auth/registration/", include("dj_rest_auth.registration.urls")),
    #path("auth/google/", login_google),

]

# statyczne pliki w DEBUG
if settings.DEBUG:
    urlpatterns += static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)

# React catch-all
urlpatterns += [
    re_path(r'^.*$', TemplateView.as_view(template_name='index.html')),
]