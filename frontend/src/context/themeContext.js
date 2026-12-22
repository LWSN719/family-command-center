import { createContext, useContext } from "react";

export const ThemeContext = createContext(null);

export const THEME_KEY = "fcc-theme";

export const PREFERENCE = {
    SYSTEM: "system",
    LIGHT: "light",
    DARK: "dark",
};

export function useTheme() {
    return useContext(ThemeContext);
}