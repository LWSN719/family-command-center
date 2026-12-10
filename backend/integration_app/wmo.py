"""WMO weather code -> text and icon.

Resolved server-side so the frontend never ships a lookup table.
"""

WMO_CODES = {
    0: ("Clear sky", "sun"),
    1: ("Mainly clear", "sun-dim"),
    2: ("Partly cloudy", "cloud-sun"),
    3: ("Overcast", "cloud"),
    45: ("Fog", "cloud-fog"),
    48: ("Depositing rime fog", "cloud-fog"),
    51: ("Light drizzle", "cloud-drizzle"),
    53: ("Moderate drizzle", "cloud-drizzle"),
    55: ("Dense drizzle", "cloud-drizzle"),
    56: ("Light freezing drizzle", "cloud-hail"),
    57: ("Dense freezing drizzle", "cloud-hail"),
    61: ("Slight rain", "cloud-rain"),
    63: ("Moderate rain", "cloud-rain"),
    65: ("Heavy rain", "cloud-rain-heavy"),
    66: ("Light freezing rain", "cloud-hail"),
    67: ("Heavy freezing rain", "cloud-hail"),
    71: ("Slight snow", "cloud-snow"),
    73: ("Moderate snow", "cloud-snow"),
    75: ("Heavy snow", "cloud-snow"),
    77: ("Snow grains", "cloud-snow"),
    80: ("Slight rain showers", "cloud-sun-rain"),
    81: ("Moderate rain showers", "cloud-rain"),
    82: ("Violent rain showers", "cloud-rain-heavy"),
    85: ("Slight snow showers", "cloud-snow"),
    86: ("Heavy snow showers", "cloud-snow"),
    95: ("Thunderstorm", "cloud-lightning"),
    96: ("Thunderstorm with slight hail", "cloud-lightning"),
    99: ("Thunderstorm with heavy hail", "cloud-lightning"),
}

UNKNOWN = ("Unknown", "circle-help")


def describe(code):
    """(condition, icon) for a WMO code; never raises on an unknown code."""
    try:
        return WMO_CODES.get(int(code), UNKNOWN)
    except (TypeError, ValueError):
        return UNKNOWN
