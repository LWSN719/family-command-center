from django.contrib import admin

from .models import Achievement, MemberAchievement


@admin.register(Achievement)
class AchievementAdmin(admin.ModelAdmin):
    list_display = ("name", "slug", "tier", "criteria")
    list_filter = ("tier",)
    search_fields = ("name", "slug")

    def has_add_permission(self, request):
        # The catalog is defined in achievement_app/catalog.py and seeded by
        # migration, so it stays reviewable in version control.
        return False


@admin.register(MemberAchievement)
class MemberAchievementAdmin(admin.ModelAdmin):
    list_display = ("member", "achievement", "earned_at")
    list_filter = ("achievement__tier",)
    readonly_fields = ("member", "achievement", "earned_at")

    def has_change_permission(self, request, obj=None):
        return False
