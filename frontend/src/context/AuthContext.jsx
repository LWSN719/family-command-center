import { createContext, useState, useEffect, useContext } from "react";
import * as authService from "../services/authService";

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    // Starts true so the app shows "Loading..." instead of the login page
    // while we check a saved token. Without this, a page refresh would flash
    // the login screen (or bounce a logged-in user back to it).
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        // StrictMode runs this effect twice in development. The flag makes the
        // first (discarded) run stop before it touches state, so the two runs
        // can't race and leave the wrong user in place.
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
                // The token is missing, expired or rejected: drop it.
                // Guarded by `cancelled` so StrictMode's discarded first run
                // can never throw away a token the live run is still using.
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
        // Save the token before setting the user: the next request's
        // interceptor reads it straight out of localStorage.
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

    return (
        <AuthContext.Provider
            value={{
                user,
                loading,
                login,
                register,
                logout,
                isAuthenticated: !!user,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => useContext(AuthContext);
