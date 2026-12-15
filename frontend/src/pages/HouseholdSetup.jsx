import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { createHousehold, joinHousehold } from "../services/householdService";
import { useAuth } from "../context/AuthContext";

export default function HouseholdSetup() {
    const navigate = useNavigate();
    const { refreshUser } = useAuth();

    const [name, setName] = useState("");
    const [inviteCode, setInviteCode] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    const handleCreate = async (event) => {
        event.preventDefault();
        setError("");
        setLoading(true);

        try {
            await createHousehold({ name });
            await refreshUser();
            navigate("/dashboard", { replace: true });
        } catch (err) {
            setError(
                err.response?.data?.detail ?? "Unable to create household."
            );
        } finally {
            setLoading(false);
        }
    };

    const handleJoin = async (event) => {
        event.preventDefault();
        setError("");
        setLoading(true);

        try {
            await joinHousehold(inviteCode);
            await refreshUser();
            navigate("/dashboard", { replace: true });
        } catch (err) {
            setError(err.response?.data?.detail ?? "Unable to join household.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div>
            <h1>Welcome to Family Command Center</h1>
            <p>Create or join your household to get started.</p>

            {error && <p role="alert">{error}</p>}

            <section>
                <h2>Create a Household</h2>

                <form onSubmit={handleCreate}>
                    <label htmlFor="household-name">Household name</label>
                    <input
                        id="household-name"
                        type="text"
                        placeholder="Household name"
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        required
                    />

                    <button type="submit" disabled={loading}>
                        {loading ? "Working..." : "Create Household"}
                    </button>
                </form>
            </section>

            <section>
                <h2>Join a Household</h2>

                <form onSubmit={handleJoin}>
                    <label htmlFor="invite-code">Invite code</label>
                    <input
                        id="invite-code"
                        type="text"
                        placeholder="FCC-XXXX"
                        value={inviteCode}
                        onChange={(event) => setInviteCode(event.target.value)}
                        required
                    />

                    <button type="submit" disabled={loading}>
                        {loading ? "Working..." : "Join Household"}
                    </button>
                </form>
            </section>
        </div>
    );
}
