from rest_framework import serializers

from .models import Achievement


class AchievementSerializer(serializers.ModelSerializer):
    earned = serializers.SerializerMethodField()
    earned_at = serializers.SerializerMethodField()
    progress = serializers.SerializerMethodField()

    class Meta:
        model = Achievement
        fields = [
            "id",
            "slug",
            "name",
            "description",
            "icon",
            "tier",
            "criteria",
            "earned",
            "earned_at",
            "progress",
        ]

        read_only_fields = fields

    def _earned_map(self):
        earned_map = self.context.get("earned_map")

        if not earned_map:
            return {}

        return earned_map

    def get_earned(self, obj):
        earned_map = self._earned_map()

        return obj.id in earned_map

    def get_earned_at(self, obj):
        earned_map = self._earned_map()

        return earned_map.get(obj.id)

    def get_progress(self, obj):
        from .engine import progress_for

        member = self.context.get("progress_member")

        if member is None:
            return None

        lifetime = self.context.get("lifetime")

        return progress_for(
            member,
            obj,
            lifetime=lifetime
        )


class EarnedAchievementSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    slug = serializers.CharField()
    name = serializers.CharField()