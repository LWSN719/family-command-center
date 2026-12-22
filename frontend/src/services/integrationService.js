import api from "./api";

export async function getCurrentWeather() {
    const response = await api.get("weather/current/");
    return response.data;
}

export async function getWeatherForecast(days = 7) {
    const response = await api.get("weather/forecast/", {
        params: {
            days: days,
        },
    });

    return response.data;
}

export async function searchLocations(query) {
    const response = await api.get("weather/locations/", {
        params: {
            q: query,
        },
    });

    return response.data;
}

export async function getHolidays(year) {
    const response = await api.get("holidays/", {
        params: {
            year: year,
        },
    });

    return response.data;
}

export async function getUpcomingHolidays(limit = 5) {
    const response = await api.get("holidays/upcoming/", {
        params: {
            limit: limit,
        },
    });

    return response.data;
}