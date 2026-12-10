from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

MAX_XP_VALUE = 500


class Mission(models.Model):
    """A chore with XP attached.

    "Mission" is the single term across the API, the database and the UI --
    there is no Task or Chore model.

    Status moves only through the complete/approve/reject actions, never
    through a direct field write, so XP can't be awarded by PATCHing a row.
    """

    ASSIGNED = "assigned"
    PENDING_APPROVAL = "pending_approval"
    APPROVED = "approved"
    REJECTED = "rejected"
    EXPIRED = "expired"

    STATUS_CHOICES = [
        (ASSIGNED, "Assigned"),
        (PENDING_APPROVAL, "Pending approval"),
        (APPROVED, "Approved"),
        (REJECTED, "Rejected"),
        (EXPIRED, "Expired"),
    ]

    household = models.ForeignKey(
        "household_app.Household",
        on_delete=models.CASCADE,
        related_name="missions",
    )
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    assignee = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="missions",
    )
    xp_value = models.PositiveIntegerField(
        default=0,
        validators=[MinValueValidator(0), MaxValueValidator(MAX_XP_VALUE)],
    )
    status = models.CharField(
        max_length=20, choices=STATUS_CHOICES, default=ASSIGNED, db_index=True
    )
    # Free-form category, e.g. "recycling" or "kitchen". Achievement criteria
    # can narrow a mission count to a single tag.
    tag = models.CharField(max_length=40, blank=True, db_index=True)
    due_at = models.DateTimeField(null=True, blank=True)

    completed_at = models.DateTimeField(null=True, blank=True)
    completed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="missions_completed",
    )
    approved_at = models.DateTimeField(null=True, blank=True)
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="missions_approved",
    )
    rejection_note = models.TextField(null=True, blank=True)

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="missions_created",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["household", "status"])]

    def __str__(self):
        return self.title

    @property
    def is_open(self):
        return self.status in {self.ASSIGNED, self.REJECTED}
