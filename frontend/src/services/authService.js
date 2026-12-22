import api, { HOUSEHOLD_SESSION_KEY, TOKEN_KEY } from "./api";

export async function loginHousehold(credentials) {
    const response = await api.post("auth/login/", credentials);
    return response.data;
}

export async function register(userData) {
    const response = await api.post("auth/register/", userData);
    return response.data;
}

export async function getProfiles() {
    const response = await api.get("auth/profiles/");
    return response.data;
}

export async function selectProfile(profileId, pin) {
    const response = await api.post(
        `auth/profiles/${profileId}/select/`,
        { pin: pin }
    );

    return response.data;
}

export async function setProfilePin(profileId, { pin, password }) {
    const data = {
        pin: pin,
    };

    if (password) {
        data.password = password;
    }

    const response = await api.post(
        `auth/profiles/${profileId}/set-pin/`,
        data
    );

    return response.data;
}

export async function getCurrentUser() {
    const response = await api.get("auth/me/");
    return response.data;
}

export async function updateCurrentUser(changes) {
    const response = await api.patch("auth/me/", changes);
    return response.data;
}

export async function switchProfile() {
    try {
        const response = await api.post("auth/switch-profile/");
        return response.data;
    } finally {
        clearToken();
    }
}

export async function logout() {
    try {
        await api.post("auth/logout/");
    } catch {
        // Clear local credentials even if the request fails.
    } finally {
        clearToken();
        clearHouseholdSession();
    }
}

export function getToken() {
    return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
    return localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
    return localStorage.removeItem(TOKEN_KEY);
}

export function getHouseholdSession() {
    return localStorage.getItem(HOUSEHOLD_SESSION_KEY);
}

export function setHouseholdSession(key) {
    return localStorage.setItem(HOUSEHOLD_SESSION_KEY, key);
}

export function clearHouseholdSession() {
    return localStorage.removeItem(HOUSEHOLD_SESSION_KEY);
}