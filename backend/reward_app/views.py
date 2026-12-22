from django.db import transaction
from django.utils import timezone
from rest_framework import mixins, viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response

from household_app.mixins import HouseholdScopedViewSet
from household_app.permissions import IsHouseholdMember, is_parent
from xp_app.services import computed_totals, member_xp_summary

from .models import Redemption, Reward
from .serializers import DecisionSerializer, RedemptionSerializer, RewardSerializer
from .services import RedemptionError, refund
from .services import redeem as redeem_reward


def _error(detail, code, http_status):
    return Response(
        {"detail": detail, "code": code},
        status=http_status
    )


def _parent_only(request):
    if not is_parent(request.user):
        return _error(
            "Only a parent can do that.",
            "parent_role_required",
            status.HTTP_403_FORBIDDEN
        )

    return None


class RewardViewSet(HouseholdScopedViewSet):
    queryset = Reward.objects.all()
    serializer_class = RewardSerializer
    permission_classes = [IsHouseholdMember]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params

        if params.get("available") == "true":
            queryset = queryset.filter(
                is_active=True
            ).exclude(stock=0)

        if params.get("affordable") == "true":
            _, balance = computed_totals(self.request.user)

            queryset = queryset.filter(
                xp_cost__lte=balance
            )

        return queryset

    def create(self, request, *args, **kwargs):
        denied = _parent_only(request)

        if denied is not None:
            return denied

        return super().create(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        denied = _parent_only(request)

        if denied is not None:
            return denied

        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        denied = _parent_only(request)

        if denied is not None:
            return denied

        return super().partial_update(request, *args, **kwargs)

    def perform_create(self, serializer):
        serializer.save(
            household=self.request.user.household,
            created_by=self.request.user
        )

    def destroy(self, request, *args, **kwargs):
        denied = _parent_only(request)

        if denied is not None:
            return denied

        reward = self.get_object()

        if reward.redemptions.exists():
            reward.is_active = False

            reward.save(
                update_fields=["is_active", "updated_at"]
            )

            serializer = self.get_serializer(reward)

            return Response(
                serializer.data,
                status=status.HTTP_200_OK
            )

        reward.delete()

        return Response(
            status=status.HTTP_204_NO_CONTENT
        )

    @action(detail=True, methods=["post"])
    def redeem(self, request, pk=None):
        reward = self.get_object()

        try:
            redemption = redeem_reward(
                reward_id=reward.pk,
                member=request.user,
                household_id=request.user.household_id
            )

        except RedemptionError as error:
            return _error(
                error.detail,
                error.code,
                error.http_status
            )

        summary = member_xp_summary(request.user)
        serializer = RedemptionSerializer(redemption)

        return Response(
            {
                "redemption": serializer.data,
                "xp_spent": redemption.xp_spent,
                "member_xp_balance": summary["xp_balance"],
                "member_xp_total": summary["xp_lifetime"],
                "level": summary["level"],
            },
            status=status.HTTP_201_CREATED
        )


class RedemptionViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet
):
    serializer_class = RedemptionSerializer
    permission_classes = [IsHouseholdMember]

    def get_queryset(self):
        household_id = getattr(self.request.user, "household_id", None)

        if household_id is None:
            return Redemption.objects.none()

        queryset = Redemption.objects.filter(
            household_id=household_id
        )

        queryset = queryset.select_related(
            "member",
            "reward",
            "decided_by",
            "fulfilled_by"
        )

        if not is_parent(self.request.user):
            queryset = queryset.filter(
                member=self.request.user
            )

        params = self.request.query_params
        member = params.get("member")
        status_param = params.get("status")

        if member:
            if member == "me":
                queryset = queryset.filter(
                    member=self.request.user
                )
            elif member.isdigit():
                queryset = queryset.filter(
                    member_id=int(member)
                )
            else:
                queryset = queryset.none()

        if status_param:
            statuses = []

            for value in status_param.split(","):
                if value:
                    statuses.append(value)

            queryset = queryset.filter(
                status__in=statuses
            )

        return queryset

    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        denied = _parent_only(request)

        if denied is not None:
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
                    status.HTTP_409_CONFLICT
                )

            redemption.status = Redemption.APPROVED
            redemption.decided_at = timezone.now()
            redemption.decided_by = request.user

            redemption.save(
                update_fields=[
                    "status",
                    "decided_at",
                    "decided_by"
                ]
            )

        serializer = self.get_serializer(redemption)

        return Response(serializer.data)

    @action(detail=True, methods=["post"])
    def deny(self, request, pk=None):
        denied = _parent_only(request)

        if denied is not None:
            return denied

        serializer = DecisionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            redemption = refund(
                self.get_object(),
                actor=request.user,
                note=serializer.validated_data.get("note", "")
            )

        except RedemptionError as error:
            return _error(
                error.detail,
                error.code,
                error.http_status
            )

        summary = member_xp_summary(redemption.member)
        serializer = self.get_serializer(redemption)

        return Response({
            "redemption": serializer.data,
            "xp_refunded": redemption.xp_spent,
            "member_xp_balance": summary["xp_balance"],
            "member_xp_total": summary["xp_lifetime"],
            "level": summary["level"],
        })

    @action(detail=True, methods=["post"])
    def fulfill(self, request, pk=None):
        denied = _parent_only(request)

        if denied is not None:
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
                    status.HTTP_409_CONFLICT
                )

            if redemption.status != Redemption.APPROVED:
                return _error(
                    "Only an approved redemption can be fulfilled.",
                    "not_approved",
                    status.HTTP_409_CONFLICT
                )

            redemption.status = Redemption.FULFILLED
            redemption.fulfilled_at = timezone.now()
            redemption.fulfilled_by = request.user

            redemption.save(
                update_fields=[
                    "status",
                    "fulfilled_at",
                    "fulfilled_by"
                ]
            )

        serializer = self.get_serializer(redemption)

        return Response(serializer.data)