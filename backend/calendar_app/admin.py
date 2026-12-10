from django.contrib import admin

from .models import Event


@admin.register(Event)
class EventAdmin(admin.ModelAdmin):
    list_display = ("title", "household", "starts_at", "ends_at", "all_day")
    list_filter = ("all_day", "household")
    search_fields = ("title", "description", "location")
    filter_horizontal = ("attendees",)
    readonly_fields = ("created_by", "created_at", "updated_at")
