from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from api.views import ai, auth, infrastructure, members, misc, modules, projects, social, users

urlpatterns = [
    # --- Uwierzytelnianie ---
    path("auth/register/", auth.RegisterView.as_view(), name="register"),
    path("auth/login/", auth.LoginView.as_view(), name="login"),
    path("auth/verify-code/", auth.VerifyCodeView.as_view(), name="verify-code"),
    path("auth/google/", auth.GoogleLoginView.as_view(), name="login-google"),
    path("auth/token/refresh/", TokenRefreshView.as_view(), name="token-refresh"),

    # --- Profil zalogowanego użytkownika ---
    path("users/me/", users.MeView.as_view(), name="me"),
    path("users/me/password/", users.PasswordChangeView.as_view(), name="me-password"),
    path("users/me/google/", users.ConnectGoogleView.as_view(), name="me-google"),
    path("users/me/ping/", users.PingView.as_view(), name="me-ping"),

    # --- Projekty ---
    path("projects/", projects.ProjectListView.as_view(), name="projects"),
    path("projects/<int:pk>/", projects.ProjectDetailView.as_view(), name="project"),
    path("projects/<int:pk>/steps/toggle/", projects.ProjectStepToggleView.as_view(), name="project-step-toggle"),
    path("projects/<int:pk>/members/", members.ProjectMemberListView.as_view(), name="project-members"),
    path("projects/<int:pk>/members/me/", members.ProjectLeaveView.as_view(), name="project-leave"),
    path("projects/<int:pk>/members/<int:user_id>/", members.ProjectMemberDetailView.as_view(),
         name="project-member"),

    # --- Moduły projektu ---
    path("projects/<int:pk>/cost-estimate/", modules.CostEstimateView.as_view(), name="cost-estimate"),
    path("projects/<int:pk>/cost-estimate/export/", modules.CostEstimateExportView.as_view(),
         name="cost-estimate-export"),
    path("projects/<int:pk>/currency/", modules.CurrencyView.as_view(), name="currency"),
    path("exchange-rates/", modules.ExchangeRatesView.as_view(), name="exchange-rates"),
    path("projects/<int:pk>/mindmap/", modules.MindMapView.as_view(), name="mindmap"),
    path("projects/<int:pk>/traffic/", modules.TrafficView.as_view(), name="traffic"),
    path("projects/<int:pk>/workgroups/", modules.WorkgroupView.as_view(), name="workgroups"),
    path("projects/<int:pk>/workgroups/export/", modules.WorkgroupExportView.as_view(), name="workgroups-export"),
    path("projects/<int:pk>/vlans/", modules.VlanView.as_view(), name="vlans"),
    path("projects/<int:pk>/vlans/export/", modules.VlanExportView.as_view(), name="vlans-export"),
    path("projects/<int:pk>/ipv4/", modules.IPv4View.as_view(), name="ipv4"),
    path("projects/<int:pk>/ipv4/export/", modules.IPv4ExportView.as_view(), name="ipv4-export"),
    path("projects/<int:pk>/topology/", modules.TopologyView.as_view(), name="topology"),
    path("projects/<int:pk>/devices/", modules.DeviceModelListView.as_view(), name="devices"),
    path("projects/<int:pk>/devices/<int:index>/", modules.DeviceModelDetailView.as_view(), name="device"),
    path("projects/<int:pk>/ai/", ai.AiAssistantView.as_view(), name="ai"),

    # --- Infrastruktura fizyczna ---
    path("projects/<int:pk>/buildings/", infrastructure.BuildingListView.as_view(), name="buildings"),
    path("projects/<int:pk>/buildings/<int:building_id>/", infrastructure.BuildingDetailView.as_view(),
         name="building"),
    path("projects/<int:pk>/buildings/<int:building_id>/floors/", infrastructure.FloorListView.as_view(),
         name="floors"),
    path("projects/<int:pk>/buildings/<int:building_id>/floors/<int:floor_id>/",
         infrastructure.FloorDetailView.as_view(), name="floor"),
    path("projects/<int:pk>/floors/<int:floor_id>/physical/", infrastructure.PhysicalDiagramView.as_view(),
         name="floor-physical"),

    # --- Znajomi ---
    path("friends/", social.FriendListView.as_view(), name="friends"),
    path("friends/<int:user_id>/", social.FriendDetailView.as_view(), name="friend"),
    path("friends/requests/", social.FriendRequestListView.as_view(), name="friend-requests"),
    path("friends/requests/<int:pk>/", social.FriendRequestDetailView.as_view(), name="friend-request"),

    # --- Pozostałe ---
    path("opinions/", social.OpinionCreateView.as_view(), name="opinions"),
    path("threats/", misc.ThreatListView.as_view(), name="threats"),
    path("legend/", misc.LegendView.as_view(), name="legend"),
]
