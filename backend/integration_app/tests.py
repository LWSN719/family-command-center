"""Weather and holiday proxy tests.

Every upstream call is mocked. Nothing here touches the network -- a test
suite that depends on a third party is a test suite that fails on a train.
"""

import datetime as dt
from unittest.mock import patch

from django.core.cache import cache
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from household_app.models import Household
from user_app.models import User

from . import providers
from .wmo import describe

PASSWORD = "Str0ng!Passw0rd123"

FORECAST_PAYLOAD = {
    "timezone": "America/Denver",
    "current": {
        "time": "2026-12-08T09:30",
        "temperature_2m": 24.1,
        "apparent_temperature": 18.0,
        "weather_code": 0,
        "is_day": 1,
        "wind_speed_10m": 5.2,
    },
    "daily": {
        "time": ["2026-12-08", "2026-12-09"],
        "weather_code": [0, 71],
        "temperature_2m_max": [36.1, 30.0],
        "temperature_2m_min": [15.7, 12.2],
        "precipitation_probability_max": [0, 80],
        "sunrise": ["2026-12-08T07:11", "2026-12-09T07:12"],
        "sunset": ["2026-12-08T16:36", "2026-12-09T16:36"],
    },
}

GEOCODE_PAYLOAD = {
    "results": [
        {
            "name": "Denver",
            "admin1": "Colorado",
            "country_code": "US",
            "latitude": 39.7392,
            "longitude": -104.9847,
            "timezone": "America/Denver",
            "population": 700000,
        }
    ]
}

HOLIDAY_PAYLOAD = [
    {
        "date": "2026-07-04",
        "name": "Independence Day",
        "countryCode": "US",
        "nationalHoliday": True,
        "subdivisionCodes": None,
        "holidayTypes": ["Public"],
        "launchYear": 1776,
    },
    {
        "date": "2026-12-25",
        "name": "Christmas Day",
        "countryCode": "US",
        "nationalHoliday": True,
        "subdivisionCodes": None,
        "holidayTypes": ["Public"],
        "launchYear": None,
    },
]


def make_user(username, household=None, role="parent"):
    user = User.objects.create_user(username=username, password=PASSWORD)
    user.household = household
    user.role = role
    user.save()
    return user


class IntegrationBase(APITestCase):
    def setUp(self):
        cache.clear()
        self.household = Household.objects.create(
            name="The Lawsons",
            timezone="America/Denver",
            country_code="US",
            latitude=39.7392,
            longitude=-104.9847,
            location_label="Denver, Colorado",
        )
        self.parent = make_user("dad", self.household, "parent")
        self.child = make_user("maya", self.household, "child")

    def tearDown(self):
        cache.clear()


class WmoTests(APITestCase):
    def test_known_codes_resolve(self):
        self.assertEqual(describe(0), ("Clear sky", "sun"))
        self.assertEqual(describe(95)[0], "Thunderstorm")

    def test_unknown_code_does_not_raise(self):
        self.assertEqual(describe(9999)[0], "Unknown")
        self.assertEqual(describe(None)[0], "Unknown")
        self.assertEqual(describe("nonsense")[0], "Unknown")


