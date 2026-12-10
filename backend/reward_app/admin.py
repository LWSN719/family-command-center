from django.contrib import admin

from .models import Redemption, Reward


@admin.register(Reward)
class RewardAdmin(admin.ModelAdmin):
    list_display = ("name", "household", "xp_cost", "stock", "is_active", "requires_approval")
    list_filter = ("is_active", "requires_approval", "household")
    search_fields = ("name", "description")
    readonly_fields = ("created_by", "created_at", "updated_at")


@admin.register(Redemption)
class RedemptionAdmin(admin.ModelAdmin):
    list_display = ("member", "reward_name", "xp_spent", "status", "requested_at")
    list_filter = ("status", "household")
    search_fields = ("reward_name",)
    readonly_fields = (
        "member", "reward", "reward_name", "xp_spent",
        "requested_at", "decided_at", "decided_by",
        "fulfilled_at", "fulfilled_by",
    )

    def has_add_permission(self, request):
        # Redemptions are born only through the redeem endpoint, so the XP
        # debit and the record are always written together.
        return False
