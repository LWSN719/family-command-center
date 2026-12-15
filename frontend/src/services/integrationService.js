import api from "./api";

export const getCurrentWeather = async () => {
    const response = await api.get("weather/current/");
    return response.data;
};

export const getWeatherForecast = async (days = 7) => {
    const response = await api.get("weather/forecast/", {
        params: { days },
    });
    return response.data;
};

export const searchLocations = async (query) => {
    const response = await api.get("weather/locations/", {
        params: { q: query },
    });
    return response.data;
};

export const getHolidays = async (year) => {
    const response = await api.get("holidays/", {
        params: { year },
    });
    return response.data;
};

export const getUpcomingHolidays = async (limit = 5) => {
    const response = await api.get("holidays/upcoming/", {
        params: { limit },
    });
    return response.data;
};