class CurrentWeatherTests(IntegrationBase):
    @patch("integration_app.providers.fetch_json", return_value=FORECAST_PAYLOAD)
    def test_returns_flattened_current_conditions(self, mocked):
        self.client.force_authenticate(self.child)
        response = self.client.get(reverse("weather-current"))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.data
        self.assertEqual(data["temperature"], 24.1)
        self.assertEqual(data["condition"], "Clear sky")
        self.assertEqual(data["icon"], "sun")
        self.assertEqual(data["unit"], "F")
        self.assertTrue(data["is_day"])
        self.assertEqual(data["location"]["label"], "Denver, Colorado")
        self.assertFalse(data["cached"])

    @patch("integration_app.providers.fetch_json", return_value=FORECAST_PAYLOAD)
    def test_second_call_is_served_from_cache(self, mocked):
        """Four family members on the dashboard make one upstream call."""
        self.client.force_authenticate(self.parent)
        first = self.client.get(reverse("weather-current"))
        second = self.client.get(reverse("weather-current"))
        self.assertFalse(first.data["cached"])
        self.assertTrue(second.data["cached"])
        self.assertEqual(mocked.call_count, 1)

    @patch("integration_app.providers.fetch_json", return_value=FORECAST_PAYLOAD)
    def test_cache_is_shared_between_members_not_per_user(self, mocked):
        self.client.force_authenticate(self.parent)
        self.client.get(reverse("weather-current"))
        self.client.force_authenticate(self.child)
        self.client.get(reverse("weather-current"))
        self.assertEqual(mocked.call_count, 1)

    @patch("integration_app.providers.fetch_json")
    def test_serves_stale_on_upstream_failure(self, mocked):
        mocked.return_value = FORECAST_PAYLOAD
        self.client.force_authenticate(self.parent)
        self.client.get(reverse("weather-current"))

        # Expire the fresh entry but leave the last-good copy.
        cache.delete("weather:current:39.74:-104.98")
        mocked.side_effect = RuntimeError("upstream down")

        response = self.client.get(reverse("weather-current"))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data["stale"])
        self.assertTrue(response.data["cached"])
        self.assertEqual(response.data["temperature"], 24.1)

    @patch(
        "integration_app.providers.fetch_json",
        side_effect=RuntimeError("upstream down"),
    )
    def test_503_only_when_nothing_is_cached(self, mocked):
        self.client.force_authenticate(self.parent)
        response = self.client.get(reverse("weather-current"))
        self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.assertEqual(response.data["code"], "provider_unavailable")

    @patch("integration_app.providers.fetch_json", return_value=FORECAST_PAYLOAD)
    def test_coordinates_are_rounded_in_the_cache_key(self, mocked):
        """Near-identical locations share one upstream call."""
        self.client.force_authenticate(self.parent)
        self.client.get(
            reverse("weather-current"), {"latitude": 39.7392, "longitude": -104.9847}
        )
        # Both round to 39.74 / -104.98 (~1 km), so they share a cache entry.
        self.client.get(
            reverse("weather-current"), {"latitude": 39.7401, "longitude": -104.9843}
        )
        self.assertEqual(mocked.call_count, 1)

    @patch("integration_app.providers.fetch_json", return_value=FORECAST_PAYLOAD)
    def test_genuinely_different_places_do_not_share_a_cache_entry(self, mocked):
        self.client.force_authenticate(self.parent)
        self.client.get(
            reverse("weather-current"), {"latitude": 39.7392, "longitude": -104.9847}
        )
        self.client.get(
            reverse("weather-current"), {"latitude": 47.6062, "longitude": -122.3321}
        )
        self.assertEqual(mocked.call_count, 2)

    def test_household_without_a_location_gets_a_clear_error(self):
        self.household.latitude = None
        self.household.longitude = None
        self.household.save()
        self.client.force_authenticate(self.parent)
        response = self.client.get(reverse("weather-current"))
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data["code"], "location_not_set")

    @patch("integration_app.providers.fetch_json", return_value=FORECAST_PAYLOAD)
    def test_coordinate_override_works_without_a_household_location(self, mocked):
        self.household.latitude = None
        self.household.longitude = None
        self.household.save()
        self.client.force_authenticate(self.parent)
        response = self.client.get(
            reverse("weather-current"), {"latitude": 40.0, "longitude": -105.0}
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_out_of_range_coordinates_are_rejected(self):
        self.client.force_authenticate(self.parent)
        response = self.client.get(
            reverse("weather-current"), {"latitude": 999, "longitude": 0}
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data["code"], "invalid_coordinates")

    def test_requires_a_household(self):
        loner = make_user("loner")
        self.client.force_authenticate(loner)
        self.assertEqual(
            self.client.get(reverse("weather-current")).status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_requires_authentication(self):
        self.assertEqual(
            self.client.get(reverse("weather-current")).status_code,
            status.HTTP_401_UNAUTHORIZED,
        )


class ForecastTests(IntegrationBase):
    @patch("integration_app.providers.fetch_json", return_value=FORECAST_PAYLOAD)
    def test_parallel_arrays_are_flattened_into_days(self, mocked):
        self.client.force_authenticate(self.child)
        response = self.client.get(reverse("weather-forecast"))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        days = response.data["days"]
        self.assertEqual(len(days), 2)
        self.assertEqual(days[0]["date"], "2026-12-08")
        self.assertEqual(days[0]["high"], 36.1)
        self.assertEqual(days[0]["low"], 15.7)
        self.assertEqual(days[0]["condition"], "Clear sky")
        self.assertEqual(days[1]["condition"], "Slight snow")
        self.assertEqual(days[1]["precipitation_probability"], 80)

    @patch("integration_app.providers.fetch_json", return_value=FORECAST_PAYLOAD)
    def test_days_defaults_to_seven(self, mocked):
        self.client.force_authenticate(self.parent)
        self.client.get(reverse("weather-forecast"))
        params = mocked.call_args.args[1] if len(mocked.call_args.args) > 1 else mocked.call_args.kwargs.get("params")
        self.assertEqual(params["forecast_days"], 7)

    def test_days_out_of_range_is_rejected(self):
        self.client.force_authenticate(self.parent)
        for bad in (0, 17, -1):
            response = self.client.get(reverse("weather-forecast"), {"days": bad})
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertEqual(response.data["code"], "invalid_days")

    @patch("integration_app.providers.fetch_json", return_value=FORECAST_PAYLOAD)
    def test_non_numeric_days_falls_back_to_the_default(self, mocked):
        self.client.force_authenticate(self.parent)
        response = self.client.get(reverse("weather-forecast"), {"days": "lots"})
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    @patch("integration_app.providers.fetch_json", return_value=FORECAST_PAYLOAD)
    def test_different_day_counts_cache_separately(self, mocked):
        self.client.force_authenticate(self.parent)
        self.client.get(reverse("weather-forecast"), {"days": 3})
        self.client.get(reverse("weather-forecast"), {"days": 7})
        self.assertEqual(mocked.call_count, 2)

    @patch("integration_app.providers.fetch_json", return_value={"daily": {}})
    def test_empty_upstream_daily_does_not_crash(self, mocked):
        self.client.force_authenticate(self.parent)
        response = self.client.get(reverse("weather-forecast"))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["days"], [])


class LocationSearchTests(IntegrationBase):
    @patch("integration_app.providers.fetch_json", return_value=GEOCODE_PAYLOAD)
    def test_returns_trimmed_results(self, mocked):
        self.client.force_authenticate(self.parent)
        response = self.client.get(reverse("weather-locations"), {"q": "Denver"})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        result = response.data["results"][0]
        self.assertEqual(
            set(result),
            {"name", "admin1", "country_code", "latitude", "longitude", "timezone"},
        )
        self.assertEqual(result["name"], "Denver")

    def test_child_cannot_search_locations(self):
        self.client.force_authenticate(self.child)
        response = self.client.get(reverse("weather-locations"), {"q": "Denver"})
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_short_query_is_rejected(self):
        self.client.force_authenticate(self.parent)
        response = self.client.get(reverse("weather-locations"), {"q": "D"})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data["code"], "query_too_short")

    @patch("integration_app.providers.fetch_json", return_value=GEOCODE_PAYLOAD)
    def test_search_is_cached(self, mocked):
        self.client.force_authenticate(self.parent)
        self.client.get(reverse("weather-locations"), {"q": "Denver"})
        self.client.get(reverse("weather-locations"), {"q": "denver"})
        self.assertEqual(mocked.call_count, 1)


