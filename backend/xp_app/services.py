"""The only place the XP ledger is written.

Every caller -- mission approval, parent adjustment, reward redemption --
goes through record_xp so that the ledger row and the cached totals on User
can never disagree.
"""

from django.db import transaction
from django.db.models import Q, Sum
from django.db.models.functions import Coalesce

from user_app.leveling import progress_for_xp

from .models import XPEvent


def computed_totals(member):
    """Derive (lifetime, balance) from the ledger itself.

    balance is every delta summed: what the member can still spend.

    lifetime counts awards only -- positive deltas that are not refunds. A
    penalty or a redemption therefore reduces what a member can spend
    without ever reducing the level they reached.

    Refunds are excluded deliberately. A refund restores spending power that
    was already counted toward lifetime when it was first earned; counting it
    again would let a redeem-then-deny loop mint lifetime XP out of nothing
    and farm levels and badges.
    """
    rows = XPEvent.objects.filter(member=member).aggregate(
        balance=Coalesce(Sum("delta"), 0),
        lifetime=Coalesce(
            Sum("delta", filter=Q(delta__gt=0) & ~Q(source=XPEvent.REFUND)), 0
        ),
    )
    return rows["lifetime"], rows["balance"]


def recalculate_member_xp(member):
    """Re-derive the cached totals on User from the ledger."""
    lifetime, balance = computed_totals(member)
    member.xp_total = max(0, lifetime)
    member.xp_balance = balance
    member.save(update_fields=["xp_total", "xp_balance"])
    return member


@transaction.atomic
def record_xp(member, delta, reason, source, mission=None, created_by=None):
    """Append one row to the ledger and refresh the member's cached totals."""
    event = XPEvent.objects.create(
        household=member.household,
        member=member,
        delta=delta,
        reason=reason,
        source=source,
        mission=mission,
        created_by=created_by,
    )
    recalculate_member_xp(member)
    return event


def member_xp_summary(member):
    """The payload GET /api/members/{id}/xp/ returns."""
    lifetime, balance = computed_totals(member)
    progress = progress_for_xp(lifetime)
    return {
        "member": member.pk,
        "member_name": member.get_full_name() or member.username,
        "xp_balance": balance,
        "xp_lifetime": lifetime,
        "level": progress["level"],
        "xp_into_level": progress["xp_into_level"],
        "xp_for_next_level": progress["xp_for_next_level"],
    }
