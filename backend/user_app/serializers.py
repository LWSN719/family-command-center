from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from .leveling import progress_for_xp
from .models import User


class UserSerializer(serializers.ModelSerializer):
    """The caller's own profile, as GET/PATCH /api/auth/me/ returns it."""

    household = serializers.SerializerMethodField()
    level = serializers.SerializerMethodField()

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
        ]
        read_only_fields = ["id", "username", "xp_total", "xp_balance"]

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
    password = serializers.CharField(
        write_only=True,
        validators=[validate_password],
        style={"input_type": "password"},
    )

    class Meta:
        model = User
        fields = [
            "username",
            "email",
            "password",
            "first_name",
            "last_name",
        ]

    def create(self, validated_data):
        # create_user hashes the password. Calling User.objects.create here
        # would store it in the clear.
        return User.objects.create_user(**validated_data)


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField()
    password = serializers.CharField(
        write_only=True, style={"input_type": "password"}
    )
