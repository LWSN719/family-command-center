from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import HouseholdSession, User


@admin.register(User)
class CustomUserAdmin(UserAdmin):
    fieldsets = UserAdmin.fieldsets + (
        ("Family Command Center", {
            "fields": (
                "role",
                "household",
                "xp_total",
                "xp_balance",
                "avatar_color",
                "pin_updated_at",
            )
        }),
    )
    # pin_hash is deliberately absent: a hash is not something to edit by
    # hand, and showing it invites pasting one in. Clearing a PIN is the
    # one useful admin action, so it gets a button instead.
    readonly_fields = ("pin_updated_at",)
    list_display = ("username", "role", "household", "has_pin", "is_staff")
    list_filter = ("role", "household", "is_staff", "is_superuser")
    actions = ["clear_pin"]

    @admin.display(boolean=True, description="PIN set")
    def has_pin(self, obj):
        return obj.has_pin

    @admin.action(description="Clear the profile PIN (a new one is chosen at sign-in)")
    def clear_pin(self, request, queryset):
        updated = queryset.update(pin_hash="", pin_updated_at=None)
        self.message_user(
            request,
            f"{updated} profile(s) will be asked to choose a new PIN.",
        )


@admin.register(HouseholdSession)
class HouseholdSessionAdmin(admin.ModelAdmin):
    """Open front doors. Deleting a row sends that browser back to login."""

    list_display = ("household", "opened_by", "created_at", "last_used_at")
    list_filter = ("household",)
    readonly_fields = ("key", "created_at", "last_used_at")
    search_fields = ("opened_by__username",)
