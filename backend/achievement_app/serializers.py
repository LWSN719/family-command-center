from rest_framework import serializers

from .models import Achievement


class AchievementSerializer(serializers.ModelSerializer):
    """A badge, with the caller-or-target member's earned state folded in.

    The view supplies `earned_map` (achievement_id -> earned_at) and
    `progress_member` in the context, so a list costs one pass rather than a
    query per badge per field.
    """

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
        return self.context.get("earned_map") or {}

    def get_earned(self, obj):
        return obj.id in self._earned_map()

    def get_earned_at(self, obj):
        return self._earned_map().get(obj.id)

    def get_progress(self, obj):
        member = self.context.get("progress_member")
        if member is None:
            return None
        from .engine import progress_for

        return progress_for(member, obj, lifetime=self.context.get("lifetime"))


class EarnedAchievementSerializer(serializers.Serializer):
    """The compact shape returned inline on mission approval."""

    id = serializers.IntegerField()
    slug = serializers.CharField()
    name = serializers.CharField()
