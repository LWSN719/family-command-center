from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from . import pins
from .leveling import progress_for_xp
from .models import User


class PinField(serializers.CharField):
    """A four-digit profile PIN, validated the same way everywhere."""

    def __init__(self, **kwargs):
        kwargs.setdefault("write_only", True)
        kwargs.setdefault("trim_whitespace", True)
        kwargs.setdefault("style", {"input_type": "password"})
        super().__init__(**kwargs)

    def to_internal_value(self, data):
        value = super().to_internal_value(data)
        try:
            return pins.validate_pin(value)
        except pins.PinError as exc:
            raise serializers.ValidationError(str(exc)) from exc


class UserSerializer(serializers.ModelSerializer):
    """The caller's own profile, as GET/PATCH /api/auth/me/ returns it."""

    household = serializers.SerializerMethodField()
    level = serializers.SerializerMethodField()
    has_pin = serializers.BooleanField(read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "role",
            "household",
            "xp_total",
            "xp_balance",
            "level",
            "avatar_color",
            "has_pin",
        ]
        # role and household move through the household member routes;
        # XP only moves through the ledger (approved missions, redemptions,
        # named parent adjustments).
        read_only_fields = [
            "id",
            "username",
            "role",
            "household",
            "xp_total",
            "xp_balance",
            "has_pin",
        ]

    def get_household(self, obj):
        if obj.household_id is None:
            return None
        return {"id": obj.household_id, "name": obj.household.name}

    def get_level(self, obj):
        return progress_for_xp(obj.xp_total)["level"]


class MemberSerializer(serializers.ModelSerializer):
    """Another member of the caller's household.

    XP and level are withheld from a child looking at anyone but themselves:
    a child sees only their own progress, while a parent sees the household's.
    """

    display_name = serializers.SerializerMethodField()
    level = serializers.SerializerMethodField()
    xp_total = serializers.SerializerMethodField()
    xp_balance = serializers.SerializerMethodField()
    has_pin = serializers.BooleanField(read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "display_name",
            "role",
            "xp_total",
            "xp_balance",
            "level",
            "avatar_color",
            "has_pin",
        ]
        read_only_fields = ["id", "username", "xp_total", "xp_balance", "has_pin"]

    def get_display_name(self, obj):
        return obj.get_full_name() or obj.username

    def _may_see_progress(self, obj):
        request = self.context.get("request")
        if request is None or not request.user.is_authenticated:
            return False
        return obj.pk == request.user.pk or request.user.role == "parent"

    def get_level(self, obj):
        if not self._may_see_progress(obj):
            return None
        return progress_for_xp(obj.xp_total)["level"]

    def get_xp_total(self, obj):
        return obj.xp_total if self._may_see_progress(obj) else None

    def get_xp_balance(self, obj):
        return obj.xp_balance if self._may_see_progress(obj) else None


class RegisterSerializer(serializers.ModelSerializer):
    """Create the household's first account -- a parent with a password.

    This is the only place a username and password are chosen. Everyone
    else in the household becomes a PIN-protected profile under it.
    """

    password = serializers.CharField(
        write_only=True,
        validators=[validate_password],
        style={"input_type": "password"},
    )
    # Optional here so the existing sign-up screen keeps working: a parent
    # who does not pick a PIN now is asked for one the first time they open
    # their profile from the picker.
    pin = PinField(required=False, allow_blank=False)

    class Meta:
        model = User
        fields = [
            "username",
            "email",
            "password",
            "first_name",
            "last_name",
            "pin",
        ]

    def create(self, validated_data):
        pin = validated_data.pop("pin", None)
        # create_user hashes the password. Calling User.objects.create here
        # would store it in the clear.
        user = User.objects.create_user(**validated_data)
        if pin:
            user.set_pin(pin)
        return user


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField()
    password = serializers.CharField(
        write_only=True, style={"input_type": "password"}
    )


class ProfileSerializer(serializers.ModelSerializer):
    """One tile on the profile picker.

    Deliberately thin. This is rendered before anyone has proved who they
    are -- the household password got them this far and no further -- so it
    carries only what is needed to draw the tile and nothing about XP,
    email or missions.
    """

    display_name = serializers.SerializerMethodField()
    has_pin = serializers.BooleanField(read_only=True)
    locked_for_seconds = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "display_name",
            "first_name",
            "last_name",
            "role",
            "avatar_color",
            "has_pin",
            "locked_for_seconds",
        ]

    def get_display_name(self, obj):
        return obj.get_full_name() or obj.username

    def get_locked_for_seconds(self, obj):
        """Seconds until this profile will accept a PIN again; 0 if now.

        Lets the picker grey out a locked tile instead of inviting a try
        that is going to 429.
        """
        session = self.context.get("household_session")
        return pins.lockout_seconds(
            obj.pk, session.pk if session is not None else None
        )


class SelectProfileSerializer(serializers.Serializer):
    """The PIN typed into the unlock modal."""

    pin = PinField()


class SetPinSerializer(serializers.Serializer):
    """Setting a profile's first PIN, from the picker.

    A parent profile must re-enter the household password: the household
    session alone got whoever is at the keyboard to the picker, and that
    must not be enough to claim an adult's profile. A child profile needs
    no password -- only a parent holds the household's, so reaching this
    endpoint already proves the setter is one.
    """

    pin = PinField()
    password = serializers.CharField(
        required=False,
        write_only=True,
        allow_blank=True,
        style={"input_type": "password"},
    )


class ChangePinSerializer(serializers.Serializer):
    """Changing a PIN from inside the app.

    `current_pin` is required when members change their own PIN and ignored
    when a parent resets a child's -- a parent resetting a forgotten PIN is
    the whole point of the route.
    """

    pin = PinField()
    current_pin = PinField(required=False, allow_blank=True)
