import { useEffect, useState } from "react";

import { PREFERENCE, THEME_KEY, ThemeContext } from "./themeContext.js";

const QUERY = "(prefers-color-scheme: dark)";

function systemTheme() {
    if (typeof window === "undefined" || !window.matchMedia) {
        return "light";
    }

    if (window.matchMedia(QUERY).matches) {
        return "dark";
    }

    return "light";
}

function storedPreference() {
    try {
        const saved = localStorage.getItem(THEME_KEY);

        if (saved === PREFERENCE.LIGHT || saved === PREFERENCE.DARK) {
            return saved;
        }

        return PREFERENCE.SYSTEM;
    } catch {
        return PREFERENCE.SYSTEM;
    }
}

export function ThemeProvider({ children }) {
    const [preference, setPreference] = useState(storedPreference);
    const [system, setSystem] = useState(systemTheme);

    let theme = preference;

    if (preference === PREFERENCE.SYSTEM) {
        theme = system;
    }

    useEffect(() => {
        if (!window.matchMedia) {
            return;
        }

        const media = window.matchMedia(QUERY);

        function handleChange(event) {
            if (event.matches) {
                setSystem("dark");
            } else {
                setSystem("light");
            }
        }

        media.addEventListener("change", handleChange);

        return () => {
            media.removeEventListener("change", handleChange);
        };
    }, []);

    useEffect(() => {
        document.documentElement.dataset.theme = theme;

        const meta = document.querySelector('meta[name="theme-color"]');

        if (meta) {
            if (theme === "dark") {
                meta.setAttribute("content", "#161719");
            } else {
                meta.setAttribute("content", "#f2f3f5");
            }
        }
    }, [theme]);

    useEffect(() => {
        try {
            if (preference === PREFERENCE.SYSTEM) {
                localStorage.removeItem(THEME_KEY);
            } else {
                localStorage.setItem(THEME_KEY, preference);
            }
        } catch {
            // The theme can still work without localStorage.
        }
    }, [preference]);

    function toggleTheme() {
        if (theme === "dark") {
            setPreference(PREFERENCE.LIGHT);
        } else {
            setPreference(PREFERENCE.DARK);
        }
    }

    return (
        <ThemeContext.Provider
            value={{
                theme,
                preference,
                setPreference,
                toggleTheme,
            }}
        >
            {children}
        </ThemeContext.Provider>
    );
}