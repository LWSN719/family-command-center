import logging

import requests
from django.core.cache import cache


logger = logging.getLogger(__name__)

TIMEOUT = 5

OPEN_METEO_FORECAST = "https://api.open-meteo.com/v1/forecast"
OPEN_METEO_GEOCODE = "https://geocoding-api.open-meteo.com/v1/search"
NAGER_HOLIDAYS = "https://date.nager.at/api/v4/Holidays/{country}/{year}"

CURRENT_TTL = 60 * 10
FORECAST_TTL = 60 * 60
GEOCODE_TTL = 60 * 60 * 24 * 7
HOLIDAY_TTL = 60 * 60 * 24

STALE_MULTIPLIER = 12


class ProviderUnavailable(Exception):
    pass


def round_coord(value):
    return round(float(value), 2)


def _cache_get(key):
    try:
        return cache.get(key)

    except Exception:
        logger.warning(
            "Cache read failed for %s",
            key,
            exc_info=True
        )

        return None


def _cache_set(key, value, ttl):
    try:
        cache.set(key, value, ttl)

    except Exception:
        logger.warning(
            "Cache write failed for %s",
            key,
            exc_info=True
        )


def fetch_json(url, params=None):
    response = requests.get(
        url,
        params=params,
        timeout=TIMEOUT
    )

    response.raise_for_status()

    return response.json()


def cached_fetch(key, url, params, ttl):
    fresh = _cache_get(key)

    if fresh is not None:
        return fresh, True, False

    stale_key = f"{key}:last-good"

    try:
        payload = fetch_json(url, params)

    except Exception as error:
        logger.warning(
            "Upstream %s failed: %s",
            url,
            error
        )

        last_good = _cache_get(stale_key)

        if last_good is not None:
            return last_good, True, True

        raise ProviderUnavailable(str(error)) from error

    stale_ttl = ttl * STALE_MULTIPLIER

    _cache_set(key, payload, ttl)
    _cache_set(stale_key, payload, stale_ttl)

    return payload, False, False


CURRENT_FIELDS = (
    "temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m"
)

DAILY_FIELDS = (
    "weather_code,temperature_2m_max,temperature_2m_min,"
    "precipitation_probability_max,sunrise,sunset"
)


def fetch_weather(latitude, longitude, timezone_name, days=None, current=False):
    lat = round_coord(latitude)
    lon = round_coord(longitude)

    if not timezone_name:
        timezone_name = "UTC"

    params = {
        "latitude": lat,
        "longitude": lon,
        "temperature_unit": "fahrenheit",
        "timezone": timezone_name,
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

    return cached_fetch(
        key,
        OPEN_METEO_FORECAST,
        params,
        ttl
    )


def fetch_geocode(query, count=5):
    search_query = query.strip().lower()

    key = f"weather:geocode:{search_query}:{count}"

    params = {
        "name": query,
        "count": count
    }

    return cached_fetch(
        key,
        OPEN_METEO_GEOCODE,
        params,
        GEOCODE_TTL
    )


def fetch_holidays(country_code, year):
    if not country_code:
        country_code = "US"

    country = country_code.upper()

    key = f"holidays:{country}:{year}"

    url = NAGER_HOLIDAYS.format(
        country=country,
        year=year
    )

    return cached_fetch(
        key,
        url,
        None,
        HOLIDAY_TTL
    )