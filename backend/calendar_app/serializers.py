from rest_framework import serializers

from .models import Event


class EventSerializer(serializers.ModelSerializer):
    attendee_names = serializers.SerializerMethodField()

    class Meta:
        model = Event
        fields = [
            "id",
            "title",
            "description",
            "location",
            "starts_at",
            "ends_at",
            "all_day",
            "attendees",
            "attendee_names",
            "color",
            "created_by",
        ]
        read_only_fields = ["id", "created_by"]

    def get_attendee_names(self, obj):
        return [a.get_full_name() or a.username for a in obj.attendees.all()]

    def validate_attendees(self, value):
        request = self.context.get("request")
        if request is None:
            return value
        household_id = request.user.household_id
        for member in value:
            if member.household_id != household_id:
                raise serializers.ValidationError(
                    "Attendees must be members of your household."
                )
        return value

    def validate(self, attrs):
        starts = attrs.get("starts_at", getattr(self.instance, "starts_at", None))
        ends = attrs.get("ends_at", getattr(self.instance, "ends_at", None))
        if starts and ends and ends < starts:
            raise serializers.ValidationError(
                {"ends_at": "An event cannot end before it starts."}
            )
        return attrs
