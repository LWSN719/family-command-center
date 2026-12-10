from django.urls import path

from .views import (
    CurrentWeather,
    Holidays,
    UpcomingHolidays,
    WeatherForecast,
    WeatherLocations,
)

urlpatterns = [
    path("weather/current/", CurrentWeather.as_view(), name="weather-current"),
    path("weather/forecast/", WeatherForecast.as_view(), name="weather-forecast"),
    path("weather/locations/", WeatherLocations.as_view(), name="weather-locations"),
    # Must precede the year route so "upcoming" is not read as a year.
    path("holidays/upcoming/", UpcomingHolidays.as_view(), name="holidays-upcoming"),
    path("holidays/", Holidays.as_view(), name="holidays"),
]
