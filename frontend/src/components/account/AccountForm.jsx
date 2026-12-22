import { useState } from "react";
import { Check, UserCog, X } from "lucide-react";

import { useAuth } from "../../context/useAuth";
import {
    AVATAR_COLORS,
    initialsFor,
    roleLabel,
} from "../../utils/profile";

export default function AccountForm({ onClose }) {
    const { user, updateAccount } = useAuth();

    const initial = {
        first_name: user?.first_name ?? "",
        last_name: user?.last_name ?? "",
        email: user?.email ?? "",
        avatar_color: user?.avatar_color ?? "blue",
    };

    const [form, setForm] = useState(initial);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [fieldErrors, setFieldErrors] = useState({});
    const [saved, setSaved] = useState(false);

    let dirty = false;

    for (const key in initial) {
        if (form[key].trim() !== initial[key].trim()) {
            dirty = true;
            break;
        }
    }

    function handleChange(event) {
        const name = event.target.name;
        const value = event.target.value;

        setForm((previous) => ({
            ...previous,
            [name]: value,
        }));

        setFieldErrors((previous) => ({
            ...previous,
            [name]: undefined,
        }));

        setSaved(false);
        setError("");
    }

    function validate() {
        const problems = {};

        if (!form.first_name.trim()) {
            problems.first_name = "Enter a first name.";
        }

        const email = form.email.trim();
        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (email && !emailPattern.test(email)) {
            problems.email = "That email address doesn't look right.";
        }

        return problems;
    }

    async function handleSubmit(event) {
        event.preventDefault();

        if (loading) {
            return;
        }

        setError("");
        setSaved(false);

        const problems = validate();

        if (Object.keys(problems).length > 0) {
            setFieldErrors(problems);
            return;
        }

        setFieldErrors({});
        setLoading(true);

        try {
            await updateAccount({
                first_name: form.first_name.trim(),
                last_name: form.last_name.trim(),
                email: form.email.trim(),
                avatar_color: form.avatar_color,
            });

            setSaved(true);
        } catch (err) {
            let data = {};

            if (err.response && err.response.data) {
                data = err.response.data;
            }

            const perField = {};

            for (const field in data) {
                if (Array.isArray(data[field])) {
                    perField[field] = data[field][0];
                }
            }

            if (Object.keys(perField).length > 0) {
                setFieldErrors(perField);
            }

            if (data.detail) {
                setError(data.detail);
            } else if (Object.keys(perField).length === 0) {
                setError(
                    "Couldn't save your changes. Give it another try."
                );
            }
        } finally {
            setLoading(false);
        }
    }

    if (!user) {
        return null;
    }

    return (
        <div
            className="modal-scrim"
            role="dialog"
            aria-modal="true"
            aria-labelledby="account-title"
        >
            <div className="panel modal-panel">
                <header className="section-head">
                    <h2
                        className="section-title"
                        id="account-title"
                    >
                        <UserCog /> Your account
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

                {saved && !dirty && (
                    <div className="notice tone-success" role="status">
                        <Check aria-hidden="true" />
                        <p>Your account has been updated.</p>
                    </div>
                )}

                <form className="form" onSubmit={handleSubmit} noValidate>
                    <p className="field-hint">
                        Signed in as <strong>{user.username}</strong> ·{" "}
                        {roleLabel(user)}

                        {user.household
                            ? ` · ${user.household.name}`
                            : ""}.

                        Your role, household, and XP are set by the
                        household and can't be changed here.
                    </p>

                    <div className="form-row">
                        <div className="field">
                            <label
                                className="field-label"
                                htmlFor="account-first-name"
                            >
                                First name
                            </label>

                            <input
                                className="input"
                                id="account-first-name"
                                name="first_name"
                                value={form.first_name}
                                onChange={handleChange}
                                autoComplete="given-name"
                                disabled={loading}
                                aria-invalid={Boolean(fieldErrors.first_name)}
                                aria-describedby={
                                    fieldErrors.first_name
                                        ? "account-first-name-error"
                                        : undefined
                                }
                                required
                            />

                            {fieldErrors.first_name && (
                                <p
                                    className="field-error"
                                    id="account-first-name-error"
                                    role="alert"
                                >
                                    {fieldErrors.first_name}
                                </p>
                            )}
                        </div>

                        <div className="field">
                            <label
                                className="field-label"
                                htmlFor="account-last-name"
                            >
                                Last name{" "}
                                <span className="optional">optional</span>
                            </label>

                            <input
                                className="input"
                                id="account-last-name"
                                name="last_name"
                                value={form.last_name}
                                onChange={handleChange}
                                autoComplete="family-name"
                                disabled={loading}
                                aria-invalid={Boolean(fieldErrors.last_name)}
                            />

                            {fieldErrors.last_name && (
                                <p className="field-error" role="alert">
                                    {fieldErrors.last_name}
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="field">
                        <label
                            className="field-label"
                            htmlFor="account-email"
                        >
                            Email{" "}
                            <span className="optional">optional</span>
                        </label>

                        <input
                            className="input"
                            id="account-email"
                            name="email"
                            type="email"
                            value={form.email}
                            onChange={handleChange}
                            autoComplete="email"
                            disabled={loading}
                            aria-invalid={Boolean(fieldErrors.email)}
                            aria-describedby={
                                fieldErrors.email
                                    ? "account-email-error"
                                    : undefined
                            }
                        />

                        {fieldErrors.email && (
                            <p
                                className="field-error"
                                id="account-email-error"
                                role="alert"
                            >
                                {fieldErrors.email}
                            </p>
                        )}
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
                                        disabled={loading}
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

                    <div className="btn-row">
                        <button
                            className="btn btn-ghost"
                            type="button"
                            onClick={onClose}
                            disabled={loading}
                        >
                            {dirty ? "Cancel" : "Close"}
                        </button>

                        <button
                            className="btn btn-primary"
                            type="submit"
                            disabled={loading || !dirty}
                        >
                            <Check />
                            {loading ? "Saving..." : "Save changes"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}