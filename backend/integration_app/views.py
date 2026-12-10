"""Weather and holiday endpoints.

The browser never calls Open-Meteo or Nager.Date directly: Django proxies
both so responses can be cached, normalized, and kept consistent across
every family member's screen.
"""

import datetime as dt

from django.utils import timezone as django_timezone
from rest_framework import status as s
from rest_framework.response import Response
from rest_framework.views import APIView

from household_app.permissions import IsHouseholdMember, is_parent
from household_app.timeutils import household_zone, today_in

from . import providers
from .wmo import describe

MAX_FORECAST_DAYS = 16
DEFAULT_FORECAST_DAYS = 7


def _unavailable(detail):
    return Response(
        {"detail": detail, "code": "provider_unavailable"},
        status=s.HTTP_503_SERVICE_UNAVAILABLE,
    )


def _now_iso():
    return django_timezone.now().isoformat().replace("+00:00", "Z")


class _HouseholdLocationMixin:
    """Resolves the location a weather request is about.

    ?latitude= and ?longitude= override the household's own, which is what
    the setup screen uses to preview a place before saving it.
    """

    permission_classes = [IsHouseholdMember]

    def resolve_location(self, request):
        household = request.user.household
        params = request.query_params

        lat = params.get("latitude")
        lon = params.get("longitude")
        if lat is not None and lon is not None:
            try:
                lat, lon = float(lat), float(lon)
            except ValueError:
                return None, Response(
                    {
                        "detail": "latitude and longitude must be numbers.",
                        "code": "invalid_coordinates",
                    },
                    status=s.HTTP_400_BAD_REQUEST,
                )
            if not (-90 <= lat <= 90) or not (-180 <= lon <= 180):
                return None, Response(
                    {
                        "detail": "Coordinates are out of range.",
                        "code": "invalid_coordinates",
                    },
                    status=s.HTTP_400_BAD_REQUEST,
                )
            label = params.get("label", "")
        else:
            lat, lon = household.latitude, household.longitude
            label = household.location_label
            if lat is None or lon is None:
                return None, Response(
                    {
                        "detail": (
                            "This household has no location set. Set one, or "
                            "pass latitude and longitude."
                        ),
                        "code": "location_not_set",
                    },
                    status=s.HTTP_400_BAD_REQUEST,
                )

        return {
            "latitude": lat,
            "longitude": lon,
            "label": label,
            "timezone": household.timezone or "UTC",
        }, None


class CurrentWeather(_HouseholdLocationMixin, APIView):
    """GET /api/weather/current/"""

    def get(self, request):
        location, error = self.resolve_location(request)
        if error:
            return error

        try:
            payload, cached, stale = providers.fetch_weather(
                location["latitude"],
                location["longitude"],
                location["timezone"],
                current=True,
            )
        except providers.ProviderUnavailable as exc:
            return _unavailable(f"Weather is unavailable right now: {exc}")

        current = payload.get("current") or {}
        condition, icon = describe(current.get("weather_code"))

        return Response(
            {
                "location": {
                    "label": location["label"],
                    "timezone": payload.get("timezone", location["timezone"]),
                    "latitude": location["latitude"],
                    "longitude": location["longitude"],
                },
                "observed_at": current.get("time"),
                "temperature": current.get("temperature_2m"),
                "apparent_temperature": current.get("apparent_temperature"),
                "wind_speed": current.get("wind_speed_10m"),
                "unit": "F",
                "is_day": bool(current.get("is_day", 1)),
                "weather_code": current.get("weather_code"),
                "condition": condition,
                "icon": icon,
                "cached": cached,
                "stale": stale,
                "fetched_at": _now_iso(),
            }
        )


class WeatherForecast(_HouseholdLocationMixin, APIView):
    """GET /api/weather/forecast/?days=7"""

    def get(self, request):
        location, error = self.resolve_location(request)
        if error:
            return error

        raw_days = request.query_params.get("days", DEFAULT_FORECAST_DAYS)
        try:
            days = int(raw_days)
        except (TypeError, ValueError):
            days = DEFAULT_FORECAST_DAYS
        if not 1 <= days <= MAX_FORECAST_DAYS:
            return Response(
                {
                    "detail": f"days must be between 1 and {MAX_FORECAST_DAYS}.",
                    "code": "invalid_days",
                },
                status=s.HTTP_400_BAD_REQUEST,
            )

        try:
            payload, cached, stale = providers.fetch_weather(
                location["latitude"],
                location["longitude"],
                location["timezone"],
                days=days,
            )
        except providers.ProviderUnavailable as exc:
            return _unavailable(f"Weather is unavailable right now: {exc}")

        daily = payload.get("daily") or {}
        dates = daily.get("time") or []

        def at(key, index):
            values = daily.get(key) or []
            return values[index] if index < len(values) else None

        out = []
        for index, date in enumerate(dates):
            code = at("weather_code", index)
            condition, icon = describe(code)
            out.append(
                {
                    "date": date,
                    "high": at("temperature_2m_max", index),
                    "low": at("temperature_2m_min", index),
                    "weather_code": code,
                    "condition": condition,
                    "icon": icon,
                    "precipitation_probability": at(
                        "precipitation_probability_max", index
                    ),
                    "sunrise": at("sunrise", index),
                    "sunset": at("sunset", index),
                }
            )

        return Response(
            {
                "location": {
                    "label": location["label"],
                    "timezone": payload.get("timezone", location["timezone"]),
                    "latitude": location["latitude"],
                    "longitude": location["longitude"],
                },
                "days": out,
                "unit": "F",
                "cached": cached,
                "stale": stale,
                "fetched_at": _now_iso(),
            }
        )


