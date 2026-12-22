import { useCallback, useEffect, useState } from "react";

import * as authService from "../services/authService";
import { AuthContext } from "./useAuth";
import { STAGE } from "./authStage";

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [profiles, setProfiles] = useState([]);
    const [household, setHousehold] = useState(null);
    const [loading, setLoading] = useState(true);

    const [hasHouseholdSession, setHasHouseholdSession] = useState(
        () => Boolean(authService.getHouseholdSession())
    );

    function applyPicker(data) {
        setProfiles(data?.profiles ?? []);
        setHousehold(data?.household ?? null);
    }

    function dropHouseholdSession() {
        authService.clearHouseholdSession();
        setHasHouseholdSession(false);
        setProfiles([]);
        setHousehold(null);
    }

    const refreshProfiles = useCallback(async function () {
        try {
            const data = await authService.getProfiles();

            setProfiles(data.profiles || []);
            setHousehold(data.household || null);

            return data;
        } catch (error) {
            if (error.response && error.response.status === 401) {
                authService.clearHouseholdSession();
                setHasHouseholdSession(false);
                setProfiles([]);
                setHousehold(null);
            }

            throw error;
        }
    }, []);

    useEffect(() => {
        let cancelled = false;

        async function restoreSession() {
            if (authService.getToken()) {
                try {
                    const data = await authService.getCurrentUser();

                    if (!cancelled) {
                        setUser(data);
                        setLoading(false);
                    }

                    return;
                } catch {
                    if (cancelled) {
                        return;
                    }

                    authService.clearToken();
                }
            }

            if (authService.getHouseholdSession()) {
                try {
                    const data = await authService.getProfiles();

                    if (!cancelled) {
                        setProfiles(data.profiles || []);
                        setHousehold(data.household || null);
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
        }

        restoreSession();

        return () => {
            cancelled = true;
        };
    }, []);

    async function loginHousehold(credentials) {
        const data = await authService.loginHousehold(credentials);

        authService.setHouseholdSession(data.household_session);
        setHasHouseholdSession(true);

        applyPicker(data);

        return data;
    }

    async function selectProfile(profileId, pin) {
        const data = await authService.selectProfile(profileId, pin);

        authService.setToken(data.token);
        setUser(data.user);

        return data;
    }

    async function setProfilePin(profileId, credentials) {
        const data = await authService.setProfilePin(
            profileId,
            credentials
        );

        await refreshProfiles();

        return data;
    }

    async function register(userData) {
        const data = await authService.register(userData);

        authService.setToken(data.token);

        if (data.household_session) {
            authService.setHouseholdSession(data.household_session);
            setHasHouseholdSession(true);
        }

        setUser(data.user);

        return data;
    }

    async function switchProfile() {
        try {
            const data = await authService.switchProfile();
            applyPicker(data);
        } catch {
            // The profile token has already been cleared.
        } finally {
            setUser(null);
        }
    }

    async function logout() {
        await authService.logout();

        setUser(null);
        dropHouseholdSession();
    }

    async function refreshUser() {
        const data = await authService.getCurrentUser();

        setUser(data);

        return data;
    }

    async function updateAccount(changes) {
        const data = await authService.updateCurrentUser(changes);

        setUser(data);

        return data;
    }

    let stage = STAGE.SIGNED_OUT;

    if (user) {
        stage = STAGE.ACTIVE;
    } else if (hasHouseholdSession) {
        stage = STAGE.PICKING;
    }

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
                isAuthenticated: Boolean(user),
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}