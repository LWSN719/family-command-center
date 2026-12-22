import datetime as dt
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from django.utils import timezone


UTC = dt.timezone.utc


def household_zone(household):
    name = getattr(household, "timezone", None)

    if not name:
        name = "UTC"

    try:
        return ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError):
        return UTC


def parse_date(value):
    if not value:
        return None

    try:
        return dt.date.fromisoformat(value.strip())
    except (ValueError, AttributeError):
        return None


def day_bounds(day, zone):
    start_local = dt.datetime.combine(
        day, dt.time.min, tzinfo=zone
    )

    end_local = dt.datetime.combine(
        day, dt.time.max, tzinfo=zone
    )

    start_utc = start_local.astimezone(UTC)
    end_utc = end_local.astimezone(UTC)

    return start_utc, end_utc


def range_bounds(start_date, end_date, zone):
    start_utc, _ = day_bounds(start_date, zone)
    _, end_utc = day_bounds(end_date, zone)

    return start_utc, end_utc


def week_start(day):
    days_since_monday = day.weekday()

    return day - dt.timedelta(days=days_since_monday)


def current_week(zone, now=None):
    if now is None:
        now = timezone.now()

    today = now.astimezone(zone).date()

    monday = week_start(today)
    sunday = monday + dt.timedelta(days=6)

    return monday, sunday


def today_in(zone, now=None):
    if now is None:
        now = timezone.now()

    return now.astimezone(zone).date()