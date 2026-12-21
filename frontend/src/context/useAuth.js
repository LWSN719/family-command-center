/*
 * The auth context object, and the hook that reads it.
 *
 * Kept out of AuthContext.jsx for the same reason as authStage.js: React
 * Fast Refresh can only hot-reload a module whose exports are all
 * components. A hook exported beside the provider breaks that, and every
 * edit then remounts AuthProvider and drops the signed-in state.
 *
 * AuthProvider imports AuthContext from here. Everything else imports
 * useAuth. Nothing imports both.
 */
import { createContext, useContext } from "react";

export const AuthContext = createContext(null);

/** The auth state and actions. Must be called inside <AuthProvider>. */
export const useAuth = () => useContext(AuthContext);
