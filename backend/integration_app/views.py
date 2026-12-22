import datetime

from django.utils import timezone
from rest_framework import status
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
        {
            "detail": detail,
            "code": "provider_unavailable",
        },
        status=status.HTTP_503_SERVICE_UNAVAILABLE,
    )


def _now_iso():
    return timezone.now().isoformat().replace("+00:00", "Z")


class _HouseholdLocationMixin:
    permission_classes = [IsHouseholdMember]

    def resolve_location(self, request):
        household = request.user.household

        lat = request.query_params.get("latitude")
        lon = request.query_params.get("longitude")

        if lat is not None and lon is not None:
            try:
                lat = float(lat)
                lon = float(lon)
            except ValueError:
                return None, Response(
                    {
                        "detail": "latitude and longitude must be numbers.",
                        "code": "invalid_coordinates",
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if not (-90 <= lat <= 90) or not (-180 <= lon <= 180):
                return None, Response(
                    {
                        "detail": "Coordinates are out of range.",
                        "code": "invalid_coordinates",
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            label = request.query_params.get("label", "")

        else:
            lat = household.latitude
            lon = household.longitude
            label = household.location_label

            if lat is None or lon is None:
                return None, Response(
                    {
                        "detail": "This household has no location set. Set one, or pass latitude and longitude.",
                        "code": "location_not_set",
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

        location = {
            "latitude": lat,
            "longitude": lon,
            "label": label,
            "timezone": household.timezone or "UTC",
        }

        return location, None


class CurrentWeather(_HouseholdLocationMixin, APIView):

    def get(self, request):
        location, error = self.resolve_location(request)

        if error is not None:
            return error

        try:
            payload, cached, stale = providers.fetch_weather(
                location["latitude"],
                location["longitude"],
                location["timezone"],
                current=True,
            )
        except providers.ProviderUnavailable as exc:
            return _unavailable(
                f"Weather is unavailable right now: {exc}"
            )

        current = payload.get("current") or {}
        weather_code = current.get("weather_code")
        condition, icon = describe(weather_code)

        return Response({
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
            "weather_code": weather_code,
            "condition": condition,
            "icon": icon,
            "cached": cached,
            "stale": stale,
            "fetched_at": _now_iso(),
        })


class WeatherForecast(_HouseholdLocationMixin, APIView):

    def get_forecast_value(self, daily, key, index):
        values = daily.get(key) or []

        if index < len(values):
            return values[index]

        return None

    def get(self, request):
        location, error = self.resolve_location(request)

        if error is not None:
            return error

        raw_days = request.query_params.get(
            "days",
            DEFAULT_FORECAST_DAYS,
        )

        try:
            days = int(raw_days)
        except (TypeError, ValueError):
            days = DEFAULT_FORECAST_DAYS

        if days < 1 or days > MAX_FORECAST_DAYS:
            return Response(
                {
                    "detail": f"days must be between 1 and {MAX_FORECAST_DAYS}.",
                    "code": "invalid_days",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            payload, cached, stale = providers.fetch_weather(
                location["latitude"],
                location["longitude"],
                location["timezone"],
                days=days,
            )
        except providers.ProviderUnavailable as exc:
            return _unavailable(
                f"Weather is unavailable right now: {exc}"
            )

        daily = payload.get("daily") or {}
        dates = daily.get("time") or []

        forecast = []

        for index, date in enumerate(dates):
            weather_code = self.get_forecast_value(
                daily, "weather_code", index
            )

            condition, icon = describe(weather_code)

            forecast.append({
                "date": date,
                "high": self.get_forecast_value(
                    daily, "temperature_2m_max", index
                ),
                "low": self.get_forecast_value(
                    daily, "temperature_2m_min", index
                ),
                "weather_code": weather_code,
                "condition": condition,
                "icon": icon,
                "precipitation_probability": self.get_forecast_value(
                    daily, "precipitation_probability_max", index
                ),
                "sunrise": self.get_forecast_value(
                    daily, "sunrise", index
                ),
                "sunset": self.get_forecast_value(
                    daily, "sunset", index
                ),
            })

        return Response({
            "location": {
                "label": location["label"],
                "timezone": payload.get("timezone", location["timezone"]),
                "latitude": location["latitude"],
                "longitude": location["longitude"],
            },
            "days": forecast,
            "unit": "F",
            "cached": cached,
            "stale": stale,
            "fetched_at": _now_iso(),
        })


class WeatherLocations(APIView):
    permission_classes = [IsHouseholdMember]

    def get(self, request):
        if not is_parent(request.user):
            return Response(
                {
                    "detail": "Only a parent can search locations.",
                    "code": "parent_role_required",
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        query = request.query_params.get("q", "").strip()

        if len(query) < 2:
            return Response(
                {
                    "detail": "Pass ?q= with at least two characters.",
                    "code": "query_too_short",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            payload, cached, stale = providers.fetch_geocode(query)
        except providers.ProviderUnavailable as exc:
            return _unavailable(
                f"Location search is unavailable: {exc}"
            )

        results = []

        for location in payload.get("results") or []:
            results.append({
                "name": location.get("name"),
                "admin1": location.get("admin1"),
                "country_code": location.get("country_code"),
                "latitude": location.get("latitude"),
                "longitude": location.get("longitude"),
                "timezone": location.get("timezone"),
            })

        return Response({
            "results": results,
            "cached": cached,
            "stale": stale,
            "fetched_at": _now_iso(),
        })


class _HolidayMixin:
    permission_classes = [IsHouseholdMember]

    def resolve(self, request):
        household = request.user.household
        zone = household_zone(household)

        country = request.query_params.get("country")

        if not country:
            country = household.country_code

        if not country:
            country = "US"

        country = country.upper()

        if len(country) != 2 or not country.isalpha():
            return None, Response(
                {
                    "detail": "country must be a two-letter code, e.g. US.",
                    "code": "invalid_country",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        raw_year = request.query_params.get("year")

        if raw_year:
            try:
                year = int(raw_year)
            except (TypeError, ValueError):
                return None, Response(
                    {
                        "detail": "year must be a number.",
                        "code": "invalid_year",
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if year < 1900 or year > 2200:
                return None, Response(
                    {
                        "detail": "year is out of range.",
                        "code": "invalid_year",
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
        else:
            year = today_in(zone).year

        resolved = {
            "country": country,
            "year": year,
            "zone": zone,
        }

        return resolved, None

    def normalize(self, entry):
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

    def get(self, request):
        resolved, error = self.resolve(request)

        if error is not None:
            return error

        try:
            payload, cached, stale = providers.fetch_holidays(
                resolved["country"],
                resolved["year"],
            )
        except providers.ProviderUnavailable as exc:
            return _unavailable(
                f"Holidays are unavailable right now: {exc}"
            )

        holidays = []

        for entry in payload or []:
            holidays.append(self.normalize(entry))

        return Response({
            "country": resolved["country"],
            "year": resolved["year"],
            "holidays": holidays,
            "cached": cached,
            "stale": stale,
            "fetched_at": _now_iso(),
        })


class UpcomingHolidays(_HolidayMixin, APIView):

    def holiday_date(self, holiday):
        return holiday["date"]

    def get(self, request):
        resolved, error = self.resolve(request)

        if error is not None:
            return error

        try:
            limit = int(request.query_params.get("limit", 5))
        except (TypeError, ValueError):
            limit = 5

        if limit < 1:
            limit = 1

        if limit > 50:
            limit = 50

        today = today_in(resolved["zone"])

        collected = []
        cached_any = False
        stale_any = False

        years = [
            resolved["year"],
            resolved["year"] + 1,
        ]

        for year in years:
            try:
                payload, cached, stale = providers.fetch_holidays(
                    resolved["country"],
                    year,
                )
            except providers.ProviderUnavailable as exc:
                if not collected:
                    return _unavailable(
                        f"Holidays are unavailable right now: {exc}"
                    )
                break

            if cached:
                cached_any = True

            if stale:
                stale_any = True

            for entry in payload or []:
                try:
                    holiday_date = datetime.date.fromisoformat(
                        entry.get("date")
                    )
                except (TypeError, ValueError):
                    continue

                if holiday_date >= today:
                    holiday = self.normalize(entry)
                    holiday["days_away"] = (
                        holiday_date - today
                    ).days

                    collected.append(holiday)

            if len(collected) >= limit:
                break

        collected.sort(key=self.holiday_date)

        return Response({
            "country": resolved["country"],
            "holidays": collected[:limit],
            "cached": cached_any,
            "stale": stale_any,
            "fetched_at": _now_iso(),
        })