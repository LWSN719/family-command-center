import { useEffect, useRef, useState } from "react";
import { KeyRound, Lock, ShieldCheck, X } from "lucide-react";

import PinPad, { PIN_LENGTH } from "./PinPad";
import PinSetPad from "./PinSetPad";
import {
    displayName,
    formatCountdown,
    initialsFor,
    roleLabel,
} from "../../utils/profile";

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
    const needsPassword = settingUp && profile.role === "parent";
    const locked = lockedFor > 0;
    const shownError = localError || error;

    useEffect(() => {
        const dialog = dialogRef.current;

        if (dialog && !dialog.open) {
            dialog.showModal();
        }

        return () => {
            if (dialog) {
                dialog.close();
            }
        };
    }, []);

    function submit(candidate = pin) {
        if (busy || locked) {
            return;
        }

        setLocalError("");

        if (candidate.length !== PIN_LENGTH) {
            setLocalError("Enter all 4 digits.");
            return;
        }

        if (settingUp) {
            if (confirmPin.length !== PIN_LENGTH) {
                setLocalError("Confirm your new PIN.");
                return;
            }

            if (candidate !== confirmPin) {
                setLocalError("Those PINs don't match.");
                return;
            }

            if (needsPassword && !password) {
                setLocalError("Enter the household password.");
                return;
            }

            onSubmit({
                pin: candidate,
                password: password,
            });

            return;
        }

        setPin("");

        onSubmit({
            pin: candidate,
        });
    }

    let buttonText = "Unlock";

    if (settingUp) {
        buttonText = "Save PIN";
    }

    if (busy) {
        buttonText = "Checking...";
    }

    return (
        <dialog
            className="dialog pin-dialog"
            ref={dialogRef}
            aria-labelledby="pin-dialog-title"
            onCancel={(event) => {
                event.preventDefault();
                onClose();
            }}
        >
            <header className="dialog-head">
                <span
                    className="avatar avatar-lg"
                    data-color={profile.avatar_color}
                    aria-hidden="true"
                >
                    {initialsFor(profile)}
                </span>

                <span className="pin-dialog-who">
                    <h2 id="pin-dialog-title">
                        {displayName(profile)}
                    </h2>

                    <span className="pin-dialog-role">
                        {roleLabel(profile)}
                    </span>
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
                                Too many wrong PINs
                            </p>

                            <p>
                                This profile unlocks again in{" "}
                                {formatCountdown(lockedFor)}.
                                A parent can reset the PIN from
                                the household screen.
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
                                        Create and confirm a four-digit PIN.
                                    </p>
                                </div>
                            </div>
                        )}

                        {shownError && (
                            <div
                                className="notice tone-danger"
                                role="alert"
                            >
                                <p>{shownError}</p>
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

                        {settingUp ? (
                            <PinSetPad
                                id="pin-entry"
                                pin={pin}
                                confirmPin={confirmPin}
                                onPinChange={setPin}
                                onConfirmChange={setConfirmPin}
                                disabled={busy}
                            />
                        ) : (
                            <PinPad
                                id="pin-entry"
                                label="PIN"
                                value={pin}
                                onChange={setPin}
                                onComplete={submit}
                                disabled={busy}
                            />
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
                        disabled={
                            busy ||
                            pin.length !== PIN_LENGTH ||
                            (settingUp && confirmPin.length !== PIN_LENGTH)
                        }
                    >
                        <KeyRound />
                        {buttonText}
                    </button>
                )}
            </footer>
        </dialog>
    );
}