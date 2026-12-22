from django.conf import settings
from django.db import models


class XPEvent(models.Model):
    MISSION = "mission"
    ADJUSTMENT = "adjustment"
    REDEMPTION = "redemption"
    REFUND = "refund"

    SOURCE_CHOICES = [
        (MISSION, "Mission approved"),
        (ADJUSTMENT, "Parent adjustment"),
        (REDEMPTION, "Reward redeemed"),
        (REFUND, "Redemption refunded"),
    ]

    household = models.ForeignKey(
        "household_app.Household",
        on_delete=models.CASCADE,
        related_name="xp_events"
    )

    member = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="xp_events"
    )

    delta = models.IntegerField(
        help_text="Positive to award, negative to spend or penalize."
    )

    reason = models.CharField(max_length=200)

    source = models.CharField(
        max_length=20,
        choices=SOURCE_CHOICES,
        default=ADJUSTMENT
    )

    mission = models.ForeignKey(
        "mission_app.Mission",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="xp_events"
    )

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="xp_events_created"
    )

    created_at = models.DateTimeField(
        auto_now_add=True,
        db_index=True
    )

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(fields=["household", "member", "-created_at"])
        ]

    def __str__(self):
        if self.delta >= 0:
            sign = "+"
        else:
            sign = ""

        return f"{self.member_id}: {sign}{self.delta} ({self.reason})"