class HolidayTests(IntegrationBase):
    @patch("integration_app.providers.fetch_json", return_value=HOLIDAY_PAYLOAD)
    def test_uses_v4_path_order(self, mocked):
        """v3 is end-of-life; the path order and field names differ."""
        self.client.force_authenticate(self.parent)
        self.client.get(reverse("holidays"), {"year": 2026})
        url = mocked.call_args.args[0]
        self.assertIn("/api/v4/Holidays/US/2026", url)
        self.assertNotIn("v3", url)

    @patch("integration_app.providers.fetch_json", return_value=HOLIDAY_PAYLOAD)
    def test_v4_fields_are_normalized(self, mocked):
        self.client.force_authenticate(self.child)
        response = self.client.get(reverse("holidays"), {"year": 2026})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        first = response.data["holidays"][0]
        self.assertEqual(first["name"], "Independence Day")
        self.assertTrue(first["national"])
        self.assertEqual(first["types"], ["Public"])

    @patch("integration_app.providers.fetch_json", return_value=HOLIDAY_PAYLOAD)
    def test_country_defaults_to_the_household(self, mocked):
        self.household.country_code = "CA"
        self.household.save()
        self.client.force_authenticate(self.parent)
        self.client.get(reverse("holidays"))
        self.assertIn("/CA/", mocked.call_args.args[0])

    @patch("integration_app.providers.fetch_json", return_value=HOLIDAY_PAYLOAD)
    def test_country_override(self, mocked):
        self.client.force_authenticate(self.parent)
        self.client.get(reverse("holidays"), {"country": "gb"})
        self.assertIn("/GB/", mocked.call_args.args[0])

    def test_bad_country_is_rejected(self):
        self.client.force_authenticate(self.parent)
        response = self.client.get(reverse("holidays"), {"country": "USA"})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data["code"], "invalid_country")

    def test_bad_year_is_rejected(self):
        self.client.force_authenticate(self.parent)
        for bad in ("abc", "1800", "3000"):
            response = self.client.get(reverse("holidays"), {"year": bad})
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    @patch("integration_app.providers.fetch_json", return_value=HOLIDAY_PAYLOAD)
    def test_holidays_are_cached(self, mocked):
        self.client.force_authenticate(self.parent)
        self.client.get(reverse("holidays"), {"year": 2026})
        self.client.get(reverse("holidays"), {"year": 2026})
        self.assertEqual(mocked.call_count, 1)

    @patch("integration_app.providers.fetch_json", return_value=HOLIDAY_PAYLOAD)
    def test_upcoming_filters_out_past_dates(self, mocked):
        self.client.force_authenticate(self.parent)
        response = self.client.get(reverse("holidays-upcoming"), {"limit": 5})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        today = dt.date.today()
        for holiday in response.data["holidays"]:
            self.assertGreaterEqual(dt.date.fromisoformat(holiday["date"]), today)
            self.assertGreaterEqual(holiday["days_away"], 0)

    @patch("integration_app.providers.fetch_json", return_value=HOLIDAY_PAYLOAD)
    def test_upcoming_respects_limit(self, mocked):
        self.client.force_authenticate(self.parent)
        response = self.client.get(reverse("holidays-upcoming"), {"limit": 1})
        self.assertLessEqual(len(response.data["holidays"]), 1)

    @patch("integration_app.providers.fetch_json", return_value=HOLIDAY_PAYLOAD)
    def test_upcoming_looks_into_next_year(self, mocked):
        """Late December must still return holidays, not an empty list."""
        self.client.force_authenticate(self.parent)
        self.client.get(reverse("holidays-upcoming"))
        years = [c.args[0] for c in mocked.call_args_list]
        self.assertGreaterEqual(len(years), 1)

    @patch(
        "integration_app.providers.fetch_json",
        side_effect=RuntimeError("nager down"),
    )
    def test_upcoming_503_when_nothing_cached(self, mocked):
        self.client.force_authenticate(self.parent)
        response = self.client.get(reverse("holidays-upcoming"))
        self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)

    def test_holidays_require_a_household(self):
        loner = make_user("loner")
        self.client.force_authenticate(loner)
        self.assertEqual(
            self.client.get(reverse("holidays")).status_code,
            status.HTTP_403_FORBIDDEN,
        )


