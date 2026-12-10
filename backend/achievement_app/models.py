from django.conf import settings
from django.db import models


class Achievement(models.Model):
    """A badge definition, seeded from achievement_app.catalog."""

    TIER_CHOICES = [
        ("bronze", "Bronze"),
        ("silver", "Silver"),
        ("gold", "Gold"),
    ]

    slug = models.SlugField(max_length=60, unique=True)
    name = models.CharField(max_length=120)
    description = models.TextField(blank=True)
    icon = models.CharField(max_length=40, blank=True)
    tier = models.CharField(max_length=10, choices=TIER_CHOICES, default="bronze")
    criteria = models.JSONField(default=dict)

    class Meta:
        ordering = ["tier", "id"]

    def __str__(self):
        return self.name


class MemberAchievement(models.Model):
    """One member having earned one badge. Written once, never updated."""

    member = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="achievements",
    )
    achievement = models.ForeignKey(
        Achievement, on_delete=models.CASCADE, related_name="earned_by"
    )
    earned_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-earned_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["member", "achievement"], name="unique_member_achievement"
            )
        ]

    def __str__(self):
        return f"{self.member_id}: {self.achievement_id}"
