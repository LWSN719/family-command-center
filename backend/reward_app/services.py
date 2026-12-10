"""Redeeming and refunding, kept in one place so the XP debit and the
Redemption row can never be written apart.
"""

from django.db import transaction
from django.utils import timezone

from user_app.models import User
from xp_app.models import XPEvent
from xp_app.services import computed_totals, record_xp

from .models import Redemption, Reward


class RedemptionError(Exception):
    """Raised with an API code and HTTP status the view can hand straight back."""

    def __init__(self, detail, code, http_status):
        super().__init__(detail)
        self.detail = detail
        self.code = code
        self.http_status = http_status


@transaction.atomic
def redeem(reward_id, member, household_id):
    """Spend XP on a reward.

    Everything here runs in one transaction with both the reward row and the
    member row locked, so two concurrent redemptions cannot both read the
    same balance and both succeed.
    """
    from rest_framework import status as s

    reward = (
        Reward.objects.select_for_update()
        .filter(pk=reward_id, household_id=household_id)
        .first()
    )
    if reward is None:
        raise RedemptionError("No such reward.", "not_found", s.HTTP_404_NOT_FOUND)

    # Lock the member so a concurrent redemption can't read a stale balance.
    locked_member = User.objects.select_for_update().get(pk=member.pk)

    if not reward.is_active:
        raise RedemptionError(
            "That reward is no longer available.",
            "reward_inactive",
            s.HTTP_409_CONFLICT,
        )
    if not reward.in_stock:
        raise RedemptionError(
            "That reward is out of stock.", "out_of_stock", s.HTTP_409_CONFLICT
        )

    _, balance = computed_totals(locked_member)
    if balance < reward.xp_cost:
        raise RedemptionError(
            f"Not enough XP: this costs {reward.xp_cost} and the balance is {balance}.",
            "insufficient_xp",
            s.HTTP_400_BAD_REQUEST,
        )

    if reward.stock is not None:
        reward.stock -= 1
        reward.save(update_fields=["stock", "updated_at"])

    record_xp(
        member=locked_member,
        delta=-reward.xp_cost,
        reason=f"Redeemed: {reward.name}",
        source=XPEvent.REDEMPTION,
        created_by=locked_member,
    )

    # requires_approval False lands straight in approved; the XP is debited
    # either way.
    status = Redemption.PENDING if reward.requires_approval else Redemption.APPROVED
    redemption = Redemption.objects.create(
        household_id=household_id,
        member=locked_member,
        reward=reward,
        reward_name=reward.name,
        xp_spent=reward.xp_cost,
        status=status,
        decided_at=None if reward.requires_approval else timezone.now(),
    )
    return redemption


@transaction.atomic
def refund(redemption, actor, note=""):
    """Deny a redemption and put the XP back."""
    from rest_framework import status as s

    locked = (
        Redemption.objects.select_for_update().filter(pk=redemption.pk).first()
    )
    if locked.status == Redemption.DENIED:
        raise RedemptionError(
            "That redemption was already denied.",
            "already_denied",
            s.HTTP_409_CONFLICT,
        )
    if locked.status == Redemption.FULFILLED:
        raise RedemptionError(
            "That redemption was already fulfilled and cannot be refunded.",
            "already_fulfilled",
            s.HTTP_409_CONFLICT,
        )

    member = User.objects.select_for_update().get(pk=locked.member_id)

    record_xp(
        member=member,
        delta=locked.xp_spent,
        reason=f"Refund: {locked.reward_name}",
        source=XPEvent.REFUND,
        created_by=actor,
    )

    # Put the unit back on the shelf.
    if locked.reward_id is not None:
        reward = Reward.objects.select_for_update().get(pk=locked.reward_id)
        if reward.stock is not None:
            reward.stock += 1
            reward.save(update_fields=["stock", "updated_at"])

    locked.status = Redemption.DENIED
    locked.decided_at = timezone.now()
    locked.decided_by = actor
    if note:
        locked.note = note
    locked.save(update_fields=["status", "decided_at", "decided_by", "note"])
    return locked
