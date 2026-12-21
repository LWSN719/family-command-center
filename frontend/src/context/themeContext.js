/*
 * The theme context object, and the hook that reads it.
 *
 * Split from ThemeContext.jsx for the same reason as useAuth.js: React
 * Fast Refresh only hot-reloads a module whose exports are all
 * components, and a hook exported beside the provider would remount the
 * provider on every edit.
 */
import { createContext, useContext } from "react";

export const ThemeContext = createContext(null);

/** Where the explicit choice is kept. Absent means "follow the device". */
export const THEME_KEY = "fcc-theme";

/** What the user chose. "system" is the default and follows the device. */
export const PREFERENCE = {
    SYSTEM: "system",
    LIGHT: "light",
    DARK: "dark",
};

/** { theme, preference, setPreference, toggleTheme }. */
export const useTheme = () => useContext(ThemeContext);
