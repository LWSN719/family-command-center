from rest_framework import mixins, viewsets

from household_app.permissions import IsHouseholdMember, is_parent
from xp_app.services import computed_totals

from .models import Achievement, MemberAchievement
from .serializers import AchievementSerializer


class AchievementViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet
):
    queryset = Achievement.objects.all()

    serializer_class = AchievementSerializer
    permission_classes = [IsHouseholdMember]

    def _target_member(self):
        from user_app.models import User

        user = self.request.user
        member_param = self.request.query_params.get("member")

        if not member_param:
            return user

        if member_param == "me":
            return user

        if not member_param.isdigit():
            return None

        target_id = int(member_param)

        if target_id != user.pk:
            if not is_parent(user):
                return None

        return User.objects.filter(
            pk=target_id,
            household_id=user.household_id
        ).first()

    def get_serializer_context(self):
        context = super().get_serializer_context()
        member = self._target_member()

        context["progress_member"] = member
        context["earned_map"] = {}

        if member is None:
            return context

        earned = MemberAchievement.objects.filter(
            member=member
        ).values_list("achievement_id", "earned_at")

        earned_map = {}

        for achievement_id, earned_at in earned:
            earned_map[achievement_id] = earned_at

        lifetime, _ = computed_totals(member)

        context["earned_map"] = earned_map
        context["lifetime"] = lifetime

        return context