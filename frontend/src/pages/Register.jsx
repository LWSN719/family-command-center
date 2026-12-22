import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { UserPlus } from "lucide-react";

import AuthLayout from "../layouts/AuthLayout.jsx";
import { useAuth } from "../context/useAuth";
import { PIN_LENGTH } from "../components/profiles/PinPad";

export default function Register() {
    const { register } = useAuth();
    const navigate = useNavigate();

    const [formData, setFormData] = useState({
        username: "",
        email: "",
        password: "",
        first_name: "",
        last_name: "",
        pin: "",
    });

    const [confirmPin, setConfirmPin] = useState("");
    const [errors, setErrors] = useState({});
    const [loading, setLoading] = useState(false);

    function handleChange(event) {
        const name = event.target.name;
        const value = event.target.value;

        setFormData((previous) => ({
            ...previous,
            [name]: value,
        }));
    }

    function handlePinChange(event) {
        const pin = event.target.value
            .replace(/[^0-9]/g, "")
            .slice(0, PIN_LENGTH);

        setFormData((previous) => ({
            ...previous,
            pin: pin,
        }));
    }

    function handleConfirmPinChange(event) {
        const pin = event.target.value
            .replace(/[^0-9]/g, "")
            .slice(0, PIN_LENGTH);

        setConfirmPin(pin);
    }

    function fieldError(name) {
        const message = errors[name];

        if (Array.isArray(message)) {
            return message[0];
        }

        return message;
    }

    const generalError =
        fieldError("detail") || fieldError("non_field_errors");

    async function handleSubmit(event) {
        event.preventDefault();

        if (loading) {
            return;
        }

        setErrors({});

        if (formData.pin.length !== PIN_LENGTH) {
            setErrors({
                pin: "Your PIN must be 4 digits.",
            });
            return;
        }

        if (formData.pin !== confirmPin) {
            setErrors({
                confirmPin: "Those PINs don't match.",
            });
            return;
        }

        setLoading(true);

        try {
            await register(formData);

            navigate("/dashboard", {
                replace: true,
            });
        } catch (err) {
            if (
                err.response &&
                err.response.data &&
                typeof err.response.data === "object"
            ) {
                setErrors(err.response.data);
            } else {
                setErrors({
                    detail: "Couldn't create your account. Give it another try.",
                });
            }
        } finally {
            setLoading(false);
        }
    }

    return (
        <AuthLayout>
            <ol className="steps">
                <li aria-current="step">Your account</li>
                <li>Your household</li>
            </ol>

            <h1 className="auth-title">
                Create your household login
            </h1>

            <p className="auth-sub">
                This is the one username and password for the whole house.
                Everyone else gets a profile with a PIN.
            </p>

            {generalError && (
                <div className="notice tone-danger" role="alert">
                    <p>{generalError}</p>
                </div>
            )}

            <form className="form" onSubmit={handleSubmit}>
                <div className="form-row">
                    <div className="field">
                        <label className="field-label" htmlFor="reg-first">
                            First name{" "}
                            <span className="optional">optional</span>
                        </label>

                        <input
                            className="input"
                            id="reg-first"
                            name="first_name"
                            autoComplete="given-name"
                            value={formData.first_name}
                            onChange={handleChange}
                        />
                    </div>

                    <div className="field">
                        <label className="field-label" htmlFor="reg-last">
                            Last name{" "}
                            <span className="optional">optional</span>
                        </label>

                        <input
                            className="input"
                            id="reg-last"
                            name="last_name"
                            autoComplete="family-name"
                            value={formData.last_name}
                            onChange={handleChange}
                        />
                    </div>
                </div>

                <div className="field">
                    <label className="field-label" htmlFor="reg-username">
                        Username
                    </label>

                    <input
                        className="input"
                        id="reg-username"
                        name="username"
                        autoComplete="username"
                        value={formData.username}
                        onChange={handleChange}
                        aria-invalid={Boolean(fieldError("username"))}
                        aria-describedby={
                            fieldError("username")
                                ? "reg-username-error"
                                : undefined
                        }
                        required
                    />

                    {fieldError("username") && (
                        <p className="field-error" id="reg-username-error">
                            {fieldError("username")}
                        </p>
                    )}
                </div>

                <div className="field">
                    <label className="field-label" htmlFor="reg-email">
                        Email
                    </label>

                    <input
                        className="input"
                        id="reg-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        value={formData.email}
                        onChange={handleChange}
                        aria-invalid={Boolean(fieldError("email"))}
                        aria-describedby={
                            fieldError("email")
                                ? "reg-email-error"
                                : undefined
                        }
                        required
                    />

                    {fieldError("email") && (
                        <p className="field-error" id="reg-email-error">
                            {fieldError("email")}
                        </p>
                    )}
                </div>

                <div className="field">
                    <label className="field-label" htmlFor="reg-password">
                        Password
                    </label>

                    <input
                        className="input"
                        id="reg-password"
                        name="password"
                        type="password"
                        autoComplete="new-password"
                        value={formData.password}
                        onChange={handleChange}
                        aria-invalid={Boolean(fieldError("password"))}
                        aria-describedby="reg-password-hint"
                        required
                    />

                    {fieldError("password") ? (
                        <p className="field-error" id="reg-password-hint">
                            {fieldError("password")}
                        </p>
                    ) : (
                        <p className="field-hint" id="reg-password-hint">
                            At least 8 characters, not just numbers.
                        </p>
                    )}
                </div>

                <div className="field">
                    <label className="field-label" htmlFor="reg-pin">
                        Your profile PIN
                    </label>

                    <input
                        className="input code-input"
                        id="reg-pin"
                        name="pin"
                        type="password"
                        inputMode="numeric"
                        autoComplete="off"
                        maxLength={PIN_LENGTH}
                        value={formData.pin}
                        onChange={handlePinChange}
                        aria-invalid={Boolean(fieldError("pin"))}
                        aria-describedby="reg-pin-hint"
                        required
                    />

                    {fieldError("pin") ? (
                        <p className="field-error" id="reg-pin-hint">
                            {fieldError("pin")}
                        </p>
                    ) : (
                        <p className="field-hint" id="reg-pin-hint">
                            Four digits used to unlock your profile.
                        </p>
                    )}
                </div>

                <div className="field">
                    <label
                        className="field-label"
                        htmlFor="reg-confirm-pin"
                    >
                        Confirm PIN
                    </label>

                    <input
                        className="input code-input"
                        id="reg-confirm-pin"
                        type="password"
                        inputMode="numeric"
                        autoComplete="off"
                        maxLength={PIN_LENGTH}
                        value={confirmPin}
                        onChange={handleConfirmPinChange}
                        aria-invalid={Boolean(fieldError("confirmPin"))}
                        aria-describedby={
                            fieldError("confirmPin")
                                ? "reg-confirm-pin-error"
                                : undefined
                        }
                        required
                    />

                    {fieldError("confirmPin") && (
                        <p className="field-error" id="reg-confirm-pin-error">
                            {fieldError("confirmPin")}
                        </p>
                    )}
                </div>

                <button
                    className="btn btn-primary btn-lg btn-block"
                    type="submit"
                    disabled={loading}
                >
                    <UserPlus />
                    {loading ? "Creating account..." : "Create account"}
                </button>
            </form>

            <p className="auth-switch">
                Already have an account?{" "}
                <Link className="link" to="/login">
                    Sign in
                </Link>
            </p>
        </AuthLayout>
    );
}