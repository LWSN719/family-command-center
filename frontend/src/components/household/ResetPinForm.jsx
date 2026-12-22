import { useState } from "react";
import { KeyRound, X } from "lucide-react";

import { setMemberPin } from "../../services/householdService";
import PinPad, { PIN_LENGTH } from "../profiles/PinPad";
import { displayName, initialsFor } from "../../utils/profile";

export default function ResetPinForm({ member, onClose, onSuccess }) {
    const [pin, setPin] = useState("");
    const [confirmPin, setConfirmPin] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    async function handleSubmit(event) {
        event.preventDefault();

        if (loading) {
            return;
        }

        setError("");

        if (pin.length !== PIN_LENGTH) {
            setError("The PIN must be 4 digits.");
            return;
        }

        if (pin !== confirmPin) {
            setError("Those PINs don't match.");
            return;
        }

        setLoading(true);

        try {
            await setMemberPin(member.id, {
                pin: pin,
            });

            if (onSuccess) {
                onSuccess(member);
            }

            onClose();
        } catch (err) {
            let message = "Couldn't change the PIN.";

            if (err.response && err.response.data) {
                const data = err.response.data;

                if (data.detail) {
                    message = data.detail;
                } else {
                    for (const field in data) {
                        if (Array.isArray(data[field]) && data[field].length > 0) {
                            message = data[field][0];
                            break;
                        }
                    }
                }
            }

            setError(message);
        } finally {
            setLoading(false);
        }
    }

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
                                Their old PIN stops working right away.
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

                    <PinPad
                        id="reset-pin-confirm"
                        label="Confirm PIN"
                        value={confirmPin}
                        onChange={setConfirmPin}
                        disabled={loading}
                        autoFocus={false}
                    />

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
                            {loading ? "Saving..." : "Save PIN"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}