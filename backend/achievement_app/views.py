from rest_framework import mixins, viewsets

from household_app.permissions import IsHouseholdMember
from xp_app.services import computed_totals

from .models import Achievement, MemberAchievement
from .serializers import AchievementSerializer


class AchievementViewSet(
    mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet
):
    """/api/achievements/ -- the badge catalog.

    Read-only: the MVP's catalog is defined in code and seeded by migration,
    so there are no write routes.
    """

    queryset = Achievement.objects.all()
    serializer_class = AchievementSerializer
    permission_classes = [IsHouseholdMember]

    def _target_member(self):
        """?member= picks whose earned state to show; defaults to the caller.

        Only members of the caller's household are addressable.
        """
        member_param = self.request.query_params.get("member")
        if not member_param:
            return self.request.user

        from user_app.models import User

        if member_param == "me":
            return self.request.user
        if not member_param.isdigit():
            return None
        return User.objects.filter(
            pk=int(member_param), household_id=self.request.user.household_id
        ).first()

    def get_serializer_context(self):
        context = super().get_serializer_context()
        member = self._target_member()
        context["progress_member"] = member
        if member is None:
            context["earned_map"] = {}
            return context

        context["earned_map"] = dict(
            MemberAchievement.objects.filter(member=member).values_list(
                "achievement_id", "earned_at"
            )
        )
        lifetime, _ = computed_totals(member)
        context["lifetime"] = lifetime
        return context
