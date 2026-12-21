import { useCallback, useEffect, useState } from "react";

import * as authService from "../services/authService";
import { AuthContext } from "./useAuth";
import { STAGE } from "./authStage";

/*
 * Sign-in has two stages, and this context tracks both.
 *
 *   SIGNED_OUT  no household session   -> /login
 *   PICKING     household unlocked,    -> /profiles
 *               nobody chosen yet
 *   ACTIVE      a profile's PIN was    -> the app
 *               accepted
 *
 * The two credentials are stored separately in localStorage and cleared at
 * different times. Switching profiles drops the profile token and keeps the
 * household session; signing out drops both.
 *
 * STAGE lives in ./authStage and AuthContext/useAuth in ./useAuth, so this
 * file exports only components and Fast Refresh keeps the state on edit.
 */
export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [profiles, setProfiles] = useState([]);
    const [household, setHousehold] = useState(null);
    const [hasHouseholdSession, setHasHouseholdSession] = useState(
        () => !!authService.getHouseholdSession()
    );
    const [loading, setLoading] = useState(true);

    /* These two are plain functions on purpose: they only call setters,
       which React guarantees are stable, so nothing downstream needs them
       memoized. refreshProfiles below IS memoized, because ProfileSelect
       depends on its identity in an effect. */
    const applyPicker = (data) => {
        setProfiles(data?.profiles ?? []);
        setHousehold(data?.household ?? null);
    };

    const dropHouseholdSession = () => {
        authService.clearHouseholdSession();
        setHasHouseholdSession(false);
        setProfiles([]);
        setHousehold(null);
    };

    const refreshProfiles = useCallback(async () => {
        try {
            const data = await authService.getProfiles();
            setProfiles(data?.profiles ?? []);
            setHousehold(data?.household ?? null);
            return data;
        } catch (error) {
            // A 401 here means the household session is gone -- expired,
            // or signed out on another device. Drop it, so the route guard
            // sends them to the login screen instead of leaving them on an
            // empty picker.
            if (error.response?.status === 401) {
                authService.clearHouseholdSession();
                setHasHouseholdSession(false);
                setProfiles([]);
                setHousehold(null);
            }
            throw error;
        }
    }, []);

    // Restore whichever stage this browser was left in.
    useEffect(() => {
        // StrictMode mounts twice in dev; the discarded run must not set state.
        let cancelled = false;

        const restore = async () => {
            if (authService.getToken()) {
                try {
                    const data = await authService.getCurrentUser();
                    if (!cancelled) {
                        setUser(data);
                        setLoading(false);
                    }
                    return;
                } catch {
                    // A dead token falls through to the picker, which may
                    // still be reachable on the household session.
                    authService.clearToken();
                }
            }

            if (authService.getHouseholdSession()) {
                try {
                    const data = await authService.getProfiles();
                    if (!cancelled) {
                        setProfiles(data?.profiles ?? []);
                        setHousehold(data?.household ?? null);
                        setHasHouseholdSession(true);
                    }
                } catch {
                    if (!cancelled) {
                        authService.clearHouseholdSession();
                        setHasHouseholdSession(false);
                        setProfiles([]);
                        setHousehold(null);
                    }
                }
            }

            if (!cancelled) {
                setUser(null);
                setLoading(false);
            }
        };

        restore();

        return () => {
            cancelled = true;
        };
        // Runs once: this is "what state was this browser left in?", and
        // the answer only ever comes from localStorage.
    }, []);

    /** Step 1: unlock the household. Leaves the app on the picker. */
    const loginHousehold = async (credentials) => {
        const data = await authService.loginHousehold(credentials);
        authService.setHouseholdSession(data.household_session);
        setHasHouseholdSession(true);
        applyPicker(data);
        return data;
    };

    /** Step 2: a PIN opens one profile and the app proper. */
    const selectProfile = async (profileId, pin) => {
        const data = await authService.selectProfile(profileId, pin);
        authService.setToken(data.token);
        setUser(data.user);
        return data;
    };

    const setProfilePin = async (profileId, credentials) => {
        const data = await authService.setProfilePin(profileId, credentials);
        await refreshProfiles();
        return data;
    };

    /**
     * Registering creates the household's first parent, who is signed
     * straight in: there is nothing yet for a picker to show.
     */
    const register = async (userData) => {
        const data = await authService.register(userData);
        authService.setToken(data.token);
        if (data.household_session) {
            authService.setHouseholdSession(data.household_session);
            setHasHouseholdSession(true);
        }
        setUser(data.user);
        return data;
    };

    /** Back to the picker, still inside the household. */
    const switchProfile = async () => {
        try {
            const data = await authService.switchProfile();
            applyPicker(data);
        } catch {
            // Even if the call fails the local token is already gone, so
            // fall back to re-reading the picker on the next render.
        } finally {
            setUser(null);
        }
    };

    /** Out of the household altogether. */
    const logout = async () => {
        await authService.logout();
        setUser(null);
        dropHouseholdSession();
    };

    const refreshUser = async () => {
        const data = await authService.getCurrentUser();
        setUser(data);
        return data;
    };

    /**
     * Change the active profile's own details.
     *
     * PATCH /api/auth/me/ acts on request.user and takes no id, so this
     * cannot be aimed at anyone else. UserSerializer keeps username,
     * role, household and both XP figures read-only, so it cannot
     * escalate a role or invent XP either -- the worst a malicious body
     * achieves is changing the caller's own name.
     *
     * The response is the refreshed profile, so storing it here updates
     * the sidebar, the roster and every other reader at once. No new
     * sign-in, and neither credential is touched.
     */
    const updateAccount = async (changes) => {
        const data = await authService.updateCurrentUser(changes);
        setUser(data);
        return data;
    };

    const stage = user
        ? STAGE.ACTIVE
        : hasHouseholdSession
          ? STAGE.PICKING
          : STAGE.SIGNED_OUT;

    return (
        <AuthContext.Provider
            value={{
                user,
                profiles,
                household,
                loading,
                stage,
                hasHouseholdSession,
                loginHousehold,
                selectProfile,
                setProfilePin,
                refreshProfiles,
                register,
                switchProfile,
                logout,
                refreshUser,
                updateAccount,
                // True only with a profile unlocked. Household access alone
                // is not "authenticated" anywhere in the app.
                isAuthenticated: !!user,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
};
