import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ListChecks, LogOut, Plus, Trophy } from "lucide-react";

import AppShell from "../layouts/AppShell";
import { useAuth } from "../context/useAuth";

import MissionCard from "../components/missions/MissionCard";
import MissionForm from "../components/missions/MissionForm";
import SkeletonList from "../components/SkeletonList";

import {
    deleteMission,
    getMissions,
} from "../services/missionService";

import {
    getMemberXp,
    getMembers,
} from "../services/householdService";

import {
    displayName,
    initialsFor,
    roleLabel,
} from "../utils/profile";

import { LOCALE } from "../utils/dates.js";

import {
    pendingApprovalCount,
    sortByStatus,
    splitOwnMissions,
} from "../utils/missions.js";

function listOf(data) {
    if (Array.isArray(data)) {
        return data;
    }

    if (data && data.results) {
        return data.results;
    }

    return [];
}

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

        async function loadMissions() {
            setLoading(true);
            setError("");

            const results = await Promise.allSettled([
                getMissions(),
                getMembers(),
                getMemberXp(user.id),
            ]);

            if (cancelled) {
                return;
            }

            const missionResult = results[0];
            const memberResult = results[1];
            const xpResult = results[2];

            if (missionResult.status === "fulfilled") {
                setMissions(listOf(missionResult.value));
            } else {
                setError("Couldn't load missions.");
            }

            if (memberResult.status === "fulfilled") {
                setMembers(listOf(memberResult.value));
            }

            if (xpResult.status === "fulfilled") {
                setXp(xpResult.value);
            }

            setLoading(false);
        }

        loadMissions();

        return () => {
            cancelled = true;
        };
    }, [user.id]);

    async function refreshXp() {
        try {
            const data = await getMemberXp(user.id);
            setXp(data);
        } catch {
            // Keep the existing XP display if refreshing fails.
        }
    }

    function handleSaved(saved) {
        setMissions((previous) => {
            const exists = previous.some(
                (mission) => mission.id === saved.id
            );

            if (exists) {
                return previous.map((mission) => {
                    if (mission.id === saved.id) {
                        return saved;
                    }

                    return mission;
                });
            }

            return [saved, ...previous];
        });

        setNotice(`Saved “${saved.title}”.`);
    }

    function handleUpdated(updated) {
        setMissions((previous) =>
            previous.map((mission) => {
                if (mission.id === updated.id) {
                    return updated;
                }

                return mission;
            })
        );

        setError("");
    }

    function handleXpAwarded(result) {
        const badges = result.achievements_unlocked || [];
        const memberName = result.mission.assignee_name ?? "them";

        let message =
            `Approved — ${result.xp_awarded} XP to ${memberName}.`;

        if (badges.length > 0) {
            const badgeNames = badges.map((badge) => badge.name);

            message += ` Unlocked: ${badgeNames.join(", ")}.`;
        }

        setNotice(message);
        refreshXp();
    }

    async function handleDelete(mission) {
        setError("");
        setNotice("");

        try {
            await deleteMission(mission.id);

            setMissions((previous) =>
                previous.filter((entry) => entry.id !== mission.id)
            );

            setNotice(`Deleted “${mission.title}”.`);
        } catch (err) {
            let message = "Couldn't delete this mission.";

            if (
                err.response &&
                err.response.data &&
                err.response.data.detail
            ) {
                message = err.response.data.detail;
            }

            setError(message);
        }
    }

    function openNewMission() {
        setEditing(null);
        setShowForm(true);
    }

    function openEditMission(mission) {
        setEditing(mission);
        setShowForm(true);
    }

    function closeForm() {
        setShowForm(false);
        setEditing(null);
    }

    async function handleSwitchProfile() {
        await switchProfile();

        navigate("/profiles", {
            replace: true,
        });
    }

    async function handleSignOut() {
        await logout();

        navigate("/login", {
            replace: true,
        });
    }

    const today = new Date().toLocaleDateString(LOCALE, {
        weekday: "long",
        month: "long",
        day: "numeric",
    });

    const { mine, household } = splitOwnMissions(missions, user.id);
    const sorted = sortByStatus(missions);

    const pendingCount = pendingApprovalCount(missions);
    const myPendingCount = pendingApprovalCount(mine);
    const householdPendingCount = pendingApprovalCount(household);

    const balance = xp?.xp_balance ?? user.xp_balance ?? 0;

    function missionSection({
        title,
        list,
        empty,
        count,
        alert = false,
        meta = "",
        action = false,
        rows = 4,
    }) {
        let content;

        if (loading) {
            content = (
                <SkeletonList
                    rows={rows}
                    label="Loading missions"
                />
            );
        } else if (list.length > 0) {
            content = (
                <ul className="mission-list">
                    {list.map((mission) => (
                        <MissionCard
                            key={mission.id}
                            mission={mission}
                            user={user}
                            members={members}
                            onUpdated={handleUpdated}
                            onXpAwarded={handleXpAwarded}
                            onEdit={
                                isParent ? openEditMission : undefined
                            }
                            onDeleted={
                                isParent ? handleDelete : undefined
                            }
                        />
                    ))}
                </ul>
            );
        } else {
            content = (
                <div className="empty">
                    <ListChecks />

                    <p className="empty-title">
                        {empty.title}
                    </p>

                    <p className="empty-text">
                        {empty.text}
                    </p>
                </div>
            );
        }

        return (
            <section className="tile tone-missions">
                <header className="tile-head">
                    <h2 className="tile-title">
                        <ListChecks aria-hidden="true" /> {title}
                    </h2>

                    {count > 0 && (
                        <span
                            className="tile-count"
                            data-alert={alert ? "true" : undefined}
                        >
                            {count}
                        </span>
                    )}

                    {meta && (
                        <span className="tile-meta">{meta}</span>
                    )}

                    <span className="tile-rule" />

                    {action && (
                        <button
                            className="btn btn-primary btn-sm"
                            type="button"
                            onClick={openNewMission}
                            disabled={loading}
                        >
                            <Plus size={18} />
                            New mission
                        </button>
                    )}
                </header>

                {content}
            </section>
        );
    }

    return (
        <AppShell
            household={user.household.name}
            member={{
                name: displayName(user),
                initials: initialsFor(user),
                color: user.avatar_color,
                meta: roleLabel(user),
            }}
            counts={{
                missions: isParent ? pendingCount : 0,
            }}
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
                    <span className="deck-eyebrow">
                        Mission board
                    </span>

                    <h1 className="deck-title">
                        Missions
                    </h1>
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

            <section className="wallet tone-xp">
                <div className="wallet-balance">
                    <data className="wallet-amount" value={balance}>
                        {balance}
                    </data>

                    <span className="wallet-unit">XP</span>

                    <p className="wallet-label">
                        to spend
                    </p>
                </div>

                <div className="wallet-level">
                    <div className="meter-label">
                        <span className="level">
                            Lv {xp?.level ?? 1}
                        </span>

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

            {isParent ? (
                <>
                    {missionSection({
                        title: "Your missions",
                        list: mine,
                        count: mine.length,
                        meta: myPendingCount
                            ? `${myPendingCount} waiting for approval`
                            : "",
                        action: true,
                        rows: 3,
                        empty: {
                            title: "Nothing assigned to you",
                            text: "Missions assigned to this profile show up here.",
                        },
                    })}

                    {missionSection({
                        title: "Household missions",
                        list: household,
                        count: household.length,
                        meta: householdPendingCount
                            ? `${householdPendingCount} waiting for approval`
                            : "",
                        rows: 3,
                        empty: {
                            title: "No missions for anyone else",
                            text: "Create one and assign it to another member.",
                        },
                    })}
                </>
            ) : (
                missionSection({
                    title: "All missions",
                    list: sorted,
                    count: pendingCount,
                    alert: true,
                    empty: {
                        title: "No missions yet",
                        text: "New missions from a parent show up here.",
                    },
                })
            )}

            {showForm && (
                <MissionForm
                    mission={editing}
                    members={members}
                    onClose={closeForm}
                    onSaved={handleSaved}
                />
            )}
        </AppShell>
    );
}