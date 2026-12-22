from rest_framework import serializers

from .models import MAX_XP_VALUE, Mission


class MissionSerializer(serializers.ModelSerializer):
    assignee_name = serializers.SerializerMethodField()
    xp_value = serializers.IntegerField(
        min_value=0,
        max_value=MAX_XP_VALUE
    )

    class Meta:
        model = Mission
        fields = [
            "id",
            "title",
            "description",
            "assignee",
            "assignee_name",
            "tag",
            "xp_value",
            "status",
            "due_at",
            "completed_at",
            "completed_by",
            "approved_at",
            "approved_by",
            "rejection_note",
            "created_by",
        ]

        read_only_fields = [
            "id",
            "status",
            "completed_at",
            "completed_by",
            "approved_at",
            "approved_by",
            "rejection_note",
            "created_by",
        ]

    def get_assignee_name(self, obj):
        if obj.assignee is None:
            return None

        full_name = obj.assignee.get_full_name()

        if full_name:
            return full_name

        return obj.assignee.username

    def validate_assignee(self, value):
        if value is None:
            return value

        request = self.context.get("request")

        if request is not None:
            if value.household_id != request.user.household_id:
                raise serializers.ValidationError(
                    "That member is not part of your household."
                )

        return value


class RejectSerializer(serializers.Serializer):
    note = serializers.CharField(max_length=500)