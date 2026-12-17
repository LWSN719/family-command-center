import { useEffect, useState } from "react";
import { ListChecks, Plus, LogOut } from "lucide-react";

import AppShell from "../layouts/AppShell";
import { useAuth } from "../context/AuthContext";
import MissionCard from "../components/missions/MissionCard";
import CreateMissionForm from "../components/missions/CreateMissionForm";

import { getMissions } from "../services/missionService";
import { getMembers } from "../services/householdService";

export default function Missions() {
    const { user, logout } = useAuth();

    const [missions, setMissions] = useState([]);
    const [members, setMembers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [showMissionForm, setShowMissionForm] = useState(false);

    useEffect(() => {
        let cancelled = false;

        const loadMissions = async () => {
            try {
                const [missionData, memberData] = await Promise.all([
                    getMissions(),
                    getMembers(),
                ]);

                if (cancelled) return;

                setMissions(
                    Array.isArray(missionData)
                        ? missionData
                        : missionData.results ?? []
                );

                setMembers(
                    Array.isArray(memberData)
                        ? memberData
                        : memberData.results ?? []
                );
            } catch {
                if (!cancelled) {
                    setError("Unable to load missions.");
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        loadMissions();

        return () => {
            cancelled = true;
        };
    }, []);

    const handleMissionCreated = (mission) => {
        setMissions((prev) => [mission, ...prev]);
    };

    const handleMissionUpdated = (updatedMission) => {
        setMissions((prev) =>
            prev.map((mission) =>
                mission.id === updatedMission.id
                    ? updatedMission
                    : mission
            )
        );
    };

    const today = new Date().toLocaleDateString(undefined, {
        weekday: "long",
        month: "long",
        day: "numeric",
    });

    return (
        <AppShell
            household={user.household.name}
            member={{
                name: user.first_name || user.username,
                initials: user.username.slice(0, 2).toUpperCase(),
                color: user.avatar_color,
                meta: user.role === "parent" ? "Parent" : "Child",
            }}
            today={today}
            topbarActions={
                <button
                    className="btn btn-ghost btn-icon"
                    onClick={logout}
                    aria-label="Sign out"
                >
                    <LogOut />
                </button>
            }
        >
            <header className="page-header">
                <div>
                    <h1 className="page-title">Missions</h1>

                    <p className="page-subtitle">
                        Manage household missions and earn XP.
                    </p>
                </div>
            </header>

            <section className="section tone-missions">
                <header className="section-head">
                    <h2 className="section-title">
                        <ListChecks /> All Missions
                    </h2>

                    {user.role === "parent" && (
                        <button
                            className="btn btn-primary"
                            onClick={() => setShowMissionForm(true)}
                            disabled={loading || !!error}
                        >
                            <Plus size={18} />
                            Create Mission
                        </button>
                    )}
                </header>

                {loading ? (
                    <div className="empty">
                        <p>Loading missions...</p>
                    </div>
                ) : error ? (
                    <div className="empty">
                        <p className="text-red-600">{error}</p>
                    </div>
                ) : missions.length ? (
                    <ul className="row-list">
                        {missions.map((mission) => (
                            <MissionCard
                                key={mission.id}
                                mission={mission}
                                user={user}
                                onUpdated={handleMissionUpdated}
                            />
                        ))}
                    </ul>
                ) : (
                    <div className="empty">
                        <ListChecks />
                        <p>No missions yet.</p>
                    </div>
                )}
            </section>

            {showMissionForm && (
                <CreateMissionForm
                    members={members}
                    onClose={() => setShowMissionForm(false)}
                    onCreated={handleMissionCreated}
                />
            )}
        </AppShell>
    );
}