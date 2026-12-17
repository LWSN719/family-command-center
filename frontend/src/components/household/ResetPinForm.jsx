import { useState } from "react";
import { KeyRound, X } from "lucide-react";

import { setMemberPin } from "../../services/householdService";
import PinPad, { PIN_LENGTH } from "../profiles/PinPad";
import { displayName, initialsFor } from "../../utils/profile";

/**
 * A parent giving a child a new PIN, from inside the app.
 *
 * No old PIN is asked for -- a forgotten PIN is what this exists for. The
 * backend checks that the caller really is a parent of that child: a child
 * cannot reset anyone's PIN, and one parent cannot reset another's.
 */
export default function ResetPinForm({ member, onClose, onSuccess }) {
    const [pin, setPin] = useState("");
    const [confirmPin, setConfirmPin] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const handleSubmit = async (event) => {
        event.preventDefault();
        setError("");

        if (pin.length !== PIN_LENGTH) {
            setError(`The PIN must be ${PIN_LENGTH} digits.`);
            return;
        }

        if (pin !== confirmPin) {
            setError("The two PINs do not match.");
            return;
        }

        setLoading(true);

        try {
            await setMemberPin(member.id, { pin });
            onSuccess?.(member);
            onClose();
        } catch (err) {
            const data = err.response?.data ?? {};
            const fieldError = Object.values(data).find(Array.isArray);
            setError(
                data.detail || fieldError?.[0] || "Could not change the PIN."
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <div
            className="modal-scrim"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reset-pin-title"
        >
            <div className="panel modal-panel">
                <header className="section-head">
                    <h2 className="section-title" id="reset-pin-title">
                        <KeyRound /> New PIN
                    </h2>

                    <button
                        className="btn btn-ghost btn-icon"
                        type="button"
                        onClick={onClose}
                        aria-label="Close"
                        disabled={loading}
                    >
                        <X />
                    </button>
                </header>

                {error && (
                    <div className="notice tone-danger" role="alert">
                        <p>{error}</p>
                    </div>
                )}

                <form className="form" onSubmit={handleSubmit}>
                    <div className="member">
                        <span
                            className="avatar avatar-lg"
                            data-color={member.avatar_color}
                            aria-hidden="true"
                        >
                            {initialsFor(member)}
                        </span>

                        <span className="member-text">
                            <span className="member-name">
                                {displayName(member)}
                            </span>
                            <span className="member-meta">
                                Their old PIN stops working straight away.
                            </span>
                        </span>
                    </div>

                    <PinPad
                        id="reset-pin"
                        label="New PIN"
                        value={pin}
                        onChange={setPin}
                        disabled={loading}
                    />

                    <div className="field">
                        <label
                            className="field-label"
                            htmlFor="reset-pin-confirm"
                        >
                            Confirm PIN
                        </label>
                        <input
                            className="input code-input"
                            id="reset-pin-confirm"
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
                            disabled={loading}
                        />
                    </div>

                    <div className="btn-row">
                        <button
                            className="btn btn-ghost"
                            type="button"
                            onClick={onClose}
                            disabled={loading}
                        >
                            Cancel
                        </button>

                        <button
                            className="btn btn-primary"
                            type="submit"
                            disabled={loading}
                        >
                            <KeyRound />
                            {loading ? "Saving…" : "Save PIN"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
