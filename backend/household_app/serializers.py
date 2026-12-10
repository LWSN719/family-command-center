from rest_framework import serializers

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


class InviteMemberSerializer(serializers.Serializer):
    """A parent adding a member directly -- the MVP's 'invite'.

    There is no email invite flow yet; a parent creates the account and hands
    over the credentials, which is how a child account gets made anyway.
    """

    username = serializers.CharField(max_length=150)
    password = serializers.CharField(write_only=True, style={"input_type": "password"})
    role = serializers.ChoiceField(choices=["parent", "child"], default="child")
    first_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    last_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    email = serializers.EmailField(required=False, allow_blank=True)
    avatar_color = serializers.CharField(max_length=20, required=False)

    def validate_password(self, value):
        from django.contrib.auth.password_validation import validate_password

        validate_password(value)
        return value

    def validate_username(self, value):
        from user_app.models import User

        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError("That username is already taken.")
        return value
