import axios from "axios";

export const TOKEN_KEY = "token";
export const HOUSEHOLD_SESSION_KEY = "household_session";

const api = axios.create({
    baseURL: import.meta.env.VITE_API_BASE_URL || "/api/",
    headers: {
        "Content-Type": "application/json",
    },
});

/*
 * Two credentials travel on a request, and they mean different things.
 *
 *   Authorization: Token <...>     who is using the app right now -- the
 *                                  ACTIVE PROFILE. Every permission the
 *                                  backend checks is decided from this.
 *   X-Household-Session: <...>     only that the household's password was
 *                                  entered. It lists profiles and lets
 *                                  someone try a PIN, and nothing else.
 *
 * Keeping them apart is the point of the design: while a child is signed
 * in, the browser holds a child's token and nothing more. There is no
 * parent credential sitting in localStorage for anyone to pick up.
 */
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
