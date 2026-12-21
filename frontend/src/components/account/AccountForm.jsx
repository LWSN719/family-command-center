import { useState } from "react";
import { Check, UserCog, X } from "lucide-react";

import { useAuth } from "../../context/useAuth";
import { AVATAR_COLORS, initialsFor, roleLabel } from "../../utils/profile";

/**
 * The active profile editing its own details.
 *
 * Everything here goes through PATCH /api/auth/me/, which resolves to
 * request.user and takes no id -- there is no way to aim it at another
 * member, from this form or from the console. The four fields below are
 * exactly what UserSerializer leaves writable; username, role, household,
 * xp_total and xp_balance are read-only there, which is why they are
 * shown as facts rather than inputs.
 *
 * Parents and children get the same form. That is not an oversight: the
 * endpoint makes no role distinction for a profile editing itself, and a
 * frontend-only difference would be decoration rather than a control.
 */

/** Whitespace-normalised, so " Maya " and "Maya" are not a change. */
const tidy = (value) => value.trim();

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

    const dirty = Object.keys(initial).some(
        (key) => tidy(form[key]) !== tidy(initial[key])
    );

    const handleChange = (event) => {
        const { name, value } = event.target;

        setForm((previous) => ({ ...previous, [name]: value }));

        // A fresh edit retires the last outcome: a stale "Saved" next to
        // changed text is a lie, and a stale field error is noise.
        setFieldErrors((previous) =>
            previous[name] ? { ...previous, [name]: undefined } : previous
        );
        setSaved(false);
        setError("");
    };

    const validate = () => {
        const problems = {};

        if (!tidy(form.first_name)) {
            problems.first_name = "Enter a first name.";
        }

        // Shape only. The backend's EmailField is the real check; this
        // just saves a round trip on an obvious typo.
        if (tidy(form.email) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(tidy(form.email))) {
            problems.email = "That email address doesn't look right.";
        }

        return problems;
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        setError("");
        setSaved(false);

        const problems = validate();
        if (Object.keys(problems).length) {
            setFieldErrors(problems);
            return;
        }

        setFieldErrors({});
        setLoading(true);

        try {
            await updateAccount({
                first_name: tidy(form.first_name),
                last_name: tidy(form.last_name),
                email: tidy(form.email),
                avatar_color: form.avatar_color,
            });

            // Left open on purpose: the avatar and name behind the modal
            // have just changed, and closing immediately hides the thing
            // the person came to check.
            setSaved(true);
        } catch (err) {
            const data = err.response?.data ?? {};

            // DRF returns {field: ["message"]} for validation and
            // {detail, code} for everything else.
            const perField = Object.fromEntries(
                Object.entries(data)
                    .filter(([, value]) => Array.isArray(value))
                    .map(([key, value]) => [key, value[0]])
            );

            if (Object.keys(perField).length) {
                setFieldErrors(perField);
            }

            setError(
                data.detail ||
                    (Object.keys(perField).length
                        ? ""
                        : "Couldn't save your changes. Give it another try.")
            );
        } finally {
            setLoading(false);
        }
    };

    if (!user) return null;

    return (
        <div
            className="modal-scrim"
            role="dialog"
            aria-modal="true"
            aria-labelledby="account-title"
        >
            <div className="panel modal-panel">
                <header className="section-head">
                    <h2 className="section-title" id="account-title">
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
                        {user.household ? ` · ${user.household.name}` : ""}.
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
                                aria-invalid={fieldErrors.first_name ? "true" : undefined}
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
                                aria-invalid={fieldErrors.last_name ? "true" : undefined}
                            />
                            {fieldErrors.last_name && (
                                <p className="field-error" role="alert">
                                    {fieldErrors.last_name}
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="field">
                        <label className="field-label" htmlFor="account-email">
                            Email <span className="optional">optional</span>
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
                            aria-invalid={fieldErrors.email ? "true" : undefined}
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
                            {loading ? "Saving…" : "Save changes"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
