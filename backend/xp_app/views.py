from rest_framework import mixins, viewsets, status
from rest_framework.response import Response

from household_app.permissions import IsHouseholdMember, is_parent

from .models import XPEvent
from .serializers import XPEventSerializer
from .services import recalculate_member_xp


class XPEventViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.CreateModelMixin,
    viewsets.GenericViewSet
):
    serializer_class = XPEventSerializer
    permission_classes = [IsHouseholdMember]

    def get_queryset(self):
        household_id = getattr(self.request.user, "household_id", None)

        if household_id is None:
            return XPEvent.objects.none()

        queryset = XPEvent.objects.filter(
            household_id=household_id
        )

        queryset = queryset.select_related(
            "member", "created_by", "mission"
        )

        if not is_parent(self.request.user):
            queryset = queryset.filter(member=self.request.user)

        params = self.request.query_params
        member = params.get("member")
        since = params.get("since")

        if member:
            if member == "me":
                queryset = queryset.filter(member=self.request.user)
            elif member.isdigit():
                queryset = queryset.filter(member_id=int(member))
            else:
                queryset = queryset.none()

        if since:
            queryset = queryset.filter(created_at__gte=since)

        return queryset

    def create(self, request, *args, **kwargs):
        if not is_parent(request.user):
            return Response(
                {
                    "detail": "Only a parent can adjust XP.",
                    "code": "parent_role_required"
                },
                status=status.HTTP_403_FORBIDDEN
            )

        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        event = serializer.save(
            household=self.request.user.household,
            source=XPEvent.ADJUSTMENT,
            created_by=self.request.user
        )

        recalculate_member_xp(event.member)