class WeatherLocations(APIView):
    """GET /api/weather/locations/?q= -- the household setup picker."""

    permission_classes = [IsHouseholdMember]

    def get(self, request):
        if not is_parent(request.user):
            return Response(
                {
                    "detail": "Only a parent can search locations.",
                    "code": "parent_role_required",
                },
                status=s.HTTP_403_FORBIDDEN,
            )

        query = (request.query_params.get("q") or "").strip()
        if len(query) < 2:
            return Response(
                {
                    "detail": "Pass ?q= with at least two characters.",
                    "code": "query_too_short",
                },
                status=s.HTTP_400_BAD_REQUEST,
            )

        try:
            payload, cached, stale = providers.fetch_geocode(query)
        except providers.ProviderUnavailable as exc:
            return _unavailable(f"Location search is unavailable: {exc}")

        results = [
            {
                "name": r.get("name"),
                "admin1": r.get("admin1"),
                "country_code": r.get("country_code"),
                "latitude": r.get("latitude"),
                "longitude": r.get("longitude"),
                "timezone": r.get("timezone"),
            }
            for r in (payload.get("results") or [])
        ]
        return Response(
            {
                "results": results,
                "cached": cached,
                "stale": stale,
                "fetched_at": _now_iso(),
            }
        )


class _HolidayMixin:
    permission_classes = [IsHouseholdMember]

    def resolve(self, request):
        household = request.user.household
        zone = household_zone(household)
        params = request.query_params

        country = (params.get("country") or household.country_code or "US").upper()
        if len(country) != 2 or not country.isalpha():
            return None, Response(
                {
                    "detail": "country must be a two-letter code, e.g. US.",
                    "code": "invalid_country",
                },
                status=s.HTTP_400_BAD_REQUEST,
            )

        raw_year = params.get("year")
        if raw_year:
            try:
                year = int(raw_year)
            except (TypeError, ValueError):
                return None, Response(
                    {"detail": "year must be a number.", "code": "invalid_year"},
                    status=s.HTTP_400_BAD_REQUEST,
                )
            if not 1900 <= year <= 2200:
                return None, Response(
                    {"detail": "year is out of range.", "code": "invalid_year"},
                    status=s.HTTP_400_BAD_REQUEST,
                )
        else:
            year = today_in(zone).year

        return {"country": country, "year": year, "zone": zone}, None

    @staticmethod
    def normalize(entry):
        """Flatten a v4 holiday. v4 renamed several v3 fields."""
        return {
            "date": entry.get("date"),
            "name": entry.get("name"),
            "country_code": entry.get("countryCode"),
            "national": entry.get("nationalHoliday"),
            "subdivision_codes": entry.get("subdivisionCodes"),
            "types": entry.get("holidayTypes"),
            "launch_year": entry.get("launchYear"),
        }


class Holidays(_HolidayMixin, APIView):
    """GET /api/holidays/?year=&country="""

    def get(self, request):
        resolved, error = self.resolve(request)
        if error:
            return error

        try:
            payload, cached, stale = providers.fetch_holidays(
                resolved["country"], resolved["year"]
            )
        except providers.ProviderUnavailable as exc:
            return _unavailable(f"Holidays are unavailable right now: {exc}")

        return Response(
            {
                "country": resolved["country"],
                "year": resolved["year"],
                "holidays": [self.normalize(e) for e in (payload or [])],
                "cached": cached,
                "stale": stale,
                "fetched_at": _now_iso(),
            }
        )


class UpcomingHolidays(_HolidayMixin, APIView):
    """GET /api/holidays/upcoming/?limit=5"""

    def get(self, request):
        resolved, error = self.resolve(request)
        if error:
            return error

        try:
            limit = int(request.query_params.get("limit", 5))
        except (TypeError, ValueError):
            limit = 5
        limit = max(1, min(limit, 50))

        today = today_in(resolved["zone"])
        collected, cached_any, stale_any = [], False, False

        # Look into next year too, so late December still returns five.
        for year in (resolved["year"], resolved["year"] + 1):
            try:
                payload, cached, stale = providers.fetch_holidays(
                    resolved["country"], year
                )
            except providers.ProviderUnavailable as exc:
                if not collected:
                    return _unavailable(f"Holidays are unavailable right now: {exc}")
                break

            cached_any = cached_any or cached
            stale_any = stale_any or stale

            for entry in payload or []:
                try:
                    when = dt.date.fromisoformat(entry.get("date"))
                except (TypeError, ValueError):
                    continue
                if when >= today:
                    item = self.normalize(entry)
                    item["days_away"] = (when - today).days
                    collected.append(item)

            if len(collected) >= limit:
                break

        collected.sort(key=lambda item: item["date"])
        return Response(
            {
                "country": resolved["country"],
                "holidays": collected[:limit],
                "cached": cached_any,
                "stale": stale_any,
                "fetched_at": _now_iso(),
            }
        )
