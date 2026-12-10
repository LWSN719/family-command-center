from rest_framework import serializers

from .models import Meal


class MealSerializer(serializers.ModelSerializer):
    cook_name = serializers.SerializerMethodField()

    class Meta:
        model = Meal
        fields = [
            "id",
            "date",
            "slot",
            "name",
            "notes",
            "recipe_url",
            "cook",
            "cook_name",
            "created_by",
        ]
        read_only_fields = ["id", "created_by"]

    def get_cook_name(self, obj):
        if obj.cook is None:
            return None
        return obj.cook.get_full_name() or obj.cook.username

    def validate_cook(self, value):
        request = self.context.get("request")
        if value is not None and request is not None:
            if value.household_id != request.user.household_id:
                raise serializers.ValidationError(
                    "The cook must be a member of your household."
                )
        return value

    def validate(self, attrs):
        """One meal per slot per day, reported as a field error not a 500."""
        request = self.context.get("request")
        if request is None:
            return attrs

        date = attrs.get("date", getattr(self.instance, "date", None))
        slot = attrs.get("slot", getattr(self.instance, "slot", None))
        if date is None or slot is None:
            return attrs

        clash = Meal.objects.filter(
            household_id=request.user.household_id, date=date, slot=slot
        )
        if self.instance is not None:
            clash = clash.exclude(pk=self.instance.pk)
        if clash.exists():
            raise serializers.ValidationError(
                {"slot": f"A {slot} is already planned for {date}."}
            )
        return attrs
