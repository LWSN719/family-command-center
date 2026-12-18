import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    CloudSun,
    KeyRound,
    ListChecks,
    LogOut,
    ShieldCheck,
    Users,
    Plus,
} from "lucide-react";

import AppShell from "../layouts/AppShell.jsx";
import { useAuth } from "../context/AuthContext";
import LocationSearch from "../components/LocationSearch";
import WeatherWidget from "../components/WeatherWidget";
import HolidayWidget from "../components/HolidayWidget";
import MissionForm from "../components/missions/MissionForm";
import MissionCard from "../components/missions/MissionCard";
import SkeletonList from "../components/SkeletonList";
import AddChildForm from "../components/household/AddChildForm";
import ResetPinForm from "../components/household/ResetPinForm";

import {
    getHousehold,
    getMembers,
    getMemberXp,
} from "../services/householdService";

import { getMissions } from "../services/missionService";
import {
    ROLE_LABEL,
    displayName,
    initialsFor,
} from "../utils/profile";

function listOf(data) {
    return Array.isArray(data) ? data : (data?.results ?? []);
}

function greeting(hour) {
    if (hour < 12) return "Good morning";
    if (hour < 18) return "Good afternoon";
    return "Good evening";
}

export default function Dashboard() {
    const { user, logout, switchProfile } = useAuth();
    const navigate = useNavigate();

    const [household, setHousehold] = useState(null);
    const [members, setMembers] = useState([]);
    const [xp, setXp] = useState(null);
    // Real per-level progress for every member, keyed by id. The
    // members list carries level and balance but not progress into
    // the level, and that curve belongs to the backend -- so we ask
    // it per member rather than reimplementing the maths here.
    const [memberXp, setMemberXp] = useState({});
    const [weatherRefresh, setWeatherRefresh] = useState(0);

    const [missions, setMissions] = useState([]);
    const [missionsLoading, setMissionsLoading] = useState(true);
    const [missionsError, setMissionsError] = useState("");
    const [showMissionForm, setShowMissionForm] = useState(false);
    const [showAddChildForm, setShowAddChildForm] = useState(false);
    // The child whose PIN a parent is resetting, if any.
    const [resettingPinFor, setResettingPinFor] = useState(null);

    const householdId = user.household?.id;

    useEffect(() => {
        if (!householdId) return;

        let cancelled = false;

        const load = async () => {
            setMissionsLoading(true);
            setMissionsError("");

            const [
                householdResult,
                membersResult,
                xpResult,
                missionsResult,
            ] = await Promise.allSettled([
                getHousehold(householdId),
                getMembers(),
                getMemberXp(user.id),
                getMissions(),
            ]);

            if (cancelled) return;

            if (householdResult.status === "fulfilled") {
                setHousehold(householdResult.value);
            }

            if (membersResult.status === "fulfilled") {
                setMembers(listOf(membersResult.value));
            }

            if (xpResult.status === "fulfilled") {
                setXp(xpResult.value);
            }

            if (missionsResult.status === "fulfilled") {
                setMissions(listOf(missionsResult.value));
            } else {
                setMissionsError("Unable to load missions.");
            }

            setMissionsLoading(false);

            if (
                user.role === "parent" &&
                membersResult.status === "fulfilled"
            ) {
                const roster = listOf(membersResult.value);

                const summaries = await Promise.allSettled(
                    roster.map((member) => getMemberXp(member.id))
                );

                if (cancelled) return;

                setMemberXp(
                    Object.fromEntries(
                        summaries.flatMap((result, index) =>
                            result.status === "fulfilled"
                                ? [[roster[index].id, result.value]]
                                : []
                        )
                    )
                );
            }
        };

        load();

        return () => {
            cancelled = true;
        };
    }, [householdId, user.id, user.role]);

    const today = new Date().toLocaleDateString(undefined, {
        weekday: "long",
        month: "long",
        day: "numeric",
    });

    // Back to "Who's using the app?" with the household still unlocked.
    const handleSwitchProfile = async () => {
        await switchProfile();
        navigate("/profiles", { replace: true });
    };

    const handleSignOut = async () => {
        await logout();
        navigate("/login", { replace: true });
    };

    const handleChildAdded = (child) => {
        setMembers((prev) => [...prev, child]);

        setHousehold((prev) =>
            prev
                ? {
                    ...prev,
                    member_count:
                        (prev.member_count ?? members.length) + 1,
                }
                : prev
        );
    };

    const handlePinReset = (member) => {
        setMembers((previous) =>
            previous.map((entry) =>
                entry.id === member.id ? { ...entry, has_pin: true } : entry
            )
        );
    };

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


    // ---- Derived, all from data the API already returned ---------------
    const isParent = user.role === "parent";

    const awaiting = missions.filter(
        (mission) => mission.status === "pending_approval"
    );
    const open = missions.filter((mission) =>
        ["assigned", "rejected"].includes(mission.status)
    );
    const mine = missions.filter((mission) => mission.assignee === user.id);
    const myOpen = mine.filter((mission) =>
        ["assigned", "rejected"].includes(mission.status)
    );

    // A child's own standing; a parent sees the whole roster instead.
    const progress = xp
        ? xp.xp_for_next_level
            ? xp.xp_into_level / xp.xp_for_next_level
            : 0
        : 0;

    const rosterBlock = (
        <section className="block">
            <header className="block-head">
                <h2 className="block-title">
                    <Users aria-hidden="true" /> Household
                </h2>
                <span className="block-rule" />
            </header>

            {members.length ? (
                <div className="roster">
                    {members.map((member) => (
                        <RosterMember
                            key={member.id}
                            member={member}
                            summary={memberXp[member.id]}
                            isSelf={member.id === user.id}
                            onResetPin={
                                isParent && member.role === "child"
                                    ? () => setResettingPinFor(member)
                                    : undefined
                            }
                        />
                    ))}
                </div>
            ) : (
                <p className="quiet">Just you so far.</p>
            )}
        </section>
    );

    const aside = (
        <aside className="aside-stack">
            <div className="aside-block">
                <p className="aside-label">
                    <CloudSun aria-hidden="true" /> Outside
                </p>

                <WeatherWidget refreshKey={weatherRefresh} />

                {isParent && householdId && (
                    <LocationSearch
                        householdId={householdId}
                        onLocationSaved={() =>
                            setWeatherRefresh((previous) => previous + 1)
                        }
                    />
                )}
            </div>

            <div className="aside-block">
                <p className="aside-label">Coming up</p>
                <HolidayWidget refreshKey={weatherRefresh} />
            </div>

            {isParent && household?.invite_code && (
                <div className="aside-block">
                    <p className="aside-label">Invite code</p>
                    <div className="code-display">
                        <code>{household.invite_code}</code>
                    </div>
                </div>
            )}
        </aside>
    );

    const missionBlock = (title, list, emptyLine) => (
        <section className="block">
            <header className="block-head">
                <h2 className="block-title">
                    <ListChecks aria-hidden="true" /> {title}
                </h2>

                {list.length > 0 && (
                    <span className="block-count">{list.length}</span>
                )}

                <span className="block-rule" />

                {isParent && (
                    <button
                        className="btn btn-primary btn-sm"
                        type="button"
                        onClick={() => setShowMissionForm(true)}
                        disabled={missionsLoading}
                    >
                        <Plus size={16} />
                        New mission
                    </button>
                )}
            </header>

            {missionsLoading ? (
                <SkeletonList rows={2} label="Loading missions" />
            ) : missionsError ? (
                <div className="notice tone-danger" role="alert">
                    <p>{missionsError}</p>
                </div>
            ) : list.length ? (
                <ul className="mission-list">
                    {list.map((mission) => (
                        <MissionCard
                            key={mission.id}
                            mission={mission}
                            user={user}
                            members={members}
                            onUpdated={handleMissionUpdated}
                        />
                    ))}
                </ul>
            ) : (
                <p className="quiet">{emptyLine}</p>
            )}
        </section>
    );

    return (
        <AppShell
            current="dashboard"
            household={user.household.name}
            member={{
                name: displayName(user),
                initials: initialsFor(user),
                color: user.avatar_color,
                meta: ROLE_LABEL[user.role] ?? user.role,
                level: xp?.level,
                progress,
            }}
            counts={{ missions: isParent ? awaiting.length : myOpen.length }}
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
                        {isParent ? "Command deck" : "Quest log"}
                    </span>

                    <h1 className="deck-title">
                        {greeting(new Date().getHours())},{" "}
                        {user.first_name || user.username}
                    </h1>
                </div>

                {isParent && (
                    <button
                        className="btn btn-secondary"
                        type="button"
                        onClick={() => setShowAddChildForm(true)}
                        disabled={!householdId}
                    >
                        <Plus size={16} />
                        Add a child
                    </button>
                )}
            </header>

            {isParent ? (
                /* ---------------- PARENT: run the household ------------ */
                <div className="stack">
                    <div className="status-strip">
                        <div className="status-figure">
                            <span className="status-figure-value">
                                {members.length}
                            </span>
                            <span className="status-figure-label">
                                In the household
                            </span>
                        </div>

                        <div className="status-figure">
                            <span className="status-figure-value">
                                {open.length}
                            </span>
                            <span className="status-figure-label">
                                Missions open
                            </span>
                        </div>

                        <div className="status-figure">
                            <span
                                className="status-figure-value"
                                data-alert={
                                    awaiting.length > 0 ? "true" : undefined
                                }
                            >
                                {awaiting.length}
                            </span>
                            <span className="status-figure-label">
                                Waiting on you
                            </span>
                        </div>
                    </div>

                    <div className="deck">
                        <div className="stack">
                            {/* The parent's actual job comes first. */}
                            <section className="block">
                                <header className="block-head">
                                    <h2 className="block-title">
                                        <ShieldCheck aria-hidden="true" />
                                        Waiting for your approval
                                    </h2>

                                    {awaiting.length > 0 && (
                                        <span
                                            className="block-count"
                                            data-alert="true"
                                        >
                                            {awaiting.length}
                                        </span>
                                    )}

                                    <span className="block-rule" />
                                </header>

                                {missionsLoading ? (
                                    <SkeletonList
                                        rows={1}
                                        label="Loading approvals"
                                    />
                                ) : awaiting.length ? (
                                    <ul className="mission-list">
                                        {awaiting.map((mission) => (
                                            <MissionCard
                                                key={mission.id}
                                                mission={mission}
                                                user={user}
                                                members={members}
                                                onUpdated={
                                                    handleMissionUpdated
                                                }
                                            />
                                        ))}
                                    </ul>
                                ) : (
                                    <p className="quiet">
                                        Nothing to review. Approved missions
                                        pay out straight away.
                                    </p>
                                )}
                            </section>

                            {missionBlock(
                                "Everything else",
                                open,
                                "No open missions. Create one to get the household moving."
                            )}
                        </div>

                        <div className="stack">
                            {rosterBlock}

                            {aside}
                        </div>
                    </div>
                </div>
            ) : (
                /* ---------------- CHILD: play it ----------------------- */
                <div className="stack">
                    <section className="hero-progress">
                        <span className="ring-wrap">
                            <span
                                className="ring ring-xl"
                                style={{ "--p": progress }}
                            >
                                <span
                                    className="avatar"
                                    data-color={user.avatar_color}
                                    aria-hidden="true"
                                >
                                    {initialsFor(user)}
                                </span>
                            </span>

                            <span className="ring-level">
                                {xp?.level ?? 1}
                            </span>
                        </span>

                        <div>
                            <div className="hero-figures">
                                <div className="hero-figure">
                                    <span
                                        className="hero-figure-value"
                                        data-xp="true"
                                    >
                                        {xp?.xp_balance ??
                                            user.xp_balance ??
                                            0}
                                    </span>
                                    <span className="hero-figure-label">
                                        To spend
                                    </span>
                                </div>

                                <div className="hero-figure">
                                    <span className="hero-figure-value">
                                        {xp?.xp_lifetime ??
                                            user.xp_total ??
                                            0}
                                    </span>
                                    <span className="hero-figure-label">
                                        Earned all time
                                    </span>
                                </div>

                                <div className="hero-figure">
                                    <span className="hero-figure-value">
                                        {myOpen.length}
                                    </span>
                                    <span className="hero-figure-label">
                                        Missions to do
                                    </span>
                                </div>
                            </div>

                            <div className="hero-track">
                                <div className="meter-label">
                                    <span>
                                        {xp
                                            ? `${xp.xp_into_level} / ${xp.xp_for_next_level} XP`
                                            : "\u00a0"}
                                    </span>
                                    <span>
                                        {xp
                                            ? `${
                                                  xp.xp_for_next_level -
                                                  xp.xp_into_level
                                              } to level ${xp.level + 1}`
                                            : "\u00a0"}
                                    </span>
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
                        </div>
                    </section>

                    <div className="deck">
                        {missionBlock(
                            "Your missions",
                            mine,
                            "Nothing assigned to you right now."
                        )}

                        <div className="stack">
                            {rosterBlock}
                            {aside}
                        </div>
                    </div>
                </div>
            )}

            {showAddChildForm && householdId && isParent && (
                <AddChildForm
                    householdId={householdId}
                    onClose={() => setShowAddChildForm(false)}
                    onSuccess={handleChildAdded}
                />
            )}

            {showMissionForm && (
                <MissionForm
                    members={members}
                    onClose={() => setShowMissionForm(false)}
                    onSaved={handleMissionCreated}
                />
            )}

            {resettingPinFor && (
                <ResetPinForm
                    member={resettingPinFor}
                    onClose={() => setResettingPinFor(null)}
                    onSuccess={handlePinReset}
                />
            )}
        </AppShell>
    );
}

