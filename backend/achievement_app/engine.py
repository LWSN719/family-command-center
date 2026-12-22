from user_app.leveling import level_for_xp
from xp_app.services import computed_totals

from .models import Achievement, MemberAchievement


def _approved_missions(member):
    from mission_app.models import Mission

    return Mission.objects.filter(
        assignee=member,
        status=Mission.APPROVED
    )


def _streak_length(member):
    missions = _approved_missions(member).exclude(
        approved_at=None
    )

    approved_dates = set()

    for approved_at in missions.values_list("approved_at", flat=True):
        approved_dates.add(approved_at.date())

    dates = sorted(approved_dates)

    if not dates:
        return 0

    longest = 1
    current_streak = 1

    for index in range(1, len(dates)):
        previous = dates[index - 1]
        current = dates[index]

        difference = (current - previous).days

        if difference == 1:
            current_streak += 1
            longest = max(longest, current_streak)
        else:
            current_streak = 1

    return longest


def progress_for(member, achievement, lifetime=None):
    criteria = achievement.criteria or {}

    kind = criteria.get("type")
    target = int(criteria.get("threshold", 0) or 0)

    if kind == "mission_count":
        missions = _approved_missions(member)
        tag = criteria.get("tag")

        if tag:
            missions = missions.filter(tag__iexact=tag)

        current = missions.count()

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

    return {
        "current": current,
        "target": target
    }


def is_met(member, achievement, lifetime=None):
    progress = progress_for(member, achievement, lifetime=lifetime)

    target = progress["target"]
    current = progress["current"]

    return target > 0 and current >= target


def evaluate_member(member):
    if member is None:
        return []

    earned = MemberAchievement.objects.filter(member=member)

    already = set(
        earned.values_list("achievement_id", flat=True)
    )

    lifetime, _ = computed_totals(member)

    unlocked = []

    for achievement in Achievement.objects.all():
        if achievement.id in already:
            continue

        if is_met(member, achievement, lifetime=lifetime):
            _, created = MemberAchievement.objects.get_or_create(
                member=member,
                achievement=achievement
            )

            if created:
                unlocked.append(achievement)

    return unlocked