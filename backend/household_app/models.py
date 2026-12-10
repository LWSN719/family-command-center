import secrets

from django.db import models

INVITE_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
INVITE_CODE_LENGTH = 4


def generate_invite_code():
    """A short, human-readable code like FCC-7K2P.

    The alphabet omits I/O/0/1 so a code read aloud or off a screen isn't
    ambiguous.
    """
    body = "".join(secrets.choice(INVITE_CODE_ALPHABET) for _ in range(INVITE_CODE_LENGTH))
    return f"FCC-{body}"


class Household(models.Model):
    name = models.CharField(max_length=100)
    invite_code = models.CharField(max_length=16, unique=True, db_index=True)

    timezone = models.CharField(max_length=64, default="UTC")
    country_code = models.CharField(max_length=2, default="US")
    latitude = models.FloatField(null=True, blank=True)
    longitude = models.FloatField(null=True, blank=True)
    location_label = models.CharField(max_length=120, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name

    def save(self, *args, **kwargs):
        if not self.invite_code:
            self.invite_code = self._unique_invite_code()
        return super().save(*args, **kwargs)

    @classmethod
    def _unique_invite_code(cls):
        for _ in range(20):
            code = generate_invite_code()
            if not cls.objects.filter(invite_code=code).exists():
                return code
        raise RuntimeError("Could not generate a unique household invite code.")

    def rotate_invite_code(self):
        self.invite_code = self._unique_invite_code()
        self.save(update_fields=["invite_code", "updated_at"])
        return self.invite_code
