import { Moon, Sun } from "lucide-react";

import { useTheme } from "../context/themeContext.js";

/**
 * Light or dark, one tap.
 *
 * The icon shows what you would GET, not what you are looking at -- a
 * moon while the app is light. That is the convention every phone uses
 * and the one people reach for without reading the label.
 *
 * `aria-pressed` rather than a plain button: a screen reader should be
 * able to tell that dark mode is currently on, not just that there is a
 * button here that mentions it.
 */
export default function ThemeToggle({ className = "btn btn-ghost btn-icon" }) {
    const { theme, toggleTheme } = useTheme();
    const goingDark = theme !== "dark";
    const label = goingDark ? "Switch to dark mode" : "Switch to light mode";

    return (
        <button
            className={className}
            type="button"
            onClick={toggleTheme}
            aria-label={label}
            aria-pressed={theme === "dark"}
            title={label}
        >
            {goingDark ? <Moon /> : <Sun />}
        </button>
    );
}
