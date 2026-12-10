from django.contrib import admin

from .models import Meal


@admin.register(Meal)
class MealAdmin(admin.ModelAdmin):
    list_display = ("date", "slot", "name", "household", "cook")
    list_filter = ("slot", "household")
    search_fields = ("name", "notes")
