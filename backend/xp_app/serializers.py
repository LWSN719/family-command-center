from rest_framework import serializers

from .models import XPEvent


class XPEventSerializer(serializers.ModelSerializer):
    member_name = serializers.SerializerMethodField()

    class Meta:
        model = XPEvent
        fields = [
            "id",
            "member",
            "member_name",
            "delta",
            "reason",
            "source",
            "mission",
            "created_by",
            "created_at",
        ]

        read_only_fields = [
            "id",
            "source",
            "mission",
            "created_by",
            "created_at",
        ]

    def get_member_name(self, obj):
        full_name = obj.member.get_full_name()

        if full_name:
            return full_name

        return obj.member.username

    def validate_member(self, value):
        request = self.context.get("request")

        if request is not None:
            if value.household_id != request.user.household_id:
                raise serializers.ValidationError(
                    "That member is not part of your household."
                )

        return value

    def validate_delta(self, value):
        if value == 0:
            raise serializers.ValidationError(
                "Delta must not be zero."
            )

        if abs(value) > 1000:
            raise serializers.ValidationError(
                "A single adjustment is capped at 1000 XP."
            )

        return value

    def validate_reason(self, value):
        reason = value.strip()

        if not reason:
            raise serializers.ValidationError(
                "A reason is required so manual grants stay auditable."
            )

        return reason