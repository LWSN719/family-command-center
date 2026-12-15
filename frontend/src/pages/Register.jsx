import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { UserPlus } from "lucide-react";

import AuthLayout from "../layouts/AuthLayout.jsx";
import { useAuth } from "../context/AuthContext";

const FIELDS = ["username", "email", "password", "first_name", "last_name"];

export default function Register() {
    const { register } = useAuth();
    const navigate = useNavigate();

    const [formData, setFormData] = useState({
        username: "",
        email: "",
        password: "",
        first_name: "",
        last_name: "",
    });

    const [errors, setErrors] = useState({});
    const [loading, setLoading] = useState(false);

    const handleChange = (event) => {
        setFormData({
            ...formData,
            [event.target.name]: event.target.value,
        });
    };

    const fieldError = (name) => {
        const message = errors[name];
        return Array.isArray(message) ? message[0] : message;
    };

    const generalError = fieldError("detail") ?? fieldError("non_field_errors");

    const handleSubmit = async (event) => {
        event.preventDefault();
        setErrors({});
        setLoading(true);

        try {
            await register(formData);
            navigate("/dashboard", { replace: true });
        } catch (err) {
            const data = err.response?.data;
            setErrors(
                data && typeof data === "object"
                    ? data
                    : { detail: "Registration failed. Please try again." }
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <AuthLayout>
            <ol className="steps">
                <li aria-current="step">Your account</li>
                <li>Your household</li>
            </ol>

            <h1 className="auth-title">Create your account</h1>
            <p className="auth-sub">
                Parents usually start here. Kids&apos; accounts can be added
                later.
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
                            First name <span className="optional">optional</span>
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
                            Last name <span className="optional">optional</span>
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
                        aria-invalid={fieldError("username") ? "true" : undefined}
                        aria-describedby={
                            fieldError("username") ? "reg-username-error" : undefined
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
                        aria-invalid={fieldError("email") ? "true" : undefined}
                        aria-describedby={
                            fieldError("email") ? "reg-email-error" : undefined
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
                        aria-invalid={fieldError("password") ? "true" : undefined}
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

                <button
                    className="btn btn-primary btn-lg btn-block"
                    type="submit"
                    disabled={loading}
                >
                    <UserPlus />{" "}
                    {loading ? "Creating account…" : "Create account"}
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
