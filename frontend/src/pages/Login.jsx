import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { LogIn } from "lucide-react";

import AuthLayout from "../layouts/AuthLayout.jsx";
import { useAuth } from "../context/useAuth";

export default function Login() {
    const { loginHousehold } = useAuth();
    const navigate = useNavigate();

    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    async function handleSubmit(event) {
        event.preventDefault();

        if (loading) {
            return;
        }

        setError("");
        setLoading(true);

        try {
            await loginHousehold({
                username: username,
                password: password,
            });

            navigate("/profiles", {
                replace: true,
            });
        } catch (err) {
            let message =
                "That didn't work. Check your username and password.";

            if (
                err.response &&
                err.response.data &&
                err.response.data.detail
            ) {
                message = err.response.data.detail;
            }

            setError(message);
        } finally {
            setLoading(false);
        }
    }

    return (
        <AuthLayout>
            <h1 className="auth-title">Welcome back</h1>

            <p className="auth-sub">
                Sign in to your household, then pick your profile.
            </p>

            {error && (
                <div className="notice tone-danger" role="alert">
                    <p>{error}</p>
                </div>
            )}

            <form className="form" onSubmit={handleSubmit}>
                <div className="field">
                    <label className="field-label" htmlFor="login-username">
                        Household username
                    </label>

                    <input
                        className="input"
                        id="login-username"
                        autoComplete="username"
                        value={username}
                        onChange={(event) => setUsername(event.target.value)}
                        aria-invalid={Boolean(error)}
                        required
                    />
                </div>

                <div className="field">
                    <label className="field-label" htmlFor="login-password">
                        Household password
                    </label>

                    <input
                        className="input"
                        id="login-password"
                        type="password"
                        autoComplete="current-password"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        aria-invalid={Boolean(error)}
                        required
                    />
                </div>

                <button
                    className="btn btn-primary btn-lg btn-block"
                    type="submit"
                    disabled={loading}
                >
                    <LogIn />
                    {loading ? "Signing in..." : "Sign in"}
                </button>
            </form>

            <p className="field-hint">
                Children don&apos;t sign in here. One household login, then
                each person opens their own profile with a PIN.
            </p>

            <p className="auth-switch">
                New here?{" "}
                <Link className="link" to="/register">
                    Create an account
                </Link>
            </p>
        </AuthLayout>
    );
}