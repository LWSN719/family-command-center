import axios from "axios";

export const TOKEN_KEY = "token";
export const HOUSEHOLD_SESSION_KEY = "household_session";

const api = axios.create({
    baseURL: import.meta.env.VITE_API_BASE_URL || "/api/",
    headers: {
        "Content-Type": "application/json",
    },
});

api.interceptors.request.use((config) => {
    const token = localStorage.getItem(TOKEN_KEY);
    const householdSession = localStorage.getItem(HOUSEHOLD_SESSION_KEY);

    if (token) {
        config.headers.Authorization = `Token ${token}`;
    }

    if (householdSession) {
        config.headers["X-Household-Session"] = householdSession;
    }

    return config;
});

export default api;