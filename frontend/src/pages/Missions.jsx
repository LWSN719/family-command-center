import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ListChecks, LogOut, Plus, Trophy } from "lucide-react";

import AppShell from "../layouts/AppShell";
import { useAuth } from "../context/AuthContext";
import MissionCard from "../components/missions/MissionCard";
import MissionForm from "../components/missions/MissionForm";
import SkeletonList from "../components/SkeletonList";

import {
    deleteMission,
    getMissions,
} from "../services/missionService";
import { getMemberXp, getMembers } from "../services/householdService";
import { displayName, initialsFor, roleLabel } from "../utils/profile";

function listOf(data) {
    return Array.isArray(data) ? data : (data?.results ?? []);
}

// Open work first, finished work last -- the order a family reads it in.
const STATUS_ORDER = {
    pending_approval: 0,
    assigned: 1,
    rejected: 2,
    expired: 3,
    approved: 4,
};

/**
 * Every mission in the household, with the actions each role may take.
 *
 * Who sees what is the API's call, not this page's: a child's GET
 * /api/missions/ already returns only their own plus the unassigned pool,
 * and every parent-only route 403s for a child. The role checks here only
 * keep the UI from offering a button that is going to be refused.
 *
 * XP is awarded by the approve endpoint, which returns the assignee's new
 * totals and any badge it unlocked -- so the wallet and the celebration
 * both come from the server, never from arithmetic done here.
 */
