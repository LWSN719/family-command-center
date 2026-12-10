"""Upstream provider calls, with the caching rules from the API doc.

Rules enforced here:
  * Cache on read, keyed by the upstream request, never by user -- four
    family members on the dashboard produce one upstream call, not four.
  * Serve stale on failure: if the provider errors or times out, return the
    last good value flagged stale rather than failing the dashboard. Only
    503 when nothing is cached at all.
  * Short timeouts, so a slow third party cannot hold a worker hostage.
  * A degraded Redis must not take the API down -- a cache error falls
    through to a live call.
"""

import logging

import requests
from django.core.cache import cache

logger = logging.getLogger(__name__)

TIMEOUT = 5  # seconds, connect and read

OPEN_METEO_FORECAST = "https://api.open-meteo.com/v1/forecast"
OPEN_METEO_GEOCODE = "https://geocoding-api.open-meteo.com/v1/search"
NAGER_HOLIDAYS = "https://date.nager.at/api/v4/Holidays/{country}/{year}"

CURRENT_TTL = 60 * 10        # 10 min
FORECAST_TTL = 60 * 60       # 60 min
GEOCODE_TTL = 60 * 60 * 24 * 7   # 7 days
HOLIDAY_TTL = 60 * 60 * 24       # 24 h

# Last-good copies outlive the fresh TTL so stale-on-failure has something
# to serve.
STALE_MULTIPLIER = 12


class ProviderUnavailable(Exception):
    """Upstream failed and nothing was cached to serve instead."""


def round_coord(value):
    """~1 km precision, so near-identical locations share a cache entry."""
    return round(float(value), 2)


def _cache_get(key):
    try:
        return cache.get(key)
    except Exception:  # noqa: BLE001 - a degraded Redis must not 500 the API
        logger.warning("Cache read failed for %s", key, exc_info=True)
        return None


def _cache_set(key, value, ttl):
    try:
        cache.set(key, value, ttl)
    except Exception:  # noqa: BLE001
        logger.warning("Cache write failed for %s", key, exc_info=True)


def fetch_json(url, params=None):
    response = requests.get(url, params=params, timeout=TIMEOUT)
    response.raise_for_status()
    return response.json()


def cached_fetch(key, url, params, ttl):
    """Return (payload, cached, stale).

    A hit inside the fresh TTL is served straight back. On a miss we call
    upstream; if that fails we fall back to the last good copy and flag it
    stale, and only raise when there is nothing at all.
    """
    fresh = _cache_get(key)
    if fresh is not None:
        return fresh, True, False

    stale_key = f"{key}:last-good"
    try:
        payload = fetch_json(url, params)
    except Exception as exc:  # noqa: BLE001 - any upstream failure
        logger.warning("Upstream %s failed: %s", url, exc)
        last_good = _cache_get(stale_key)
        if last_good is not None:
            return last_good, True, True
        raise ProviderUnavailable(str(exc)) from exc

    _cache_set(key, payload, ttl)
    _cache_set(stale_key, payload, ttl * STALE_MULTIPLIER)
    return payload, False, False


# --- Open-Meteo -----------------------------------------------------------

CURRENT_FIELDS = (
    "temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m"
)
DAILY_FIELDS = (
    "weather_code,temperature_2m_max,temperature_2m_min,"
    "precipitation_probability_max,sunrise,sunset"
)


def fetch_weather(latitude, longitude, timezone_name, days=None, current=False):
    lat, lon = round_coord(latitude), round_coord(longitude)
    params = {
        "latitude": lat,
        "longitude": lon,
        "temperature_unit": "fahrenheit",
        "timezone": timezone_name or "UTC",
    }
    if current:
        key = f"weather:current:{lat}:{lon}"
        params["current"] = CURRENT_FIELDS
        ttl = CURRENT_TTL
    else:
        key = f"weather:forecast:{lat}:{lon}:{days}"
        params["daily"] = DAILY_FIELDS
        params["forecast_days"] = days
        ttl = FORECAST_TTL
    return cached_fetch(key, OPEN_METEO_FORECAST, params, ttl)


def fetch_geocode(query, count=5):
    key = f"weather:geocode:{query.strip().lower()}:{count}"
    params = {"name": query, "count": count}
    return cached_fetch(key, OPEN_METEO_GEOCODE, params, GEOCODE_TTL)


# --- Nager.Date -----------------------------------------------------------


def fetch_holidays(country_code, year):
    """Holidays for a country and year.

    v4 deliberately, not v3: v3 is end-of-life on 2027-01-31, and its path
    order and field names differ.
    """
    country = (country_code or "US").upper()
    key = f"holidays:{country}:{year}"
    url = NAGER_HOLIDAYS.format(country=country, year=year)
    return cached_fetch(key, url, None, HOLIDAY_TTL)
