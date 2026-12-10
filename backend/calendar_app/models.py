from django.conf import settings
from django.db import models


class Event(models.Model):
    """An entry on the family calendar."""

    household = models.ForeignKey(
        "household_app.Household", on_delete=models.CASCADE, related_name="events"
    )
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    location = models.CharField(max_length=200, blank=True)

    starts_at = models.DateTimeField(db_index=True)
    ends_at = models.DateTimeField(null=True, blank=True)
    all_day = models.BooleanField(default=False)

    # Who the event is for. Empty means the whole household.
    attendees = models.ManyToManyField(
        settings.AUTH_USER_MODEL, blank=True, related_name="events"
    )
    color = models.CharField(max_length=20, blank=True)

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="events_created",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["starts_at", "id"]
        indexes = [models.Index(fields=["household", "starts_at"])]

    def __str__(self):
        return self.title
