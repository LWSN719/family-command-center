from django.contrib import admin

from .models import Mission


@admin.register(Mission)
class MissionAdmin(admin.ModelAdmin):
    list_display = ("title", "household", "assignee", "xp_value", "status", "due_at")
    list_filter = ("status", "household")
    search_fields = ("title", "description")
    readonly_fields = (
        "completed_at",
        "completed_by",
        "approved_at",
        "approved_by",
        "created_by",
        "created_at",
        "updated_at",
    )
