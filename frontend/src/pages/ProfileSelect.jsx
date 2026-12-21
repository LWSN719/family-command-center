import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Lock, LogOut, Plus, ShieldAlert } from "lucide-react";

import BrandMark from "../components/BrandMark.jsx";
import PinModal from "../components/profiles/PinModal.jsx";
import { useAuth } from "../context/useAuth";
import {
    displayName,
    formatCountdown,
    initialsFor,
    roleLabel,
} from "../utils/profile";

/**
 * Who is using the app? -- the screen between the household login and the
 * dashboard.
 *
 * It is reachable on the household session alone, so it shows only names,
 * roles and colors. Nothing about anybody's XP, missions or email is loaded
 * until a PIN has been accepted and the API starts answering as that
 * profile.
 */
export default function ProfileSelect() {
    const {
        profiles,
        household,
        selectProfile,
        setProfilePin,
        refreshProfiles,
        logout,
    } = useAuth();
    const navigate = useNavigate();

    const [active, setActive] = useState(null); // the profile being unlocked
    const [mode, setMode] = useState("enter");
    const [error, setError] = useState("");
    const [lockedFor, setLockedFor] = useState(0);
    const [busy, setBusy] = useState(false);
    // Shown instead of the keypad when a tile cannot be opened from here.
    const [blocked, setBlocked] = useState("");

    // Re-read the picker on mount: a PIN set or reset elsewhere in the
    // house should show up without a reload.
    useEffect(() => {
        refreshProfiles().catch(() => {
            /* The route guard sends us back to /login if the session died. */
        });
    }, [refreshProfiles]);

    // Tick a lockout down so the modal's countdown is honest and the tile
    // re-opens by itself when the backend will accept a PIN again.
    useEffect(() => {
        if (lockedFor <= 0) return undefined;
        const timer = setInterval(
            () => setLockedFor((seconds) => Math.max(0, seconds - 1)),
            1000
        );
        return () => clearInterval(timer);
    }, [lockedFor]);

    const open = (profile) => {
        setBlocked("");

        // A child's first PIN is set by a signed-in parent, never from
        // here -- reaching this screen only means the household password
        // was typed at some point, possibly by someone long gone. The API
        // enforces this; the UI just doesn't offer a dead end.
        if (!profile.has_pin && profile.role !== "parent") {
            setBlocked(
                `${displayName(profile)} does not have a PIN yet. A parent ` +
                    "can set one from the household list on the dashboard."
            );
            return;
        }

        setActive(profile);
        setMode(profile.has_pin ? "enter" : "set");
        setError("");
        setLockedFor(profile.locked_for_seconds ?? 0);
    };

    const close = useCallback(() => {
        setActive(null);
        setError("");
        setLockedFor(0);
    }, []);

    const readError = (err, fallback) => {
        const data = err.response?.data;
        if (!data) return fallback;
        if (typeof data.detail === "string") return data.detail;
        // DRF field errors, e.g. { pin: ["PIN must be exactly 4 digits."] }
        const field = Object.values(data).find(Array.isArray);
        return field?.[0] ?? fallback;
    };

    const handleSubmit = async ({ pin, password }) => {
        setBusy(true);
        setError("");

        try {
            if (mode === "set") {
                await setProfilePin(active.id, { pin, password });
                // The PIN is live now, so unlock straight through rather
                // than making them type it again.
                await selectProfile(active.id, pin);
            } else {
                await selectProfile(active.id, pin);
            }
            navigate("/dashboard", { replace: true });
        } catch (err) {
            const data = err.response?.data ?? {};

            if (data.code === "pin_locked") {
                setLockedFor(data.retry_after ?? 60);
                setError("");
            } else if (data.code === "invalid_pin") {
                const left = data.attempts_remaining;
                setError(
                    left
                        ? `That PIN isn't right. ${left} ${
                              left === 1 ? "try" : "tries"
                          } left.`
                        : "That PIN isn't right."
                );
            } else {
                setError(readError(err, "Something went wrong. Give it another try."));
            }

            // A failure may have changed has_pin or a lockout; keep the
            // tiles in step with the backend.
            refreshProfiles().catch(() => {});
        } finally {
            setBusy(false);
        }
    };

    const handleSignOut = async () => {
        await logout();
        navigate("/login", { replace: true });
    };

    const anyWithoutPin = useMemo(
        () => profiles.some((profile) => !profile.has_pin),
        [profiles]
    );

    return (
        <div className="profile-screen">
            <header className="profile-screen-head">
                <span className="profile-screen-brand">
                    <span className="brand-mark">
                        <BrandMark />
                    </span>
                    {household?.name ?? "Family Command Center"}
                </span>

                <h1 className="profile-screen-title">Who&apos;s using the app?</h1>
                <p className="profile-screen-sub">
                    Pick your profile and enter your PIN.
                </p>
            </header>

            {blocked ? (
                <div
                    className="notice tone-info profile-screen-notice"
                    role="status"
                >
                    <ShieldAlert />
                    <p>{blocked}</p>
                </div>
            ) : (
                anyWithoutPin && (
                    <div className="notice tone-warning profile-screen-notice">
                        <ShieldAlert />
                        <div>
                            <p className="notice-title">
                                Some profiles need a PIN
                            </p>
                            <p>
                                A parent chooses their own the first time they
                                sign in, with the household password. A
                                child&apos;s is set for them by a parent, from
                                the household list on the dashboard.
                            </p>
                        </div>
                    </div>
                )
            )}

            <ul className="profile-grid">
                {profiles.map((profile) => {
                    const locked = (profile.locked_for_seconds ?? 0) > 0;

                    return (
                        <li key={profile.id}>
                            <button
                                className="profile-tile"
                                type="button"
                                onClick={() => open(profile)}
                                data-locked={locked ? "true" : undefined}
                            >
                                <span
                                    className="avatar profile-avatar"
                                    data-color={profile.avatar_color}
                                    aria-hidden="true"
                                >
                                    {initialsFor(profile)}
                                </span>

                                <span className="profile-tile-name">
                                    {displayName(profile)}
                                </span>

                                <span className="profile-tile-meta">
                                    {locked ? (
                                        <>
                                            <Lock aria-hidden="true" />
                                            {formatCountdown(
                                                profile.locked_for_seconds
                                            )}
                                        </>
                                    ) : profile.has_pin ? (
                                        roleLabel(profile)
                                    ) : profile.role === "parent" ? (
                                        <>
                                            <Plus aria-hidden="true" />
                                            Set a PIN
                                        </>
                                    ) : (
                                        <>
                                            <ShieldAlert aria-hidden="true" />
                                            Ask a parent
                                        </>
                                    )}
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ul>

            <footer className="profile-screen-foot">
                <button
                    className="btn btn-ghost"
                    type="button"
                    onClick={handleSignOut}
                >
                    <LogOut /> Sign out of {household?.name ?? "this household"}
                </button>
            </footer>

            {active && (
                <PinModal
                    profile={active}
                    mode={mode}
                    error={error}
                    lockedFor={lockedFor}
                    busy={busy}
                    onClose={close}
                    onSubmit={handleSubmit}
                />
            )}
        </div>
    );
}
