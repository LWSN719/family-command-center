import api from "./api";

export const login = async (credentials) => {
    const response = await api.post("auth/login/", credentials);
    return response.data;
};

export const register = async (userData) => {
    const response = await api.post("auth/register/", userData);
    return response.data;
};

export const getCurrentUser = async () => {
    const response = await api.get("auth/me/");
    return response.data;
};

export const logout = async () => {
    try {
        await api.post("auth/logout/");
    } catch {
        // Ignored: the token is discarded either way.
    } finally {
        localStorage.removeItem("token");
    }
};

export const getToken = () => localStorage.getItem("token");

export const setToken = (token) => localStorage.setItem("token", token);

export const clearToken = () => localStorage.removeItem("token");
