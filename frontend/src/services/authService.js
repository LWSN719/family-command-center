import api, { HOUSEHOLD_SESSION_KEY, TOKEN_KEY } from "./api";

/* -------------------------------------------------------------------------
 * Step 1 -- the household's front door
 * ---------------------------------------------------------------------- */

/**
 * Unlock the household with its username and password.
 *
 * Returns `{ household_session, household, profiles }`. Note what is NOT
 * in there: no user and no token. Nobody is signed in as anybody until a
 * profile's PIN is entered.
 */
export const loginHousehold = async (credentials) => {
    const response = await api.post("auth/login/", credentials);
    return response.data;
};

export const register = async (userData) => {
    const response = await api.post("auth/register/", userData);
    return response.data;
};

/* -------------------------------------------------------------------------
 * Step 2 -- the profile picker
 * ---------------------------------------------------------------------- */

/** Everyone in the household, as tiles: name, role, color, has_pin. */
export const getProfiles = async () => {
    const response = await api.get("auth/profiles/");
    return response.data;
};

/** Exchange a four-digit PIN for that profile's own token. */
export const selectProfile = async (profileId, pin) => {
    const response = await api.post(`auth/profiles/${profileId}/select/`, {
        pin,
    });
    return response.data;
};

/**
 * Give a profile its first PIN.
 *
 * The carry-over path for accounts that existed before profile switching.
 * A parent profile must also send the household `password`.
 */
export const setProfilePin = async (profileId, { pin, password }) => {
    const response = await api.post(`auth/profiles/${profileId}/set-pin/`, {
        pin,
        ...(password ? { password } : {}),
    });
    return response.data;
};

/* -------------------------------------------------------------------------
 * The active profile
 * ---------------------------------------------------------------------- */

export const getCurrentUser = async () => {
    const response = await api.get("auth/me/");
    return response.data;
};

/**
 * Change the active profile's own details.
 *
 * There is no id in the path: /api/auth/me/ resolves to request.user, so
 * this endpoint can only ever reach the caller's own account. The server
 * decides what is writable -- UserSerializer marks username, role,
 * household, xp_total and xp_balance read-only, and DRF drops a read-only
 * key from the payload rather than failing, so sending one changes
 * nothing.
 *
 * In practice that leaves first_name, last_name, email and avatar_color.
 * Returns the refreshed profile as the API now holds it.
 */
export const updateCurrentUser = async (changes) => {
    const response = await api.patch("auth/me/", changes);
    return response.data;
};

/**
 * Leave this profile but stay in the household.
 *
 * The backend revokes the profile's token and returns the picker. The
 * household session is deliberately left alive -- that is the whole
 * difference between switching and signing out.
 */
export const switchProfile = async () => {
    try {
        const response = await api.post("auth/switch-profile/");
        return response.data;
    } finally {
        localStorage.removeItem(TOKEN_KEY);
    }
};

/** Sign out completely: the profile token and the household session both. */
export const logout = async () => {
    try {
        await api.post("auth/logout/");
    } catch {
        // Ignored: the credentials are discarded locally either way.
    } finally {
        clearToken();
        clearHouseholdSession();
    }
};

/* -------------------------------------------------------------------------
 * Credential storage
 * ---------------------------------------------------------------------- */

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token) => localStorage.setItem(TOKEN_KEY, token);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

export const getHouseholdSession = () =>
    localStorage.getItem(HOUSEHOLD_SESSION_KEY);
export const setHouseholdSession = (key) =>
    localStorage.setItem(HOUSEHOLD_SESSION_KEY, key);
export const clearHouseholdSession = () =>
    localStorage.removeItem(HOUSEHOLD_SESSION_KEY);
