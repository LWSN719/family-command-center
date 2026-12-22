import { useEffect, useState } from "react";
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

    const [active, setActive] = useState(null);
    const [mode, setMode] = useState("enter");
    const [error, setError] = useState("");
    const [lockedFor, setLockedFor] = useState(0);
    const [busy, setBusy] = useState(false);
    const [blocked, setBlocked] = useState("");

    useEffect(() => {
        refreshProfiles().catch(() => {});
    }, [refreshProfiles]);

    useEffect(() => {
        if (lockedFor <= 0) {
            return;
        }

        const timer = setTimeout(() => {
            setLockedFor(lockedFor - 1);
        }, 1000);

        return () => {
            clearTimeout(timer);
        };
    }, [lockedFor]);

    function open(profile) {
        setBlocked("");

        if (!profile.has_pin && profile.role !== "parent") {
            setBlocked(
                `${displayName(profile)} does not have a PIN yet. ` +
                "A parent can set one from the household list on the dashboard."
            );

            return;
        }

        setActive(profile);

        if (profile.has_pin) {
            setMode("enter");
        } else {
            setMode("set");
        }

        setError("");
        setLockedFor(profile.locked_for_seconds || 0);
    }

    function close() {
        setActive(null);
        setError("");
        setLockedFor(0);
    }

    function readError(err, fallback) {
        if (!err.response || !err.response.data) {
            return fallback;
        }

        const data = err.response.data;

        if (typeof data.detail === "string") {
            return data.detail;
        }

        for (const field in data) {
            if (Array.isArray(data[field]) && data[field].length > 0) {
                return data[field][0];
            }
        }

        return fallback;
    }

    async function handleSubmit({ pin, password }) {
        if (busy || lockedFor > 0 || !active) {
            return;
        }

        setBusy(true);
        setError("");

        try {
            if (mode === "set") {
                await setProfilePin(active.id, {
                    pin: pin,
                    password: password,
                });
            }

            await selectProfile(active.id, pin);

            navigate("/dashboard", {
                replace: true,
            });
        } catch (err) {
            let data = {};

            if (err.response && err.response.data) {
                data = err.response.data;
            }

            if (data.code === "pin_locked") {
                setLockedFor(data.retry_after ?? 60);
                setError("");
            } else if (data.code === "invalid_pin") {
                const left = data.attempts_remaining;

                let message = "That PIN isn't right.";

                if (left === 1) {
                    message += " 1 try left.";
                } else if (left > 1) {
                    message += ` ${left} tries left.`;
                }

                setError(message);
            } else {
                setError(
                    readError(
                        err,
                        "Something went wrong. Give it another try."
                    )
                );
            }

            refreshProfiles().catch(() => {});
        } finally {
            setBusy(false);
        }
    }

    async function handleSignOut() {
        await logout();

        navigate("/login", {
            replace: true,
        });
    }

    const anyWithoutPin = profiles.some((profile) => !profile.has_pin);

    let householdName = "Family Command Center";
    let signOutName = "this household";

    if (household && household.name != null) {
        householdName = household.name;
        signOutName = household.name;
    }

    return (
        <div className="profile-screen">
            <header className="profile-screen-head">
                <span className="profile-screen-brand">
                    <span className="brand-mark">
                        <BrandMark />
                    </span>

                    {householdName}
                </span>

                <h1 className="profile-screen-title">
                    Who&apos;s using the app?
                </h1>

                <p className="profile-screen-sub">
                    Pick your profile and enter your PIN.
                </p>
            </header>

            {blocked && (
                <div
                    className="notice tone-info profile-screen-notice"
                    role="status"
                >
                    <ShieldAlert />
                    <p>{blocked}</p>
                </div>
            )}

            {!blocked && anyWithoutPin && (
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
            )}

            <ul className="profile-grid">
                {profiles.map((profile) => {
                    const locked = profile.locked_for_seconds > 0;

                    let profileMeta = roleLabel(profile);

                    if (locked) {
                        profileMeta = (
                            <>
                                <Lock aria-hidden="true" />
                                {formatCountdown(profile.locked_for_seconds)}
                            </>
                        );
                    } else if (!profile.has_pin && profile.role === "parent") {
                        profileMeta = (
                            <>
                                <Plus aria-hidden="true" />
                                Set a PIN
                            </>
                        );
                    } else if (!profile.has_pin) {
                        profileMeta = (
                            <>
                                <ShieldAlert aria-hidden="true" />
                                Ask a parent
                            </>
                        );
                    }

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
                                    {profileMeta}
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
                    <LogOut /> Sign out of {signOutName}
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