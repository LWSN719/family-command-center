import { createContext, useState, useEffect, useContext } from "react";
import * as authService from "../services/authService";

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        // StrictMode mounts twice in dev; the discarded run must not set state.
        let cancelled = false;

        const loadUser = async () => {
            if (!authService.getToken()) {
                if (!cancelled) {
                    setLoading(false);
                }
                return;
            }

            try {
                const data = await authService.getCurrentUser();
                if (!cancelled) {
                    setUser(data);
                }
            } catch {
                if (!cancelled) {
                    authService.clearToken();
                    setUser(null);
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        loadUser();

        return () => {
            cancelled = true;
        };
    }, []);

    const login = async (credentials) => {
        const data = await authService.login(credentials);
        authService.setToken(data.token);
        setUser(data.user);
        return data;
    };

    const register = async (userData) => {
        const data = await authService.register(userData);
        authService.setToken(data.token);
        setUser(data.user);
        return data;
    };

    const logout = async () => {
        await authService.logout();
        setUser(null);
    };

    const refreshUser = async () => {
        const data = await authService.getCurrentUser();
        setUser(data);
        return data;
    };

    return (
        <AuthContext.Provider
            value={{
                user,
                loading,
                login,
                register,
                logout,
                refreshUser,
                isAuthenticated: !!user,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => useContext(AuthContext);
