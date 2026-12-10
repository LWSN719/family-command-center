from django.contrib import admin
from .models import Household

@admin.register(Household)
class HouseholdAdmin(admin.ModelAdmin):
    list_display = ("name", "invite_code", "timezone", "country_code", "location_label")
    search_fields = ("name", "invite_code")
    readonly_fields = ("invite_code", "created_at", "updated_at")