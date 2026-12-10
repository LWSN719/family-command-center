"""Evaluating badge criteria.

Every function here is read-only except evaluate_member, which is the single
writer of MemberAchievement rows. The engine runs on mission approval.
"""

from django.db.models import Count

from user_app.leveling import level_for_xp
from xp_app.services import computed_totals

from .models import Achievement, MemberAchievement


def _approved_missions(member):
    from mission_app.models import Mission

    return Mission.objects.filter(assignee=member, status=Mission.APPROVED)


def _streak_length(member):
    """Longest run of consecutive calendar days with an approved mission."""
    dates = sorted(
        {
            approved.date()
            for approved in _approved_missions(member)
            .exclude(approved_at=None)
            .values_list("approved_at", flat=True)
        }
    )
    if not dates:
        return 0

    longest = run = 1
    for previous, current in zip(dates, dates[1:]):
        if (current - previous).days == 1:
            run += 1
            longest = max(longest, run)
        else:
            run = 1
    return longest


def progress_for(member, achievement, lifetime=None):
    """Return {"current": n, "target": n} for one badge.

    Included for unearned badges too, which is what makes a "3 more to go"
    UI possible without client-side math.
    """
    criteria = achievement.criteria or {}
    kind = criteria.get("type")
    target = int(criteria.get("threshold", 0) or 0)

    if kind == "mission_count":
        queryset = _approved_missions(member)
        tag = criteria.get("tag")
        if tag:
            queryset = queryset.filter(tag__iexact=tag)
        current = queryset.count()
    elif kind == "lifetime_xp":
        if lifetime is None:
            lifetime, _ = computed_totals(member)
        current = lifetime
    elif kind == "level":
        if lifetime is None:
            lifetime, _ = computed_totals(member)
        current = level_for_xp(lifetime)
    elif kind == "streak":
        current = _streak_length(member)
    else:
        current = 0

    return {"current": current, "target": target}


def is_met(member, achievement, lifetime=None):
    progress = progress_for(member, achievement, lifetime=lifetime)
    return progress["target"] > 0 and progress["current"] >= progress["target"]


def evaluate_member(member):
    """Award every badge the member now qualifies for.

    Returns only the ones unlocked by this call, so the caller can hand them
    straight to the client for a celebration.
    """
    if member is None:
        return []

    already = set(
        MemberAchievement.objects.filter(member=member).values_list(
            "achievement_id", flat=True
        )
    )
    lifetime, _ = computed_totals(member)

    unlocked = []
    for achievement in Achievement.objects.all():
        if achievement.id in already:
            continue
        if is_met(member, achievement, lifetime=lifetime):
            # get_or_create guards against a concurrent evaluation racing us;
            # the unique constraint is the real backstop.
            _, created = MemberAchievement.objects.get_or_create(
                member=member, achievement=achievement
            )
            if created:
                unlocked.append(achievement)

    return unlocked