/**
 * One member in the household roster.
 *
 * XP and level come from the members endpoint, which withholds them from
 * a child looking at anybody but themselves -- so when they are null the
 * row simply shows the person, with no invented numbers.
 */
function RosterMember({ member, summary, isSelf, onResetPin }) {
    const level = summary?.level ?? member.level;
    const balance = summary?.xp_balance ?? member.xp_balance;

    // Only draw a ring we can fill honestly. Without the summary there is
    // no progress to show, so the avatar stands on its own.
    const progress =
        summary && summary.xp_for_next_level
            ? summary.xp_into_level / summary.xp_for_next_level
            : 0;

    return (
        <div className="roster-member">
            <span className="ring-wrap">
                <span className="ring ring-sm" style={{ "--p": progress }}>
                    <span
                        className="avatar"
                        data-color={member.avatar_color}
                        aria-hidden="true"
                    >
                        {initialsFor(member)}
                    </span>
                </span>

                {level != null && (
                    <span className="ring-level">{level}</span>
                )}
            </span>

            <div className="roster-main">
                <p className="roster-name">
                    {member.display_name ?? displayName(member)}
                    {isSelf && <span className="roster-role">You</span>}
                </p>

                <p className="roster-role">
                    {ROLE_LABEL[member.role] ?? member.role}
                </p>
            </div>

            <div className="roster-stat">
                {balance != null && (
                    <span className="roster-xp">{balance}</span>
                )}

                {summary && (
                    <span className="roster-next">
                        {summary.xp_for_next_level - summary.xp_into_level} to
                        Lv {summary.level + 1}
                    </span>
                )}

                {onResetPin && (
                    <button
                        className="btn btn-ghost btn-sm"
                        type="button"
                        onClick={onResetPin}
                    >
                        <KeyRound size={14} />
                        {member.has_pin ? "Reset PIN" : "Set PIN"}
                    </button>
                )}
            </div>
        </div>
    );
}
