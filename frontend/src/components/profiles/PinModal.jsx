import { useEffect, useRef, useState } from "react";
import { KeyRound, Lock, ShieldCheck, X } from "lucide-react";

import PinPad, { PIN_LENGTH } from "./PinPad";
import { displayName, formatCountdown, initialsFor, roleLabel } from "../../utils/profile";

/**
 * The unlock sheet that slides over the profile picker.
 *
 * It does two jobs, because they are the same four keys to the person
 * using it:
 *
 *   mode="enter"  type the PIN to open this profile
 *   mode="set"    this profile has no PIN yet -- choose one, confirm it,
 *                 and for a parent, prove the household password first
 *
 * Every rule it appears to enforce is really enforced by the API. The
 * countdown below a locked profile, for instance, is drawn from the
 * backend's own `retry_after`; the client is just being polite about it.
 */
export default function PinModal({
    profile,
    mode = "enter",
    onClose,
    onSubmit,
    error = "",
    lockedFor = 0,
    busy = false,
}) {
    const dialogRef = useRef(null);
    const [pin, setPin] = useState("");
    const [confirmPin, setConfirmPin] = useState("");
    const [password, setPassword] = useState("");
    const [localError, setLocalError] = useState("");

    const settingUp = mode === "set";
    const needsPassword = settingUp && profile?.role === "parent";

    useEffect(() => {
        const dialog = dialogRef.current;
        if (dialog && !dialog.open) {
            dialog.showModal();
        }
        return () => dialog?.close();
    }, []);

    const locked = lockedFor > 0;

    const submit = (candidate = pin) => {
        setLocalError("");

        if (candidate.length !== PIN_LENGTH) {
            setLocalError(`Enter all ${PIN_LENGTH} digits.`);
            return;
        }

        if (settingUp) {
            if (confirmPin !== candidate) {
                setLocalError("The two PINs do not match.");
                return;
            }
            if (needsPassword && !password) {
                setLocalError("Enter the household password.");
                return;
            }
            // Kept on screen: if the server rejects it there is a second
            // field to compare against, and retyping both is a chore.
            onSubmit({ pin: candidate, password });
            return;
        }

        // Clear the pad as the PIN goes off, so a rejected attempt leaves
        // an empty keypad ready for the next try.
        setPin("");
        onSubmit({ pin: candidate });
    };

    // Entering an existing PIN submits itself on the fourth digit; setting
    // one waits, because there is a second field to fill.
    const handleComplete = settingUp ? undefined : (candidate) => submit(candidate);

    const shown = localError || error;

    return (
        <dialog
            className="dialog pin-dialog"
            ref={dialogRef}
            onCancel={(event) => {
                event.preventDefault();
                onClose();
            }}
            aria-labelledby="pin-dialog-title"
        >
            <header className="dialog-head">
                <span
                    className="avatar avatar-lg"
                    data-color={profile?.avatar_color}
                    aria-hidden="true"
                >
                    {initialsFor(profile)}
                </span>

                <span className="pin-dialog-who">
                    <h2 id="pin-dialog-title">{displayName(profile)}</h2>
                    <span className="pin-dialog-role">{roleLabel(profile)}</span>
                </span>

                <button
                    className="btn btn-ghost btn-icon"
                    type="button"
                    onClick={onClose}
                    aria-label="Back to profiles"
                >
                    <X />
                </button>
            </header>

            <div className="dialog-body">
                {locked ? (
                    <div className="notice tone-danger" role="alert">
                        <Lock />
                        <div>
                            <p className="notice-title">
                                Too many incorrect PINs
                            </p>
                            <p>
                                This profile unlocks again in{" "}
                                {formatCountdown(lockedFor)}. A parent can
                                reset the PIN from the household screen.
                            </p>
                        </div>
                    </div>
                ) : (
                    <>
                        {settingUp && (
                            <div className="notice tone-info">
                                <ShieldCheck />
                                <div>
                                    <p className="notice-title">
                                        Choose a PIN for this profile
                                    </p>
                                    <p>
                                        Four digits, used from now on to open{" "}
                                        {profile?.first_name ||
                                            displayName(profile)}
                                        &apos;s profile.
                                    </p>
                                </div>
                            </div>
                        )}

                        {shown && (
                            <div className="notice tone-danger" role="alert">
                                <p>{shown}</p>
                            </div>
                        )}

                        {needsPassword && (
                            <div className="field">
                                <label
                                    className="field-label"
                                    htmlFor="pin-household-password"
                                >
                                    Household password
                                </label>
                                <input
                                    className="input"
                                    id="pin-household-password"
                                    type="password"
                                    autoComplete="current-password"
                                    value={password}
                                    onChange={(event) =>
                                        setPassword(event.target.value)
                                    }
                                    disabled={busy}
                                />
                                <p className="field-hint">
                                    A parent profile is protected by the
                                    household password as well as a PIN.
                                </p>
                            </div>
                        )}

                        <PinPad
                            id="pin-entry"
                            label={settingUp ? "New PIN" : "PIN"}
                            value={pin}
                            onChange={setPin}
                            onComplete={handleComplete}
                            disabled={busy}
                        />

                        {settingUp && (
                            <div className="field pin-confirm">
                                <label
                                    className="field-label"
                                    htmlFor="pin-confirm"
                                >
                                    Confirm PIN
                                </label>
                                <input
                                    className="input code-input"
                                    id="pin-confirm"
                                    type="password"
                                    inputMode="numeric"
                                    autoComplete="off"
                                    maxLength={PIN_LENGTH}
                                    value={confirmPin}
                                    onChange={(event) =>
                                        setConfirmPin(
                                            event.target.value
                                                .replace(/\D/g, "")
                                                .slice(0, PIN_LENGTH)
                                        )
                                    }
                                    disabled={busy}
                                />
                            </div>
                        )}
                    </>
                )}
            </div>

            <footer className="dialog-foot">
                <button
                    className="btn btn-ghost"
                    type="button"
                    onClick={onClose}
                >
                    Cancel
                </button>

                {!locked && (
                    <button
                        className="btn btn-primary"
                        type="button"
                        onClick={() => submit()}
                        disabled={busy || pin.length !== PIN_LENGTH}
                    >
                        <KeyRound />
                        {busy
                            ? "Checking…"
                            : settingUp
                              ? "Save PIN"
                              : "Unlock"}
                    </button>
                )}
            </footer>
        </dialog>
    );
}
