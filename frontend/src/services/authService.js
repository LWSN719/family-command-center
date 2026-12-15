import api from "./api";

export const login = async (credentials) => {
    const response = await api.post("auth/login/", credentials);
    return response.data;
};

export const register = async (userData) => {
    const response = await api.post("auth/register/", userData);
    return response.data;
};

// Django's URLs all end in a slash. Leaving it off makes Django answer with a
// 301 redirect instead of the data we asked for.
export const getCurrentUser = async () => {
    const response = await api.get("auth/me/");
    return response.data;
};

// Ask the backend to delete the token, then forget it locally. If the call
// fails (expired token, server down) we still clear local state, so the user
// is never stuck in a half-logged-in page.
export const logout = async () => {
    try {
        await api.post("auth/logout/");
    } catch {
        // Nothing to do: the token is being thrown away either way.
    } finally {
        localStorage.removeItem("token");
    }
};

// Used on startup to decide whether it is worth asking the backend who we are.
export const getToken = () => localStorage.getItem("token");

export const setToken = (token) => localStorage.setItem("token", token);

export const clearToken = () => localStorage.removeItem("token");
