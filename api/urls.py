from django.urls import path
from .views import Registration

urlpatterns = [
    path('api/users/', Registration.as_view(), name='create-user'),
]
