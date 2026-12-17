import secrets

from django.contrib.auth.models import AbstractUser
from django.db import models
from django.utils import timezone
from django.utils.text import slugify


def generate_profile_username(first_name="", last_name="", household_id=None):
    """An internal username for a profile that will never type one in.

    Child profiles -- and any profile a parent adds from inside the app --
    sign in with a PIN, not a username. Django still requires a unique
    username on every row, so one is derived from the name: "ava-lawson-3"
    for Ava Lawson in household 3. Readable rather than random, because it
    is what shows up in the Django admin and in logs.

    Collisions are resolved with a counter, then with random hex as a last
    resort, so this always terminates with a free name.
    """
    base = slugify(f"{first_name} {last_name}".strip()) or "member"
    base = base[:100].strip("-") or "member"
    if household_id is not None:
        base = f"{base}-{household_id}"

    candidate = base
    suffix = 1
    while User.objects.filter(username__iexact=candidate).exists():
        suffix += 1
        candidate = f"{base}-{suffix}"
        if suffix > 50:
            candidate = f"{base}-{secrets.token_hex(4)}"
            if not User.objects.filter(username__iexact=candidate).exists():
                break
    return candidate[:150]


class User(AbstractUser):
    ROLE_CHOICES = [
        ('parent', 'Parent'),
        ('child', 'Child'),
    ]

    role = models.CharField(
        max_length=10, 
        choices=ROLE_CHOICES,
        default = 'parent'
    )

    # Both of these are CACHES of the XP ledger (xp_app.XPEvent), kept in
    # the same transaction as the ledger write. The ledger is the source of
    # truth; see xp_app.services.recalculate_member_xp.
    #
    # xp_total is lifetime earned -- it only ever grows, and it is what
    # drives level and achievements, so spending XP never costs a member a
    # level they already earned.
    xp_total = models.PositiveIntegerField(default=0)
    # xp_balance is spendable: lifetime earned minus what has been redeemed.
    xp_balance = models.IntegerField(default=0)
    avatar_color = models.CharField(max_length=20, default='blue')

    # The four-digit PIN that unlocks this profile once the household has
    # been unlocked. Hashed with Django's password hashers -- never stored
    # in the clear. Empty means "no PIN yet": the profile cannot be opened
    # until one is set (see user_app.pins and the set-pin flow), which is
    # how accounts that predate profile switching are carried over.
    pin_hash = models.CharField(max_length=128, blank=True, default="")
    pin_updated_at = models.DateTimeField(null=True, blank=True)

    household = models.ForeignKey(
        "household_app.Household",
        on_delete=models.SET_NULL,
        null = True,
        blank=True,
        related_name="members"
    )

    @property
    def has_pin(self):
        return bool(self.pin_hash)

    def set_pin(self, raw_pin, save=True):
        """Hash and store a new PIN. Raises pins.PinError if malformed."""
        from .pins import hash_pin

        self.pin_hash = hash_pin(raw_pin)
        self.pin_updated_at = timezone.now()
        if save:
            self.save(update_fields=["pin_hash", "pin_updated_at"])

    def check_pin(self, raw_pin):
        from .pins import pin_matches

        return pin_matches(raw_pin, self.pin_hash)

    @property
    def can_use_household_login(self):
        """Whether this account may sign in at /api/auth/login/.

        Children never can, whatever credentials their account carries --
        that is the point of the refactor, and it also shuts the door on
        child accounts created before it. A parent additionally needs a
        usable password; profiles a parent adds from inside the app get an
        unusable one, so they exist only behind a PIN.
        """
        return self.role == "parent" and self.has_usable_password()


def generate_session_key():
    return secrets.token_hex(20)


class HouseholdSession(models.Model):
    """Proof that someone unlocked the household's front door.

    This is deliberately NOT a user credential. It is accepted only by the
    profile-picker endpoints (list profiles, set an initial PIN, select a
    profile) and no view anywhere else in the API looks at it, so holding
    one grants no access to missions, XP or any other household data. The
    only way to reach that data is to exchange this session plus a profile's
    PIN for that profile's own auth token.

    Keeping the two apart is what stops the old design's problem: the
    browser never has to hold a privileged parent token while a child is
    using the app.
    """

    key = models.CharField(
        max_length=64, unique=True, db_index=True, default=generate_session_key
    )
    household = models.ForeignKey(
        "household_app.Household",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="sessions",
    )
    # Which account's password opened the household. Kept for auditing, and
    # so a session can still list one profile when the account has not
    # joined a household yet.
    opened_by = models.ForeignKey(
        "user_app.User",
        on_delete=models.CASCADE,
        related_name="household_sessions",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    last_used_at = models.DateTimeField(auto_now=True)

    # Idle timeout. A tablet left on the picker overnight is fine; one left
    # for a month should ask for the household password again.
    MAX_IDLE_SECONDS = 60 * 60 * 24 * 30

    class Meta:
        ordering = ["-last_used_at"]

    def __str__(self):
        return f"session for {self.household or 'no household'}"

    @property
    def is_expired(self):
        age = (timezone.now() - self.last_used_at).total_seconds()
        return age > self.MAX_IDLE_SECONDS

    def profiles(self):
        """The profiles this session may choose between.

        Normally every member of the household. An account that has not
        created or joined a household yet sees only itself, so the picker
        still works on the way to household setup.
        """
        if self.household_id is None:
            return User.objects.filter(pk=self.opened_by_id)
        # Parents first, then children, each oldest first: the adults who
        # own the household read first on the picker. "parent" sorts after
        # "child" alphabetically, hence the descending sort on role.
        return User.objects.filter(household_id=self.household_id).order_by(
            "-role", "id"
        )
