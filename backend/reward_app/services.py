from django.db import transaction
from django.utils import timezone
from rest_framework import status

from user_app.models import User
from xp_app.models import XPEvent
from xp_app.services import computed_totals, record_xp

from .models import Redemption, Reward


class RedemptionError(Exception):
    def __init__(self, detail, code, http_status):
        super().__init__(detail)
        self.detail = detail
        self.code = code
        self.http_status = http_status


@transaction.atomic
def redeem(reward_id, member, household_id):
    reward = Reward.objects.select_for_update().filter(
        pk=reward_id,
        household_id=household_id
    ).first()

    if reward is None:
        raise RedemptionError(
            "No such reward.",
            "not_found",
            status.HTTP_404_NOT_FOUND
        )

    locked_member = User.objects.select_for_update().get(
        pk=member.pk
    )

    if not reward.is_active:
        raise RedemptionError(
            "That reward is no longer available.",
            "reward_inactive",
            status.HTTP_409_CONFLICT
        )

    if not reward.in_stock:
        raise RedemptionError(
            "That reward is out of stock.",
            "out_of_stock",
            status.HTTP_409_CONFLICT
        )

    _, balance = computed_totals(locked_member)

    if balance < reward.xp_cost:
        raise RedemptionError(
            f"Not enough XP: this costs {reward.xp_cost} and the balance is {balance}.",
            "insufficient_xp",
            status.HTTP_400_BAD_REQUEST
        )

    if reward.stock is not None:
        reward.stock -= 1
        reward.save(update_fields=["stock", "updated_at"])

    record_xp(
        member=locked_member,
        delta=-reward.xp_cost,
        reason=f"Redeemed: {reward.name}",
        source=XPEvent.REDEMPTION,
        created_by=locked_member
    )

    if reward.requires_approval:
        redemption_status = Redemption.PENDING
        decided_at = None
    else:
        redemption_status = Redemption.APPROVED
        decided_at = timezone.now()

    redemption = Redemption.objects.create(
        household_id=household_id,
        member=locked_member,
        reward=reward,
        reward_name=reward.name,
        xp_spent=reward.xp_cost,
        status=redemption_status,
        decided_at=decided_at
    )

    return redemption


@transaction.atomic
def refund(redemption, actor, note=""):
    locked_redemption = Redemption.objects.select_for_update().filter(
        pk=redemption.pk
    ).first()

    if locked_redemption.status == Redemption.DENIED:
        raise RedemptionError(
            "That redemption was already denied.",
            "already_denied",
            status.HTTP_409_CONFLICT
        )

    if locked_redemption.status == Redemption.FULFILLED:
        raise RedemptionError(
            "That redemption was already fulfilled and cannot be refunded.",
            "already_fulfilled",
            status.HTTP_409_CONFLICT
        )

    reward = None

    if locked_redemption.reward_id is not None:
        reward = Reward.objects.select_for_update().get(
            pk=locked_redemption.reward_id
        )

    member = User.objects.select_for_update().get(
        pk=locked_redemption.member_id
    )

    record_xp(
        member=member,
        delta=locked_redemption.xp_spent,
        reason=f"Refund: {locked_redemption.reward_name}",
        source=XPEvent.REFUND,
        created_by=actor
    )

    if reward is not None:
        if reward.stock is not None:
            reward.stock += 1
            reward.save(update_fields=["stock", "updated_at"])

    locked_redemption.status = Redemption.DENIED
    locked_redemption.decided_at = timezone.now()
    locked_redemption.decided_by = actor

    if note:
        locked_redemption.note = note

    locked_redemption.save(
        update_fields=[
            "status",
            "decided_at",
            "decided_by",
            "note"
        ]
    )

    return locked_redemption