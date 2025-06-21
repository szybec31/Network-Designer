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
from django.urls import path
from api.views import Registration, ActivateAccount
from api.views import User_Info
from api.views import CustomTokenObtainPairView
from api.views import ConfirmCode
from api.views import ProjectView
from api.views import ProjectDetails

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/users/', Registration.as_view(), name='create-user'),
    path('api/users_info/', User_Info.as_view(), name='user-info'),
    path('api/login/', CustomTokenObtainPairView.as_view(), name='user-info'),
    path('api/code/', ConfirmCode.as_view(), name='user-info'),
    path('activate/<int:uid>/<str:token>/', ActivateAccount.as_view(), name='activate'),
    path('api/projects/', ProjectView.as_view(), name='projects'),
    path('api/projects/<int:pk>/', ProjectDetails.as_view(), name="project-detail"),

]
