from django.contrib import admin

from .models import XPEvent


@admin.register(XPEvent)
class XPEventAdmin(admin.ModelAdmin):
    list_display = ("member", "delta", "reason", "source", "created_at")
    list_filter = ("source", "household")
    search_fields = ("reason",)
    readonly_fields = ("created_at",)

    def has_change_permission(self, request, obj=None):
        # The ledger is append-only, in the admin too.
        return False
