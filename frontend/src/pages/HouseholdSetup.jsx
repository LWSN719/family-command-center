import { useState } from "react";
import { House, KeyRound } from "lucide-react";

import AuthLayout from "../layouts/AuthLayout.jsx";
import { createHousehold, joinHousehold } from "../services/householdService";
import { useAuth } from "../context/useAuth";

export default function HouseholdSetup() {
    const { refreshUser, logout } = useAuth();

    const [mode, setMode] = useState("create");
    const [name, setName] = useState("");
    const [inviteCode, setInviteCode] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (event) => {
        event.preventDefault();
        setError("");
        setLoading(true);

        try {
            if (mode === "create") {
                await createHousehold({ name });
            } else {
                await joinHousehold(inviteCode);
            }
            await refreshUser();
        } catch (err) {
            setError(
                err.response?.data?.detail ??
                    (mode === "create"
                        ? "Couldn't create your household."
                        : "Couldn't join that household.")
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <AuthLayout>
            <ol className="steps">
                <li data-state="done">Your account</li>
                <li aria-current="step">Your household</li>
            </ol>

            <h1 className="auth-title">Set up your household</h1>
            <p className="auth-sub">
                Start a new one, or join your family&apos;s with the code a
                parent shares.
            </p>

            {error && (
                <div className="notice tone-danger" role="alert">
                    <p>{error}</p>
                </div>
            )}

            <form className="form" onSubmit={handleSubmit}>
                <fieldset className="choices">
                    <legend className="sr-only">
                        How do you want to start?
                    </legend>

                    <label className="choice">
                        <input
                            type="radio"
                            name="start"
                            value="create"
                            checked={mode === "create"}
                            onChange={() => setMode("create")}
                        />
                        <span className="icon-tile tone-missions">
                            <House />
                        </span>
                        <span className="choice-text">
                            <span className="choice-title">
                                Create a household
                            </span>
                            <span className="choice-desc">
                                You&apos;ll be its first parent and can add
                                everyone else.
                            </span>
                        </span>
                    </label>

                    <label className="choice">
                        <input
                            type="radio"
                            name="start"
                            value="join"
                            checked={mode === "join"}
                            onChange={() => setMode("join")}
                        />
                        <span className="icon-tile tone-rewards">
                            <KeyRound />
                        </span>
                        <span className="choice-text">
                            <span className="choice-title">
                                Join with an invite code
                            </span>
                            <span className="choice-desc">
                                Find it in a parent&apos;s household settings.
                            </span>
                        </span>
                    </label>
                </fieldset>

                {mode === "create" ? (
                    <div className="field">
                        <label className="field-label" htmlFor="household-name">
                            Household name
                        </label>
                        <input
                            className="input"
                            id="household-name"
                            value={name}
                            onChange={(event) => setName(event.target.value)}
                            placeholder="The Rivera Household"
                            autoComplete="off"
                            required
                        />
                    </div>
                ) : (
                    <div className="field">
                        <label className="field-label" htmlFor="join-code">
                            Invite code
                        </label>
                        <input
                            className="input code-input"
                            id="join-code"
                            value={inviteCode}
                            onChange={(event) =>
                                setInviteCode(event.target.value)
                            }
                            placeholder="FCC-XXXX"
                            autoComplete="off"
                            spellCheck="false"
                            required
                        />
                    </div>
                )}

                <button
                    className="btn btn-primary btn-lg btn-block"
                    type="submit"
                    disabled={loading}
                >
                    {loading
                        ? "Working…"
                        : mode === "create"
                          ? "Create household"
                          : "Join household"}
                </button>
            </form>

            <p className="auth-switch">
                Signed in as the wrong person?{" "}
                <button className="link" type="button" onClick={logout}>
                    Sign out
                </button>
            </p>
        </AuthLayout>
    );
}
