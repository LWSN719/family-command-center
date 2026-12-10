from rest_framework import mixins, viewsets
from rest_framework import status as s
from rest_framework.response import Response

from household_app.permissions import IsHouseholdMember, is_parent

from .models import XPEvent
from .serializers import XPEventSerializer


class XPEventViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.CreateModelMixin,
    viewsets.GenericViewSet,
):
    """/api/xp-events/ -- the XP ledger.

    Deliberately append-only: no update or destroy mixin. A correction is a
    new row with the opposite delta, so history is never rewritten.
    """

    serializer_class = XPEventSerializer
    permission_classes = [IsHouseholdMember]

    def get_queryset(self):
        household_id = getattr(self.request.user, "household_id", None)
        if household_id is None:
            return XPEvent.objects.none()

        queryset = XPEvent.objects.filter(
            household_id=household_id
        ).select_related("member", "created_by", "mission")

        # A child sees only their own ledger; a parent sees the household's.
        if not is_parent(self.request.user):
            queryset = queryset.filter(member=self.request.user)

        params = self.request.query_params
        member = params.get("member")
        if member:
            if member == "me":
                queryset = queryset.filter(member=self.request.user)
            elif member.isdigit():
                queryset = queryset.filter(member_id=int(member))
            else:
                queryset = queryset.none()

        since = params.get("since")
        if since:
            queryset = queryset.filter(created_at__gte=since)

        return queryset

    def create(self, request, *args, **kwargs):
        """Manual adjustment -- parent only, and a reason is required."""
        if not is_parent(request.user):
            return Response(
                {
                    "detail": "Only a parent can adjust XP.",
                    "code": "parent_role_required",
                },
                status=s.HTTP_403_FORBIDDEN,
            )
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        from .services import recalculate_member_xp

        event = serializer.save(
            household=self.request.user.household,
            source=XPEvent.ADJUSTMENT,
            created_by=self.request.user,
        )
        recalculate_member_xp(event.member)
