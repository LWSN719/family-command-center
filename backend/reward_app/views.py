from django.db import transaction
from django.utils import timezone
from rest_framework import mixins, viewsets
from rest_framework import status as s
from rest_framework.decorators import action
from rest_framework.response import Response

from household_app.mixins import HouseholdScopedViewSet
from household_app.permissions import IsHouseholdMember, is_parent

from .models import Redemption, Reward
from .serializers import DecisionSerializer, RedemptionSerializer, RewardSerializer
from .services import RedemptionError, refund
from .services import redeem as redeem_reward


def _error(detail, code, http_status):
    return Response({"detail": detail, "code": code}, status=http_status)


def _parent_only(request):
    if not is_parent(request.user):
        return _error(
            "Only a parent can do that.", "parent_role_required", s.HTTP_403_FORBIDDEN
        )
    return None


class RewardViewSet(HouseholdScopedViewSet):
    """/api/rewards/ -- parent-managed catalog, readable by every member."""

    queryset = Reward.objects.all()
    serializer_class = RewardSerializer
    permission_classes = [IsHouseholdMember]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params

        if params.get("available") == "true":
            queryset = queryset.filter(is_active=True).exclude(stock=0)

        if params.get("affordable") == "true":
            from xp_app.services import computed_totals

            _, balance = computed_totals(self.request.user)
            queryset = queryset.filter(xp_cost__lte=balance)

        return queryset

    def create(self, request, *args, **kwargs):
        return _parent_only(request) or super().create(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        return _parent_only(request) or super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        return _parent_only(request) or super().partial_update(request, *args, **kwargs)

    def perform_create(self, serializer):
        serializer.save(
            household=self.request.user.household, created_by=self.request.user
        )

    def destroy(self, request, *args, **kwargs):
        """Soft-delete a reward that has history, so the ledger stays intact."""
        denied = _parent_only(request)
        if denied:
            return denied

        reward = self.get_object()
        if reward.redemptions.exists():
            reward.is_active = False
            reward.save(update_fields=["is_active", "updated_at"])
            return Response(self.get_serializer(reward).data, status=s.HTTP_200_OK)

        reward.delete()
        return Response(status=s.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=["post"])
    def redeem(self, request, pk=None):
        """Spend the caller's own XP on this reward."""
        # get_object() first so another household's reward 404s before any
        # redemption logic runs.
        reward = self.get_object()
        try:
            redemption = redeem_reward(
                reward_id=reward.pk,
                member=request.user,
                household_id=request.user.household_id,
            )
        except RedemptionError as exc:
            return _error(exc.detail, exc.code, exc.http_status)

        from xp_app.services import member_xp_summary

        summary = member_xp_summary(request.user)
        return Response(
            {
                "redemption": RedemptionSerializer(redemption).data,
                "xp_spent": redemption.xp_spent,
                "member_xp_balance": summary["xp_balance"],
                "member_xp_total": summary["xp_lifetime"],
                "level": summary["level"],
            },
            status=s.HTTP_201_CREATED,
        )


class RedemptionViewSet(
    mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet
):
    """/api/redemptions/

    No create route: redemptions are born only through
    POST /api/rewards/{id}/redeem/, so the XP debit and the record are
    always written together.
    """

    serializer_class = RedemptionSerializer
    permission_classes = [IsHouseholdMember]

    def get_queryset(self):
        household_id = getattr(self.request.user, "household_id", None)
        if household_id is None:
            return Redemption.objects.none()

        queryset = Redemption.objects.filter(
            household_id=household_id
        ).select_related("member", "reward", "decided_by", "fulfilled_by")

        # IsSelfOrParent, per the API doc: a child sees only their own
        # redemptions, a parent sees everyone's.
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

        status_param = params.get("status")
        if status_param:
            queryset = queryset.filter(
                status__in=[v for v in status_param.split(",") if v]
            )

        return queryset

    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        denied = _parent_only(request)
        if denied:
            return denied

        with transaction.atomic():
            redemption = (
                Redemption.objects.select_for_update()
                .filter(pk=self.get_object().pk)
                .first()
            )
            if redemption.status != Redemption.PENDING:
                return _error(
                    f"That redemption is already {redemption.status}.",
                    f"already_{redemption.status}",
                    s.HTTP_409_CONFLICT,
                )
            redemption.status = Redemption.APPROVED
            redemption.decided_at = timezone.now()
            redemption.decided_by = request.user
            redemption.save(
                update_fields=["status", "decided_at", "decided_by"]
            )
        return Response(self.get_serializer(redemption).data)

    @action(detail=True, methods=["post"])
    def deny(self, request, pk=None):
        """Deny and refund the XP in full."""
        denied = _parent_only(request)
        if denied:
            return denied

        serializer = DecisionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            redemption = refund(
                self.get_object(),
                actor=request.user,
                note=serializer.validated_data.get("note", ""),
            )
        except RedemptionError as exc:
            return _error(exc.detail, exc.code, exc.http_status)

        from xp_app.services import member_xp_summary

        summary = member_xp_summary(redemption.member)
        return Response(
            {
                "redemption": self.get_serializer(redemption).data,
                "xp_refunded": redemption.xp_spent,
                "member_xp_balance": summary["xp_balance"],
                "member_xp_total": summary["xp_lifetime"],
                "level": summary["level"],
            }
        )

    @action(detail=True, methods=["post"])
    def fulfill(self, request, pk=None):
        denied = _parent_only(request)
        if denied:
            return denied

        with transaction.atomic():
            redemption = (
                Redemption.objects.select_for_update()
                .filter(pk=self.get_object().pk)
                .first()
            )
            if redemption.status == Redemption.FULFILLED:
                return _error(
                    "That redemption is already fulfilled.",
                    "already_fulfilled",
                    s.HTTP_409_CONFLICT,
                )
            if redemption.status != Redemption.APPROVED:
                return _error(
                    "Only an approved redemption can be fulfilled.",
                    "not_approved",
                    s.HTTP_409_CONFLICT,
                )
            redemption.status = Redemption.FULFILLED
            redemption.fulfilled_at = timezone.now()
            redemption.fulfilled_by = request.user
            redemption.save(
                update_fields=["status", "fulfilled_at", "fulfilled_by"]
            )
        return Response(self.get_serializer(redemption).data)
