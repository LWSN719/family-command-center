/*
 * The three stages of signing in.
 *
 * Kept out of AuthContext.jsx so that file exports only components, which
 * is what React Fast Refresh needs to reload the provider without losing
 * state.
 *
 *   SIGNED_OUT  no household session   -> /login
 *   PICKING     household unlocked,    -> /profiles
 *               nobody chosen yet
 *   ACTIVE      a profile's PIN was    -> the app
 *               accepted
 */
export const STAGE = {
    SIGNED_OUT: "signed-out",
    PICKING: "picking",
    ACTIVE: "active",
};
