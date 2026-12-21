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
import { getMemberXp, getMembers } from "../services/householdService";
import { displayName, initialsFor, roleLabel } from "../utils/profile";
import { LOCALE } from "../utils/dates.js";
import {
    pendingApprovalCount,
    sortByStatus,
    splitOwnMissions,
} from "../utils/missions.js";

function listOf(data) {
    return Array.isArray(data) ? data : (data?.results ?? []);
}

/**
 * Every mission in the household, with the actions each role may take.
 *
 * A parent reads two lists: the missions assigned to the profile they are
 * signed in as, then everyone else's -- a partition of the same data, so
 * nothing is listed twice and nothing is lost. The unassigned pool sits in
 * the household list, since it is not yet anyone's. A child still sees the
 * one list the API gives them.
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
                setError("Couldn't load missions.");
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
                err.response?.data?.detail || "Couldn't delete this mission."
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

    const today = new Date().toLocaleDateString(LOCALE, {
        weekday: "long",
        month: "long",
        day: "numeric",
    });

    // One pass, two lists: a mission is either this parent's or the rest of
    // the household's, never both. A child reads the single sorted list.
    const { mine, household } = splitOwnMissions(missions, user.id);
    const sorted = sortByStatus(missions);

    const pendingCount = pendingApprovalCount(missions);

    const balance = xp?.xp_balance ?? user.xp_balance ?? 0;

    /** One tile of missions: the shared header, list and empty state. */
    const missionSection = ({
        title,
        list,
        empty,
        count,
        alert = false,
        meta = "",
        action = false,
        rows = 4,
    }) => (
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

                {meta && <span className="tile-meta">{meta}</span>}

                <span className="tile-rule" />

                {action && (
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
                <SkeletonList rows={rows} label="Loading missions" />
            ) : list.length ? (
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
                    <p className="empty-title">{empty.title}</p>
                    <p className="empty-text">{empty.text}</p>
                </div>
            )}
        </section>
    );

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

            <section className="wallet tone-xp">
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

            {isParent ? (
                <>
                    {missionSection({
                        title: "Your missions",
                        list: mine,
                        count: mine.length,
                        meta: pendingApprovalCount(mine)
                            ? `${pendingApprovalCount(mine)} waiting for approval`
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
                        meta: pendingApprovalCount(household)
                            ? `${pendingApprovalCount(household)} waiting for approval`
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
