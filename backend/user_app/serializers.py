from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from . import pins
from .leveling import progress_for_xp
from .models import User


class PinField(serializers.CharField):
    def __init__(self, **kwargs):
        kwargs.setdefault("write_only", True)
        kwargs.setdefault("trim_whitespace", True)
        kwargs.setdefault("style", {"input_type": "password"})

        super().__init__(**kwargs)

    def to_internal_value(self, data):
        value = super().to_internal_value(data)

        try:
            return pins.validate_pin(value)
        except pins.PinError as error:
            raise serializers.ValidationError(str(error)) from error


class UserSerializer(serializers.ModelSerializer):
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

        return {
            "id": obj.household_id,
            "name": obj.household.name
        }

    def get_level(self, obj):
        progress = progress_for_xp(obj.xp_total)

        return progress["level"]


class MemberSerializer(serializers.ModelSerializer):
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

        read_only_fields = [
            "id",
            "username",
            "xp_total",
            "xp_balance",
            "has_pin"
        ]

    def get_display_name(self, obj):
        full_name = obj.get_full_name()

        if full_name:
            return full_name

        return obj.username

    def _may_see_progress(self, obj):
        request = self.context.get("request")

        if request is None:
            return False

        if not request.user.is_authenticated:
            return False

        return obj.pk == request.user.pk or request.user.role == "parent"

    def get_level(self, obj):
        if not self._may_see_progress(obj):
            return None

        progress = progress_for_xp(obj.xp_total)

        return progress["level"]

    def get_xp_total(self, obj):
        if self._may_see_progress(obj):
            return obj.xp_total

        return None

    def get_xp_balance(self, obj):
        if self._may_see_progress(obj):
            return obj.xp_balance

        return None


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(
        write_only=True,
        validators=[validate_password],
        style={"input_type": "password"}
    )

    pin = PinField(
        required=False,
        allow_blank=False
    )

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

        user = User.objects.create_user(**validated_data)

        if pin:
            user.set_pin(pin)

        return user


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField()

    password = serializers.CharField(
        write_only=True,
        style={"input_type": "password"}
    )


class ProfileSerializer(serializers.ModelSerializer):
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
        full_name = obj.get_full_name()

        if full_name:
            return full_name

        return obj.username

    def get_locked_for_seconds(self, obj):
        session = self.context.get("household_session")
        session_id = None

        if session is not None:
            session_id = session.pk

        return pins.lockout_seconds(
            obj.pk,
            session_id
        )


class SelectProfileSerializer(serializers.Serializer):
    pin = PinField()


class SetPinSerializer(serializers.Serializer):
    pin = PinField()

    password = serializers.CharField(
        required=False,
        write_only=True,
        allow_blank=True,
        style={"input_type": "password"}
    )


class ChangePinSerializer(serializers.Serializer):
    pin = PinField()

    current_pin = PinField(
        required=False,
        allow_blank=True
    )