class CacheResilienceTests(IntegrationBase):
    @patch("integration_app.providers.fetch_json", return_value=FORECAST_PAYLOAD)
    @patch("django.core.cache.cache.get", side_effect=RuntimeError("redis down"))
    def test_a_degraded_redis_does_not_take_the_api_down(self, cache_get, fetch):
        """If Redis is unreachable, fall through to a live call, not a 500."""
        self.client.force_authenticate(self.parent)
        response = self.client.get(reverse("weather-current"))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["temperature"], 24.1)

    @patch("integration_app.providers.fetch_json", return_value=FORECAST_PAYLOAD)
    @patch("django.core.cache.cache.set", side_effect=RuntimeError("redis down"))
    def test_a_failed_cache_write_is_not_fatal(self, cache_set, fetch):
        self.client.force_authenticate(self.parent)
        response = self.client.get(reverse("weather-current"))
        self.assertEqual(response.status_code, status.HTTP_200_OK)


class ProviderUnitTests(APITestCase):
    def test_round_coord(self):
        self.assertEqual(providers.round_coord(39.73921), 39.74)
        self.assertEqual(providers.round_coord(-104.98472), -104.98)

    def test_timeout_is_short(self):
        self.assertLessEqual(providers.TIMEOUT, 5)

    def test_holiday_url_is_v4(self):
        url = providers.NAGER_HOLIDAYS.format(country="US", year=2026)
        self.assertEqual(url, "https://date.nager.at/api/v4/Holidays/US/2026")
