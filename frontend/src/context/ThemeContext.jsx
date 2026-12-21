import { useCallback, useEffect, useMemo, useState } from "react";

import { PREFERENCE, THEME_KEY, ThemeContext } from "./themeContext.js";

const QUERY = "(prefers-color-scheme: dark)";

function systemTheme() {
    if (typeof window === "undefined" || !window.matchMedia) return "light";
    return window.matchMedia(QUERY).matches ? "dark" : "light";
}

function storedPreference() {
    try {
        const saved = localStorage.getItem(THEME_KEY);
        return saved === PREFERENCE.LIGHT || saved === PREFERENCE.DARK
            ? saved
            : PREFERENCE.SYSTEM;
    } catch {
        // Private browsing, or storage turned off. Follow the device.
        return PREFERENCE.SYSTEM;
    }
}

/**
 * Light and dark, for the whole application.
 *
 * There is only one mechanism here, and the stylesheets already rely on
 * it: `data-theme` on <html> sets `color-scheme`, and every token in
 * tokens.css is a `light-dark()` pair that resolves from it. So flipping
 * one attribute repaints the entire app in one frame -- no class sweep,
 * no duplicated stylesheet, nothing for a page to remember to support.
 *
 * Three states, not two. "system" is a real choice and the default: a
 * household whose phones go dark at sunset should not have to come here
 * and do it again. Picking light or dark explicitly pins it and is what
 * gets written to localStorage; "system" is stored as the absence of a
 * value, so clearing site data genuinely resets to the device.
 *
 * The first paint is handled by a small inline script in index.html --
 * see the comment there. By the time React mounts, <html> is already
 * correct, and this effect only keeps it that way.
 */
export function ThemeProvider({ children }) {
    const [preference, setPreference] = useState(storedPreference);
    const [system, setSystem] = useState(systemTheme);

    // Follow the device while the preference is "system".
    useEffect(() => {
        if (!window.matchMedia) return undefined;

        const media = window.matchMedia(QUERY);
        const onChange = (event) => setSystem(event.matches ? "dark" : "light");

        media.addEventListener("change", onChange);
        return () => media.removeEventListener("change", onChange);
    }, []);

    const theme = preference === PREFERENCE.SYSTEM ? system : preference;

    useEffect(() => {
        const root = document.documentElement;
        root.dataset.theme = theme;

        /* The browser chrome around the page -- the address bar on a
           phone, the title bar of an installed window -- is not ours to
           paint with CSS, so it is kept in step by hand. Without this the
           app is charcoal and the bar above it is still white. */
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) {
            meta.setAttribute(
                "content",
                theme === "dark" ? "#161719" : "#f2f3f5"
            );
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
            // Nothing to do: the theme still applies for this session.
        }
    }, [preference]);

    /* Toggling from "system" pins the opposite of what is on screen,
       which is what someone reaching for the button means: they can see
       the current theme and want the other one. */
    const toggleTheme = useCallback(() => {
        setPreference(theme === "dark" ? PREFERENCE.LIGHT : PREFERENCE.DARK);
    }, [theme]);

    const value = useMemo(
        () => ({ theme, preference, setPreference, toggleTheme }),
        [theme, preference, toggleTheme]
    );

    return (
        <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
    );
}
