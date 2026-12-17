import { useState } from "react";
import { Plus, X } from "lucide-react";

import { addChild } from "../../services/householdService";
import PinPad, { PIN_LENGTH } from "../profiles/PinPad";
import { AVATAR_COLORS, initialsFor } from "../../utils/profile";

/**
 * Add a child to the household.
 *
 * A child profile is a name, a four-digit PIN and a color -- no username
 * and no password. The backend generates an internal username so Django
 * has a unique row to key on, and gives the account an unusable password
 * so it can never reach the household login. The child signs in by picking
 * their face on the profile screen and typing their PIN.
 */
export default function AddChildForm({ householdId, onClose, onSuccess }) {
    const [form, setForm] = useState({
        first_name: "",
        last_name: "",
        avatar_color: "blue",
    });
    const [pin, setPin] = useState("");
    const [confirmPin, setConfirmPin] = useState("");

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const handleChange = (event) => {
        setForm((previous) => ({
            ...previous,
            [event.target.name]: event.target.value,
        }));
    };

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
            const child = await addChild(householdId, { ...form, pin });
            onSuccess(child);
            onClose();
        } catch (err) {
            const data = err.response?.data ?? {};
            const fieldError = Object.values(data).find(Array.isArray);

            setError(
                data.detail ||
                    fieldError?.[0] ||
                    "Could not add this child. Check the details and try again."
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
            aria-labelledby="add-child-title"
        >
            <div className="panel modal-panel">
                <header className="section-head">
                    <h2 className="section-title" id="add-child-title">
                        <Plus /> Add a child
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
                    <div className="form-row">
                        <div className="field">
                            <label
                                className="field-label"
                                htmlFor="child-first-name"
                            >
                                First name
                            </label>
                            <input
                                className="input"
                                id="child-first-name"
                                name="first_name"
                                value={form.first_name}
                                onChange={handleChange}
                                autoComplete="off"
                                required
                            />
                        </div>

                        <div className="field">
                            <label
                                className="field-label"
                                htmlFor="child-last-name"
                            >
                                Last name{" "}
                                <span className="optional">optional</span>
                            </label>
                            <input
                                className="input"
                                id="child-last-name"
                                name="last_name"
                                value={form.last_name}
                                onChange={handleChange}
                                autoComplete="off"
                            />
                        </div>
                    </div>

                    <fieldset className="fieldset">
                        <legend>Avatar color</legend>

                        <div className="color-choices">
                            {AVATAR_COLORS.map((color) => (
                                <label
                                    className="color-choice"
                                    key={color.value}
                                    title={color.label}
                                >
                                    <input
                                        type="radio"
                                        name="avatar_color"
                                        value={color.value}
                                        checked={
                                            form.avatar_color === color.value
                                        }
                                        onChange={handleChange}
                                    />
                                    <span
                                        className="avatar avatar-lg"
                                        data-color={color.value}
                                        aria-hidden="true"
                                    >
                                        {initialsFor(form) || "?"}
                                    </span>
                                    <span className="sr-only">
                                        {color.label}
                                    </span>
                                </label>
                            ))}
                        </div>
                    </fieldset>

                    <div className="field">
                        <span className="field-label">PIN</span>
                        <p className="field-hint">
                            Four digits. This is what opens their profile --
                            they will never need a password.
                        </p>

                        <PinPad
                            id="child-pin"
                            label="New PIN"
                            value={pin}
                            onChange={setPin}
                            disabled={loading}
                            autoFocus={false}
                        />
                    </div>

                    <div className="field">
                        <label
                            className="field-label"
                            htmlFor="child-pin-confirm"
                        >
                            Confirm PIN
                        </label>
                        <input
                            className="input code-input"
                            id="child-pin-confirm"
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
                            <Plus />
                            {loading ? "Adding…" : "Add child"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
