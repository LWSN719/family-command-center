from django.contrib import admin

from .models import ShoppingList, ListItem


@admin.register(ShoppingList)
class ShoppingListAdmin(admin.ModelAdmin):
    list_display = ("name", "household", "created_by")
    list_filter = ("household",)
    search_fields = ("name",)


@admin.register(ListItem)
class ListItemAdmin(admin.ModelAdmin):
    list_display = ("name", "shopping_list", "quantity", "is_done", "done_by")
    list_filter = ("is_done", "household")
    search_fields = ("name",)
