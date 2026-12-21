import { useNavigate } from "react-router-dom";
import { LogOut } from "lucide-react";

import AppShell from "../layouts/AppShell.jsx";
import { useAuth } from "../context/useAuth";
import { displayName, initialsFor, roleLabel } from "../utils/profile";
import { formatDayLong } from "../utils/dates";

/**
 * The frame every signed-in page sits in.
 *
 * AppShell draws the chrome; this supplies the parts that are identical on
 * every page -- who is signed in, the date, switching profile, signing out
 * -- and the page header, so a new surface cannot drift into a header of
 * its own invention. Pages pass what is actually theirs: the eyebrow, the
 * title, the actions on the right, and any nav badge counts.
 *
 * Signing out drops both credentials; switching profile drops only the
 * profile token and returns to the picker with the household still
 * unlocked. The difference is the whole point of the auth design, so both
 * live here rather than being re-implemented per page.
 */
export default function PageShell({
    eyebrow,
    title,
    actions = null,
    counts = {},
    level,
    progress = 0,
    children,
}) {
    const { user, logout, switchProfile } = useAuth();
    const navigate = useNavigate();

    const handleSwitchProfile = async () => {
        await switchProfile();
        navigate("/profiles", { replace: true });
    };

    const handleSignOut = async () => {
        await logout();
        navigate("/login", { replace: true });
    };

    return (
        <AppShell
            household={user.household?.name ?? "Our Household"}
            member={{
                name: displayName(user),
                initials: initialsFor(user),
                color: user.avatar_color,
                meta: roleLabel(user),
                level,
                progress,
            }}
            counts={counts}
            today={formatDayLong(new Date())}
            onSwitchProfile={handleSwitchProfile}
            topbarActions={
                <button
                    className="btn btn-ghost btn-icon"
                    onClick={handleSignOut}
                    aria-label="Sign out of the household"
                    title="Sign out of the household"
                >
                    <LogOut />
                </button>
            }
        >
            <header className="deck-head">
                <div>
                    {eyebrow && (
                        <span className="deck-eyebrow">{eyebrow}</span>
                    )}
                    <h1 className="deck-title">{title}</h1>
                </div>

                {actions}
            </header>

            {children}
        </AppShell>
    );
}
