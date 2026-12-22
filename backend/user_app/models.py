import secrets

from django.contrib.auth.models import AbstractUser
from django.db import models
from django.utils import timezone
from django.utils.text import slugify


def generate_profile_username(first_name="", last_name="", household_id=None):
    full_name = f"{first_name} {last_name}".strip()
    base = slugify(full_name)

    if not base:
        base = "member"

    base = base[:100].strip("-")

    if not base:
        base = "member"

    if household_id is not None:
        base = f"{base}-{household_id}"

    candidate = base
    suffix = 1

    while User.objects.filter(username__iexact=candidate).exists():
        suffix += 1

        if suffix > 50:
            random_suffix = secrets.token_hex(4)
            candidate = f"{base}-{random_suffix}"
        else:
            candidate = f"{base}-{suffix}"

    return candidate[:150]


class User(AbstractUser):
    ROLE_CHOICES = [
        ("parent", "Parent"),
        ("child", "Child"),
    ]

    role = models.CharField(
        max_length=10,
        choices=ROLE_CHOICES,
        default="parent"
    )

    xp_total = models.PositiveIntegerField(default=0)
    xp_balance = models.IntegerField(default=0)
    avatar_color = models.CharField(max_length=20, default="blue")

    pin_hash = models.CharField(
        max_length=128,
        blank=True,
        default=""
    )

    pin_updated_at = models.DateTimeField(
        null=True,
        blank=True
    )

    household = models.ForeignKey(
        "household_app.Household",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="members"
    )

    @property
    def has_pin(self):
        return bool(self.pin_hash)

    def set_pin(self, raw_pin, save=True):
        from .pins import hash_pin

        self.pin_hash = hash_pin(raw_pin)
        self.pin_updated_at = timezone.now()

        if save:
            self.save(
                update_fields=["pin_hash", "pin_updated_at"]
            )

    def check_pin(self, raw_pin):
        from .pins import pin_matches

        return pin_matches(raw_pin, self.pin_hash)

    @property
    def can_use_household_login(self):
        if self.role != "parent":
            return False

        return self.has_usable_password()


def generate_session_key():
    return secrets.token_hex(20)


class HouseholdSession(models.Model):
    MAX_IDLE_SECONDS = 60 * 60 * 24 * 30

    key = models.CharField(
        max_length=64,
        unique=True,
        db_index=True,
        default=generate_session_key
    )

    household = models.ForeignKey(
        "household_app.Household",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="sessions"
    )

    opened_by = models.ForeignKey(
        "user_app.User",
        on_delete=models.CASCADE,
        related_name="household_sessions"
    )

    created_at = models.DateTimeField(auto_now_add=True)
    last_used_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-last_used_at"]

    def __str__(self):
        if self.household is None:
            return "session for no household"

        return f"session for {self.household}"

    @property
    def is_expired(self):
        time_since_last_use = timezone.now() - self.last_used_at
        age = time_since_last_use.total_seconds()

        return age > self.MAX_IDLE_SECONDS

    def profiles(self):
        if self.household_id is None:
            return User.objects.filter(pk=self.opened_by_id)

        return User.objects.filter(
            household_id=self.household_id
        ).order_by("-role", "id")