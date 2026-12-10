from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

MAX_XP_COST = 100000


class Reward(models.Model):
    """Something a member can spend XP on. Parent-managed."""

    household = models.ForeignKey(
        "household_app.Household",
        on_delete=models.CASCADE,
        related_name="rewards",
    )
    name = models.CharField(max_length=120)
    description = models.TextField(blank=True)
    xp_cost = models.PositiveIntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(MAX_XP_COST)]
    )
    icon = models.CharField(max_length=40, blank=True)
    # null means unlimited; 0 means out of stock.
    stock = models.PositiveIntegerField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    requires_approval = models.BooleanField(default=True)

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="rewards_created",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["xp_cost", "name"]
        indexes = [models.Index(fields=["household", "is_active"])]

    def __str__(self):
        return self.name

    @property
    def in_stock(self):
        return self.stock is None or self.stock > 0

    @property
    def is_available(self):
        return self.is_active and self.in_stock


class Redemption(models.Model):
    """A member spending XP on a reward.

    Created only through POST /api/rewards/{id}/redeem/ so the XP debit and
    this record are written in one transaction. XP is debited at redemption
    time regardless of status, and refunded in full on deny -- that is what
    stops a member spending the same points twice while a request is pending.
    """

    PENDING = "pending"
    APPROVED = "approved"
    DENIED = "denied"
    FULFILLED = "fulfilled"

    STATUS_CHOICES = [
        (PENDING, "Pending"),
        (APPROVED, "Approved"),
        (DENIED, "Denied"),
        (FULFILLED, "Fulfilled"),
    ]

    household = models.ForeignKey(
        "household_app.Household",
        on_delete=models.CASCADE,
        related_name="redemptions",
    )
    member = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="redemptions",
    )
    reward = models.ForeignKey(
        Reward,
        on_delete=models.SET_NULL,
        null=True,
        related_name="redemptions",
    )
    # Snapshot: what it cost at the time, so later price changes don't
    # alter what a refund owes.
    reward_name = models.CharField(max_length=120)
    xp_spent = models.PositiveIntegerField()

    status = models.CharField(
        max_length=20, choices=STATUS_CHOICES, default=PENDING, db_index=True
    )
    note = models.TextField(blank=True)

    requested_at = models.DateTimeField(auto_now_add=True)
    decided_at = models.DateTimeField(null=True, blank=True)
    decided_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="redemptions_decided",
    )
    fulfilled_at = models.DateTimeField(null=True, blank=True)
    fulfilled_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="redemptions_fulfilled",
    )

    class Meta:
        ordering = ["-requested_at", "-id"]
        indexes = [models.Index(fields=["household", "member", "status"])]

    def __str__(self):
        return f"{self.member_id} -> {self.reward_name} ({self.status})"

    @property
    def is_refundable(self):
        return self.status in {self.PENDING, self.APPROVED}
