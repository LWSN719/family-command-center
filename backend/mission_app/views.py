from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import status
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
    return Response(
        {"detail": detail, "code": code},
        status=http_status
    )


class MissionViewSet(HouseholdScopedViewSet):
    queryset = Mission.objects.select_related(
        "assignee", "approved_by", "created_by"
    )
    serializer_class = MissionSerializer
    permission_classes = [IsHouseholdMember]

    def get_queryset(self):
        queryset = super().get_queryset()

        if not is_parent(self.request.user):
            queryset = queryset.filter(
                Q(assignee=self.request.user) |
                Q(assignee__isnull=True)
            )

        params = self.request.query_params
        status_param = params.get("status")
        assignee = params.get("assignee")
        due_before = params.get("due_before")

        if status_param:
            statuses = []

            for value in status_param.split(","):
                if value:
                    statuses.append(value)

            queryset = queryset.filter(status__in=statuses)

        if assignee:
            if assignee == "me":
                queryset = queryset.filter(
                    assignee=self.request.user
                )
            elif assignee.isdigit():
                queryset = queryset.filter(
                    assignee_id=int(assignee)
                )
            else:
                queryset = queryset.none()

        if due_before:
            queryset = queryset.filter(due_at__lt=due_before)

        return queryset

    def _require_parent(self):
        if not is_parent(self.request.user):
            return _error(
                "Only a parent can do that.",
                "parent_role_required",
                status.HTTP_403_FORBIDDEN
            )

        return None

    def create(self, request, *args, **kwargs):
        denied = self._require_parent()

        if denied is not None:
            return denied

        return super().create(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        denied = self._require_parent()

        if denied is not None:
            return denied

        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        denied = self._require_parent()

        if denied is not None:
            return denied

        return super().partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        denied = self._require_parent()

        if denied is not None:
            return denied

        return super().destroy(request, *args, **kwargs)

    def perform_create(self, serializer):
        serializer.save(
            household=self.request.user.household,
            created_by=self.request.user
        )

    @action(detail=True, methods=["post"])
    def complete(self, request, pk=None):
        mission = self.get_object()

        if mission.assignee_id != request.user.id:
            if not is_parent(request.user):
                return _error(
                    "Only the assignee can complete this mission.",
                    "not_assignee",
                    status.HTTP_403_FORBIDDEN
                )

        if mission.status == Mission.PENDING_APPROVAL:
            return _error(
                "This mission is already waiting for approval.",
                "already_completed",
                status.HTTP_409_CONFLICT
            )

        if mission.status == Mission.APPROVED:
            return _error(
                "This mission has already been approved.",
                "already_approved",
                status.HTTP_409_CONFLICT
            )

        if mission.status == Mission.EXPIRED:
            return _error(
                "This mission has expired.",
                "mission_expired",
                status.HTTP_409_CONFLICT
            )

        mission.status = Mission.PENDING_APPROVAL
        mission.completed_at = timezone.now()
        mission.completed_by = request.user

        mission.save(
            update_fields=[
                "status",
                "completed_at",
                "completed_by",
                "updated_at"
            ]
        )

        serializer = self.get_serializer(mission)

        return Response(serializer.data)

    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        denied = self._require_parent()

        if denied is not None:
            return denied

        with transaction.atomic():
            mission = (
                Mission.objects.select_for_update()
                .filter(pk=self.get_object().pk)
                .first()
            )

            if mission.status == Mission.APPROVED:
                return _error(
                    "This mission has already been approved.",
                    "already_approved",
                    status.HTTP_409_CONFLICT
                )

            if mission.status != Mission.PENDING_APPROVAL:
                return _error(
                    "This mission has not been completed yet.",
                    "not_pending_approval",
                    status.HTTP_409_CONFLICT
                )

            completer_id = mission.completed_by_id

            if completer_id is None:
                completer_id = mission.assignee_id

            if completer_id == request.user.id:
                return _error(
                    "You cannot approve your own mission.",
                    "self_approval_forbidden",
                    status.HTTP_403_FORBIDDEN
                )

            member = mission.assignee

            if member is None:
                return _error(
                    "This mission has no assignee to award XP to.",
                    "no_assignee",
                    status.HTTP_409_CONFLICT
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
                    "updated_at"
                ]
            )

            if mission.xp_value:
                record_xp(
                    member=member,
                    delta=mission.xp_value,
                    reason=f"Mission approved: {mission.title}",
                    source=XPEvent.MISSION,
                    mission=mission,
                    created_by=request.user
                )

            unlocked = evaluate_member(member)
            summary = member_xp_summary(member)

        achievements = []

        for achievement in unlocked:
            achievements.append({
                "id": achievement.id,
                "slug": achievement.slug,
                "name": achievement.name
            })

        serializer = self.get_serializer(mission)

        return Response({
            "mission": serializer.data,
            "xp_awarded": mission.xp_value,
            "member_xp_total": summary["xp_lifetime"],
            "member_xp_balance": summary["xp_balance"],
            "level": summary["level"],
            "achievements_unlocked": achievements
        })

    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        denied = self._require_parent()

        if denied is not None:
            return denied

        mission = self.get_object()

        if mission.status != Mission.PENDING_APPROVAL:
            return _error(
                "This mission is not waiting for approval.",
                "not_pending_approval",
                status.HTTP_409_CONFLICT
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
                "updated_at"
            ]
        )

        serializer = self.get_serializer(mission)

        return Response(serializer.data)