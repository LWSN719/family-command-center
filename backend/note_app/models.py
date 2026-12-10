from django.conf import settings
from django.db import models


class Note(models.Model):
    """A household note or announcement for the shared board."""

    household = models.ForeignKey(
        "household_app.Household", on_delete=models.CASCADE, related_name="notes"
    )
    title = models.CharField(max_length=200)
    body = models.TextField(blank=True)

    is_pinned = models.BooleanField(default=False)
    # Announcements float to the top and can be given an expiry.
    expires_at = models.DateTimeField(null=True, blank=True)
    color = models.CharField(max_length=20, blank=True)

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="notes_created",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-is_pinned", "-created_at", "-id"]
        indexes = [models.Index(fields=["household", "-created_at"])]

    def __str__(self):
        return self.title
