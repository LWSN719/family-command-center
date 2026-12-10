"""Household-timezone date handling.

Calendar-facing dates in the API are plain YYYY-MM-DD and are interpreted in
the household's timezone, while everything stored is UTC. These helpers are
the single place that conversion happens, so the calendar and the meal
planner can't drift apart.
"""

import datetime as dt
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from django.utils import timezone

UTC = dt.timezone.utc


def household_zone(household):
    """The household's tzinfo, falling back to UTC if it is unset or bad."""
    name = getattr(household, "timezone", None) or "UTC"
    try:
        return ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError):
        return UTC


def parse_date(value):
    """Parse a YYYY-MM-DD string, or return None."""
    if not value:
        return None
    try:
        return dt.date.fromisoformat(value.strip())
    except (ValueError, AttributeError):
        return None


def day_bounds(day, zone):
    """UTC datetimes spanning one whole local day, end-inclusive."""
    start_local = dt.datetime.combine(day, dt.time.min, tzinfo=zone)
    end_local = dt.datetime.combine(day, dt.time.max, tzinfo=zone)
    return start_local.astimezone(UTC), end_local.astimezone(UTC)


def range_bounds(start_date, end_date, zone):
    """UTC bounds covering start_date through end_date inclusive."""
    start_utc, _ = day_bounds(start_date, zone)
    _, end_utc = day_bounds(end_date, zone)
    return start_utc, end_utc


def week_start(day):
    """The Monday of the ISO week containing `day`."""
    return day - dt.timedelta(days=day.weekday())


def current_week(zone, now=None):
    """(monday, sunday) of the current week in the given zone."""
    now = now or timezone.now()
    today = now.astimezone(zone).date()
    monday = week_start(today)
    return monday, monday + dt.timedelta(days=6)


def today_in(zone, now=None):
    return (now or timezone.now()).astimezone(zone).date()
