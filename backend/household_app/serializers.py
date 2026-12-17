from rest_framework import serializers

from user_app.serializers import PinField

from .models import Household


class HouseholdSerializer(serializers.ModelSerializer):
    member_count = serializers.SerializerMethodField()

    class Meta:
        model = Household
        fields = [
            "id",
            "name",
            "invite_code",
            "timezone",
            "country_code",
            "latitude",
            "longitude",
            "location_label",
            "member_count",
        ]
        read_only_fields = ["id", "invite_code", "member_count"]

    def get_member_count(self, obj):
        annotated = getattr(obj, "member_count_annotated", None)
        if annotated is not None:
            return annotated
        return obj.members.count()

    def validate_country_code(self, value):
        if not value:
            return value
        value = value.strip().upper()
        if len(value) != 2 or not value.isalpha():
            raise serializers.ValidationError(
                "Country code must be two letters, e.g. US."
            )
        return value

    def validate_latitude(self, value):
        if value is not None and not -90 <= value <= 90:
            raise serializers.ValidationError("Latitude must be between -90 and 90.")
        return value

    def validate_longitude(self, value):
        if value is not None and not -180 <= value <= 180:
            raise serializers.ValidationError(
                "Longitude must be between -180 and 180."
            )
        return value


class JoinHouseholdSerializer(serializers.Serializer):
    invite_code = serializers.CharField(max_length=16)

    def validate_invite_code(self, value):
        return value.strip().upper()


class CreateProfileSerializer(serializers.Serializer):
    """A parent adding a member of the household, as a PIN-protected profile.

    Nobody added here gets a username or a password to remember. The
    household already has one login; this creates a profile *under* it,
    unlocked with a four-digit PIN, and the backend generates an internal
    username so Django has something unique to key the row on.

    A second parent who should be able to open the household's front door
    is the one exception: pass `username` and `password` and they get real
    credentials as well as a PIN. Children never may -- that is the whole
    point -- and asking for it is a validation error rather than a silently
    ignored field.
    """

    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    role = serializers.ChoiceField(choices=["parent", "child"], default="child")
    pin = PinField()
    avatar_color = serializers.CharField(max_length=20, required=False, allow_blank=True)
    email = serializers.EmailField(required=False, allow_blank=True)

    # Optional, parents only.
    username = serializers.CharField(max_length=150, required=False, allow_blank=True)
    password = serializers.CharField(
        max_length=128,
        required=False,
        allow_blank=True,
        write_only=True,
        style={"input_type": "password"},
    )

    def validate_username(self, value):
        from user_app.models import User

        value = value.strip()
        if value and User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError("That username is already taken.")
        return value

    def validate(self, attrs):
        username = (attrs.get("username") or "").strip()
        password = attrs.get("password") or ""

        if attrs["role"] == "child" and (username or password):
            raise serializers.ValidationError(
                {
                    "detail": "Child profiles sign in with a PIN, not a "
                    "username and password.",
                    "code": "child_credentials_not_allowed",
                }
            )

        if bool(username) != bool(password):
            raise serializers.ValidationError(
                {
                    "detail": "Give a username and a password together, or "
                    "neither.",
                    "code": "incomplete_credentials",
                }
            )

        if password:
            from django.contrib.auth.password_validation import validate_password

            validate_password(password)

        return attrs
