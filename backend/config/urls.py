"""URL configuration for the Family Command Center API."""

from django.contrib import admin
from django.urls import include, path

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/auth/", include("user_app.urls")),
    path("api/", include("household_app.urls")),
    path("api/", include("mission_app.urls")),
    path("api/", include("xp_app.urls")),
    path("api/", include("reward_app.urls")),
    path("api/", include("achievement_app.urls")),
    path("api/", include("calendar_app.urls")),
    path("api/", include("list_app.urls")),
    path("api/", include("meal_app.urls")),
    path("api/", include("note_app.urls")),
    path("api/", include("integration_app.urls")),
]