export default function Missions() {
    const { user, logout, switchProfile } = useAuth();
    const navigate = useNavigate();

    const [missions, setMissions] = useState([]);
    const [members, setMembers] = useState([]);
    const [xp, setXp] = useState(null);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");

    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState(null);

    const isParent = user.role === "parent";

    useEffect(() => {
        let cancelled = false;

        const load = async () => {
            setLoading(true);
            setError("");

            const [missionResult, memberResult, xpResult] =
                await Promise.allSettled([
                    getMissions(),
                    getMembers(),
                    getMemberXp(user.id),
                ]);

            if (cancelled) return;

            if (missionResult.status === "fulfilled") {
                setMissions(listOf(missionResult.value));
            } else {
                setError("Unable to load missions.");
            }

            if (memberResult.status === "fulfilled") {
                setMembers(listOf(memberResult.value));
            }

            if (xpResult.status === "fulfilled") {
                setXp(xpResult.value);
            }

            setLoading(false);
        };

        load();

        return () => {
            cancelled = true;
        };
    }, [user.id]);

    const refreshXp = async () => {
        try {
            setXp(await getMemberXp(user.id));
        } catch {
            // The wallet is a read-out, not the source of truth; a failure
            // here must not bury the action that just succeeded.
        }
    };

    const handleSaved = (saved) => {
        setMissions((previous) =>
            previous.some((mission) => mission.id === saved.id)
                ? previous.map((mission) =>
                      mission.id === saved.id ? saved : mission
                  )
                : [saved, ...previous]
        );
        setNotice(`Saved “${saved.title}”.`);
    };

    const handleUpdated = (updated) => {
        setMissions((previous) =>
            previous.map((mission) =>
                mission.id === updated.id ? updated : mission
            )
        );
        setError("");
    };

    /** Fired after an approval, with the award the server reported. */
    const handleXpAwarded = (result) => {
        const badges = result.achievements_unlocked ?? [];

        setNotice(
            `Approved — ${result.xp_awarded} XP to ` +
                `${result.mission.assignee_name ?? "them"}.` +
                (badges.length
                    ? ` Unlocked: ${badges.map((b) => b.name).join(", ")}.`
                    : "")
        );

        // The approver is never the earner, but their own level could have
        // moved for other reasons while this page was open.
        refreshXp();
    };

    const handleDelete = async (mission) => {
        setError("");
        setNotice("");

        try {
            await deleteMission(mission.id);
            setMissions((previous) =>
                previous.filter((entry) => entry.id !== mission.id)
            );
            setNotice(`Deleted “${mission.title}”.`);
        } catch (err) {
            setError(
                err.response?.data?.detail || "Could not delete this mission."
            );
        }
    };

    const handleSwitchProfile = async () => {
        await switchProfile();
        navigate("/profiles", { replace: true });
    };

    const handleSignOut = async () => {
        await logout();
        navigate("/login", { replace: true });
    };

    const today = new Date().toLocaleDateString(undefined, {
        weekday: "long",
        month: "long",
        day: "numeric",
    });

    const sorted = [...missions].sort(
        (a, b) =>
            (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9)
    );

    const pendingCount = missions.filter(
        (mission) => mission.status === "pending_approval"
    ).length;

    const balance = xp?.xp_balance ?? user.xp_balance ?? 0;

    return (
        <AppShell
            household={user.household.name}
            member={{
                name: displayName(user),
                initials: initialsFor(user),
                color: user.avatar_color,
                meta: roleLabel(user),
            }}
            counts={{ missions: isParent ? pendingCount : 0 }}
            today={today}
            onSwitchProfile={handleSwitchProfile}
            topbarActions={
                <button
                    className="btn btn-ghost btn-icon"
                    onClick={handleSignOut}
                    aria-label="Sign out of the household"
                    title="Sign out of the household"
                >
                    <LogOut />
                </button>
            }
        >
            <header className="deck-head">
                <div>
                    <span className="deck-eyebrow">Mission board</span>
                    <h1 className="deck-title">Missions</h1>
                </div>
            </header>

            {error && (
                <div className="notice tone-danger" role="alert">
                    <p>{error}</p>
                </div>
            )}

            {notice && (
                <div className="notice tone-success" role="status">
                    <Trophy />
                    <p>{notice}</p>
                </div>
            )}

            <section className="wallet">
                <div className="wallet-balance">
                    <data className="wallet-amount" value={balance}>
                        {balance}
                    </data>
                    <span className="wallet-unit">XP</span>
                    <p className="wallet-label">to spend</p>
                </div>

                <div className="wallet-level">
                    <div className="meter-label">
                        <span className="level">Lv {xp?.level ?? 1}</span>

                        {xp ? (
                            <span>
                                {xp.xp_into_level} / {xp.xp_for_next_level} to
                                Lv {xp.level + 1}
                            </span>
                        ) : (
                            <span className="placeholder w-24" />
                        )}
                    </div>

                    <progress
                        className="meter meter-xp"
                        value={xp ? xp.xp_into_level : 0}
                        max={xp ? xp.xp_for_next_level : 1}
                    >
                        {xp
                            ? `${xp.xp_into_level} of ${xp.xp_for_next_level}`
                            : "Loading"}
                    </progress>
                </div>
            </section>

            <section className="block">
                <header className="block-head">
                    <h2 className="block-title">
                        <ListChecks aria-hidden="true" /> All missions
                    </h2>

                    {pendingCount > 0 && (
                        <span className="block-count" data-alert="true">
                            {pendingCount}
                        </span>
                    )}

                    <span className="block-rule" />

                    {isParent && (
                        <button
                            className="btn btn-primary btn-sm"
                            type="button"
                            onClick={() => {
                                setEditing(null);
                                setShowForm(true);
                            }}
                            disabled={loading}
                        >
                            <Plus size={18} />
                            New mission
                        </button>
                    )}
                </header>

                {loading ? (
                    <SkeletonList rows={4} label="Loading missions" />
                ) : sorted.length ? (
                    <ul className="mission-list">
                        {sorted.map((mission) => (
                            <MissionCard
                                key={mission.id}
                                mission={mission}
                                user={user}
                                members={members}
                                onUpdated={handleUpdated}
                                onXpAwarded={handleXpAwarded}
                                onEdit={
                                    isParent
                                        ? (target) => {
                                              setEditing(target);
                                              setShowForm(true);
                                          }
                                        : undefined
                                }
                                onDeleted={isParent ? handleDelete : undefined}
                            />
                        ))}
                    </ul>
                ) : (
                    <div className="empty">
                        <ListChecks />
                        <p className="empty-title">No missions yet</p>
                        <p className="empty-text">
                            {isParent
                                ? "Create one and assign it to someone."
                                : "New missions from a parent show up here."}
                        </p>
                    </div>
                )}
            </section>

            {showForm && (
                <MissionForm
                    mission={editing}
                    members={members}
                    onClose={() => {
                        setShowForm(false);
                        setEditing(null);
                    }}
                    onSaved={handleSaved}
                />
            )}
        </AppShell>
    );
}
