from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import status as s
from rest_framework.decorators import action
from rest_framework.response import Response

from achievement_app.engine import evaluate_member
from household_app.mixins import HouseholdScopedViewSet
from household_app.permissions import IsHouseholdMember, is_parent
from xp_app.models import XPEvent
from xp_app.services import member_xp_summary, record_xp

from .models import Mission
from .serializers import MissionSerializer, RejectSerializer


def _error(detail, code, http_status):
    return Response({"detail": detail, "code": code}, status=http_status)


class MissionViewSet(HouseholdScopedViewSet):
    """/api/missions/

    Household scoping and write binding come from HouseholdScopedViewSet, so
    a mission in another household is invisible (404, not 403).
    """

    queryset = Mission.objects.select_related("assignee", "approved_by", "created_by")
    serializer_class = MissionSerializer
    permission_classes = [IsHouseholdMember]

    def get_queryset(self):
        queryset = super().get_queryset()

        # A child sees only missions assigned to them, plus unassigned ones
        # (the claimable pool, which is nobody's private data). A parent sees
        # the whole household.
        if not is_parent(self.request.user):
            queryset = queryset.filter(
                Q(assignee=self.request.user) | Q(assignee__isnull=True)
            )

        params = self.request.query_params

        status_param = params.get("status")
        if status_param:
            queryset = queryset.filter(
                status__in=[v for v in status_param.split(",") if v]
            )

        assignee = params.get("assignee")
        if assignee:
            if assignee == "me":
                queryset = queryset.filter(assignee=self.request.user)
            elif assignee.isdigit():
                queryset = queryset.filter(assignee_id=int(assignee))
            else:
                queryset = queryset.none()

        due_before = params.get("due_before")
        if due_before:
            queryset = queryset.filter(due_at__lt=due_before)

        return queryset

    # --- writes are parent-only ---------------------------------------

    def _require_parent(self):
        if not is_parent(self.request.user):
            return _error(
                "Only a parent can do that.",
                "parent_role_required",
                s.HTTP_403_FORBIDDEN,
            )
        return None

    def create(self, request, *args, **kwargs):
        return self._require_parent() or super().create(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        return self._require_parent() or super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        return self._require_parent() or super().partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        return self._require_parent() or super().destroy(request, *args, **kwargs)

    def perform_create(self, serializer):
        serializer.save(
            household=self.request.user.household,
            created_by=self.request.user,
        )

    # --- lifecycle actions --------------------------------------------

    @action(detail=True, methods=["post"])
    def complete(self, request, pk=None):
        """The assignee marks the mission done."""
        mission = self.get_object()

        if mission.assignee_id != request.user.id and not is_parent(request.user):
            return _error(
                "Only the assignee can complete this mission.",
                "not_assignee",
                s.HTTP_403_FORBIDDEN,
            )

        if mission.status == Mission.PENDING_APPROVAL:
            return _error(
                "This mission is already waiting for approval.",
                "already_completed",
                s.HTTP_409_CONFLICT,
            )
        if mission.status == Mission.APPROVED:
            return _error(
                "This mission has already been approved.",
                "already_approved",
                s.HTTP_409_CONFLICT,
            )
        if mission.status == Mission.EXPIRED:
            return _error(
                "This mission has expired.", "mission_expired", s.HTTP_409_CONFLICT
            )

        mission.status = Mission.PENDING_APPROVAL
        mission.completed_at = timezone.now()
        mission.completed_by = request.user
        mission.save(
            update_fields=["status", "completed_at", "completed_by", "updated_at"]
        )
        return Response(self.get_serializer(mission).data)

    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        """A parent approves the work and the XP is awarded."""
        denied = self._require_parent()
        if denied:
            return denied

        with transaction.atomic():
            # Lock the row so two taps on a slow connection can't both pass
            # the status check and award XP twice.
            mission = (
                Mission.objects.select_for_update()
                .filter(pk=self.get_object().pk)
                .first()
            )

            if mission.status == Mission.APPROVED:
                return _error(
                    "This mission has already been approved.",
                    "already_approved",
                    s.HTTP_409_CONFLICT,
                )
            if mission.status != Mission.PENDING_APPROVAL:
                return _error(
                    "This mission has not been completed yet.",
                    "not_pending_approval",
                    s.HTTP_409_CONFLICT,
                )

            # The integrity rule the whole XP economy rests on: you cannot
            # approve your own work, even if you are a parent.
            completer_id = mission.completed_by_id or mission.assignee_id
            if completer_id == request.user.id:
                return _error(
                    "You cannot approve your own mission.",
                    "self_approval_forbidden",
                    s.HTTP_403_FORBIDDEN,
                )

            member = mission.assignee
            if member is None:
                return _error(
                    "This mission has no assignee to award XP to.",
                    "no_assignee",
                    s.HTTP_409_CONFLICT,
                )

            mission.status = Mission.APPROVED
            mission.approved_at = timezone.now()
            mission.approved_by = request.user
            mission.rejection_note = None
            mission.save(
                update_fields=[
                    "status",
                    "approved_at",
                    "approved_by",
                    "rejection_note",
                    "updated_at",
                ]
            )

            if mission.xp_value:
                record_xp(
                    member=member,
                    delta=mission.xp_value,
                    reason=f"Mission approved: {mission.title}",
                    source=XPEvent.MISSION,
                    mission=mission,
                    created_by=request.user,
                )

            # Badges are evaluated here, inside the same transaction, so a
            # newly unlocked one can be returned inline and the UI can fire a
            # celebration without polling.
            unlocked = evaluate_member(member)
            summary = member_xp_summary(member)

        return Response(
            {
                "mission": self.get_serializer(mission).data,
                "xp_awarded": mission.xp_value,
                "member_xp_total": summary["xp_lifetime"],
                "member_xp_balance": summary["xp_balance"],
                "level": summary["level"],
                "achievements_unlocked": [
                    {"id": a.id, "slug": a.slug, "name": a.name} for a in unlocked
                ],
            }
        )

    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        """A parent sends the mission back with a note."""
        denied = self._require_parent()
        if denied:
            return denied

        mission = self.get_object()
        if mission.status != Mission.PENDING_APPROVAL:
            return _error(
                "This mission is not waiting for approval.",
                "not_pending_approval",
                s.HTTP_409_CONFLICT,
            )

        serializer = RejectSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        mission.status = Mission.ASSIGNED
        mission.rejection_note = serializer.validated_data["note"]
        mission.completed_at = None
        mission.completed_by = None
        mission.save(
            update_fields=[
                "status",
                "rejection_note",
                "completed_at",
                "completed_by",
                "updated_at",
            ]
        )
        return Response(self.get_serializer(mission).data)
