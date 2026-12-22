import { useState } from "react";
import { Plus, X } from "lucide-react";

import { addChild } from "../../services/householdService";
import PinPad, { PIN_LENGTH } from "../profiles/PinPad";
import { AVATAR_COLORS, initialsFor } from "../../utils/profile";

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

    function handleChange(event) {
        const name = event.target.name;
        const value = event.target.value;

        setForm((previous) => ({
            ...previous,
            [name]: value,
        }));
    }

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
            const child = await addChild(householdId, {
                first_name: form.first_name,
                last_name: form.last_name,
                avatar_color: form.avatar_color,
                pin: pin,
            });

            onSuccess(child);
            onClose();
        } catch (err) {
            let message =
                "Couldn't add this child. Check the details and try again.";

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
                                        checked={form.avatar_color === color.value}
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

                    <p className="field-hint">
                        Create a four-digit PIN to unlock their profile.
                    </p>

                    <PinPad
                        id="child-pin"
                        label="New PIN"
                        value={pin}
                        onChange={setPin}
                        disabled={loading}
                        autoFocus={false}
                    />

                    <PinPad
                        id="child-pin-confirm"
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
                            <Plus />
                            {loading ? "Adding..." : "Add child"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}