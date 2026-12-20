from django.contrib import admin

from .models import (Building, EndpointLog, FloorPlans, Friendship, Opinions, Projects, ProjectShare, Threat,
                     UserModel)


@admin.register(UserModel)
class UserAdmin(admin.ModelAdmin):
    list_display = ("id", "username", "email", "auth_provider", "is_active", "last_login", "last_seen")
    search_fields = ("username", "email")
    list_filter = ("auth_provider", "is_active")
    exclude = ("password",)


@admin.register(Projects)
class ProjectsAdmin(admin.ModelAdmin):
    list_display = ("project_id", "title", "user", "date_created", "last_visited")
    search_fields = ("title", "user__username")


@admin.register(EndpointLog)
class EndpointLogAdmin(admin.ModelAdmin):
    list_display = ("timestamp", "method", "path", "status_code", "user")
    list_filter = ("method", "status_code")


@admin.register(Opinions)
class OpinionsAdmin(admin.ModelAdmin):
    list_display = ("opinion_id", "user", "lang", "user_label", "prediction")
    list_filter = ("lang", "user_label", "prediction")


admin.site.register([Threat, Building, FloorPlans, Friendship, ProjectShare])
