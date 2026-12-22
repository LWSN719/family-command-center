import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    CalendarDays,
    CloudSun,
    KeyRound,
    ListChecks,
    LogOut,
    ShieldCheck,
    UserCog,
    Users,
    Plus,
} from "lucide-react";

import AppShell from "../layouts/AppShell.jsx";
import { useAuth } from "../context/useAuth";

import LocationSearch from "../components/LocationSearch";
import WeatherWidget from "../components/WeatherWidget";
import HolidayWidget from "../components/HolidayWidget";
import MissionForm from "../components/missions/MissionForm";
import MissionCard from "../components/missions/MissionCard";
import SkeletonList from "../components/SkeletonList";
import AddChildForm from "../components/household/AddChildForm";
import ResetPinForm from "../components/household/ResetPinForm";
import ManageMembers from "../components/household/ManageMembers";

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

import { LOCALE } from "../utils/dates.js";

function listOf(data) {
    if (Array.isArray(data)) {
        return data;
    }

    if (data && data.results) {
        return data.results;
    }

    return [];
}

function greeting(hour) {
    if (hour < 12) {
        return "Good morning";
    }

    if (hour < 18) {
        return "Good afternoon";
    }

    return "Good evening";
}

export default function Dashboard() {
    const { user, logout, switchProfile } = useAuth();
    const navigate = useNavigate();

    const [household, setHousehold] = useState(null);
    const [members, setMembers] = useState([]);
    const [xp, setXp] = useState(null);
    const [memberXp, setMemberXp] = useState({});
    const [weatherRefresh, setWeatherRefresh] = useState(0);

    const [missions, setMissions] = useState([]);
    const [missionsLoading, setMissionsLoading] = useState(true);
    const [missionsError, setMissionsError] = useState("");

    const [showMissionForm, setShowMissionForm] = useState(false);
    const [showAddChildForm, setShowAddChildForm] = useState(false);
    const [resettingPinFor, setResettingPinFor] = useState(null);
    const [managingMembers, setManagingMembers] = useState(false);

    const householdId = user.household?.id;
    const isParent = user.role === "parent";

    useEffect(() => {
        if (!householdId) {
            return;
        }

        let cancelled = false;

        async function loadDashboard() {
            setMissionsLoading(true);
            setMissionsError("");

            const results = await Promise.allSettled([
                getHousehold(householdId),
                getMembers(),
                getMemberXp(user.id),
                getMissions(),
            ]);

            if (cancelled) {
                return;
            }

            const householdResult = results[0];
            const membersResult = results[1];
            const xpResult = results[2];
            const missionsResult = results[3];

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
                setMissionsError("Couldn't load missions.");
            }

            setMissionsLoading(false);

            if (
                user.role === "parent" &&
                membersResult.status === "fulfilled"
            ) {
                const roster = listOf(membersResult.value);

                const requests = roster.map((member) =>
                    getMemberXp(member.id)
                );

                const summaries = await Promise.allSettled(requests);

                if (cancelled) {
                    return;
                }

                const xpSummaries = {};

                for (let i = 0; i < summaries.length; i++) {
                    if (summaries[i].status === "fulfilled") {
                        const memberId = roster[i].id;
                        xpSummaries[memberId] = summaries[i].value;
                    }
                }

                setMemberXp(xpSummaries);
            }
        }

        loadDashboard();

        return () => {
            cancelled = true;
        };
    }, [householdId, user.id, user.role]);

    const today = new Date().toLocaleDateString(LOCALE, {
        weekday: "long",
        month: "long",
        day: "numeric",
    });

    async function handleSwitchProfile() {
        await switchProfile();
        navigate("/profiles", { replace: true });
    }

    async function handleSignOut() {
        await logout();
        navigate("/login", { replace: true });
    }

    function handleChildAdded(child) {
        setMembers((previous) => [...previous, child]);

        setHousehold((previous) => {
            if (!previous) {
                return previous;
            }

            const memberCount =
                previous.member_count ?? members.length;

            return {
                ...previous,
                member_count: memberCount + 1,
            };
        });
    }

    function handlePinReset(member) {
        setMembers((previous) =>
            previous.map((entry) => {
                if (entry.id === member.id) {
                    return {
                        ...entry,
                        has_pin: true,
                    };
                }

                return entry;
            })
        );
    }

    function handleRoleChanged(member) {
        setMembers((previous) =>
            previous.map((entry) => {
                if (entry.id === member.id) {
                    return {
                        ...entry,
                        role: member.role,
                    };
                }

                return entry;
            })
        );
    }

    function handleMissionCreated(mission) {
        setMissions((previous) => [mission, ...previous]);
    }

    function handleMissionUpdated(updatedMission) {
        setMissions((previous) =>
            previous.map((mission) => {
                if (mission.id === updatedMission.id) {
                    return updatedMission;
                }

                return mission;
            })
        );
    }

    const awaiting = missions.filter(
        (mission) => mission.status === "pending_approval"
    );

    const open = missions.filter(
        (mission) =>
            mission.status === "assigned" ||
            mission.status === "rejected"
    );

    const mine = missions.filter(
        (mission) => mission.assignee === user.id
    );

    const myOpen = mine.filter(
        (mission) =>
            mission.status === "assigned" ||
            mission.status === "rejected"
    );

    let progress = 0;

    if (xp && xp.xp_for_next_level) {
        progress = xp.xp_into_level / xp.xp_for_next_level;
    }

    let approvalMessage = "Everything's handled.";

    if (awaiting.length === 1) {
        approvalMessage = "1 mission needs your approval.";
    } else if (awaiting.length > 1) {
        approvalMessage =
            `${awaiting.length} missions need your approval.`;
    }

    let openMessage = "No open missions right now.";

    if (open.length === 1) {
        openMessage = "1 open mission across the household.";
    } else if (open.length > 1) {
        openMessage =
            `${open.length} open missions across the household.`;
    }

    const rosterTile = (
        <section
            className="tile tile-band"
            data-plain="true"
            data-field="true"
        >
            <header className="tile-head">
                <h2 className="tile-title">
                    <Users aria-hidden="true" /> Household
                </h2>

                {isParent && members.length > 0 && (
                    <button
                        className="btn btn-ghost btn-sm"
                        type="button"
                        onClick={() => setManagingMembers(true)}
                    >
                        <UserCog size={15} />
                        Manage members
                    </button>
                )}
            </header>

            {members.length > 0 ? (
                <div className="roster" data-layout="cards">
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
                <p className="tile-quiet">
                    Just you so far.
                </p>
            )}

            {isParent && household?.invite_code && (
                <>
                    <p className="tile-figure-label">
                        Invite code
                    </p>

                    <div className="code-display">
                        <code>{household.invite_code}</code>
                    </div>
                </>
            )}
        </section>
    );

    const weatherTile = (
        <section className="tile tone-weather" data-accent="true">
            <header className="tile-head">
                <h2 className="tile-title">
                    <CloudSun aria-hidden="true" /> Outside
                </h2>
            </header>

            <WeatherWidget refreshKey={weatherRefresh} />

            {isParent && householdId && (
                <LocationSearch
                    householdId={householdId}
                    onLocationSaved={() =>
                        setWeatherRefresh((previous) => previous + 1)
                    }
                />
            )}
        </section>
    );

    const comingUpTile = (
        <section className="tile tone-calendar" data-accent="true">
            <header className="tile-head">
                <h2 className="tile-title">
                    <CalendarDays aria-hidden="true" /> Coming up
                </h2>
            </header>

            <HolidayWidget refreshKey={weatherRefresh} />
        </section>
    );

    function missionTile(title, list, emptyLine) {
        let content;

        if (missionsLoading) {
            content = (
                <SkeletonList rows={2} label="Loading missions" />
            );
        } else if (missionsError) {
            content = (
                <div className="notice tone-danger" role="alert">
                    <p>{missionsError}</p>
                </div>
            );
        } else if (list.length > 0) {
            content = (
                <ul className="mission-list tile-scroll">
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
            );
        } else {
            content = (
                <p className="tile-quiet">{emptyLine}</p>
            );
        }

        return (
            <section
                className="tile tone-missions"
                data-accent="true"
                data-field="true"
            >
                <header className="tile-head">
                    <h2 className="tile-title">
                        <ListChecks aria-hidden="true" /> {title}
                    </h2>

                    {list.length > 0 && (
                        <span className="tile-count">
                            {list.length}
                        </span>
                    )}

                    {isParent && (
                        <button
                            className="btn btn-primary btn-sm"
                            type="button"
                            onClick={() => setShowMissionForm(true)}
                            disabled={missionsLoading}
                        >
                            <Plus size={15} />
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
            current="dashboard"
            household={user.household.name}
            member={{
                name: displayName(user),
                initials: initialsFor(user),
                color: user.avatar_color,
                meta: ROLE_LABEL[user.role] ?? user.role,
                level: xp?.level,
                progress: progress,
            }}
            counts={{
                missions: isParent ? awaiting.length : myOpen.length,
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
                <div className="bento">
                    <section
                        className="tile tile-hero"
                        data-plain="true"
                    >
                        <div>
                            <p className="tile-hero-greeting">
                                {approvalMessage}
                            </p>

                            <p className="tile-hero-sub">
                                {openMessage}
                            </p>
                        </div>

                        <div className="tile-figures">
                            <div className="tile-figure">
                                <span className="tile-figure-value">
                                    {members.length}
                                </span>

                                <span className="tile-figure-label">
                                    In the household
                                </span>
                            </div>

                            <div className="tile-figure">
                                <span className="tile-figure-value">
                                    {open.length}
                                </span>

                                <span className="tile-figure-label">
                                    Missions open
                                </span>
                            </div>

                            <div className="tile-figure">
                                <span
                                    className="tile-figure-value"
                                    data-alert={
                                        awaiting.length > 0
                                            ? "true"
                                            : undefined
                                    }
                                >
                                    {awaiting.length}
                                </span>

                                <span className="tile-figure-label">
                                    Waiting on you
                                </span>
                            </div>
                        </div>
                    </section>

                    {rosterTile}

                    <div className="bento-col" data-span="8">
                        <section
                            className="tile tone-missions"
                            data-accent="true"
                            data-field="true"
                        >
                            <header className="tile-head">
                                <h2 className="tile-title">
                                    <ShieldCheck aria-hidden="true" />
                                    Waiting for your approval
                                </h2>

                                {awaiting.length > 0 && (
                                    <span className="tile-count">
                                        {awaiting.length}
                                    </span>
                                )}
                            </header>

                            {missionsLoading ? (
                                <SkeletonList
                                    rows={1}
                                    label="Loading approvals"
                                />
                            ) : awaiting.length > 0 ? (
                                <ul className="mission-list tile-scroll">
                                    {awaiting.map((mission) => (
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
                                <p className="tile-quiet">
                                    Nothing to review. Approved missions
                                    pay out right away.
                                </p>
                            )}
                        </section>

                        {missionTile(
                            "Everything else",
                            open,
                            "No open missions. Create one to get the household moving."
                        )}
                    </div>

                    <div className="bento-col" data-span="4">
                        {weatherTile}
                        {comingUpTile}
                    </div>
                </div>
            ) : (
                <div className="bento">
                    <div className="bento-col" data-span="8">
                        <section
                            className="tile tile-hero hero-progress"
                            data-plain="true"
                        >
                            <span className="xp-ring-wrap">
                                <span
                                    className="xp-ring xp-ring-xl"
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

                                <span className="xp-ring-level">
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
                                                ? `${xp.xp_for_next_level - xp.xp_into_level} to level ${xp.level + 1}`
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

                        {missionTile(
                            "Your missions",
                            mine,
                            "Nothing assigned to you right now."
                        )}
                    </div>

                    <div className="bento-col" data-span="4">
                        {weatherTile}
                        {rosterTile}
                        {comingUpTile}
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

            {managingMembers && (
                <ManageMembers
                    members={members}
                    currentUser={user}
                    onClose={() => setManagingMembers(false)}
                    onRoleChanged={handleRoleChanged}
                />
            )}
        </AppShell>
    );
}

function RosterMember({ member, summary, isSelf, onResetPin }) {
    const level = summary?.level ?? member.level;
    const balance = summary?.xp_balance ?? member.xp_balance;

    let progress = 0;

    if (summary && summary.xp_for_next_level) {
        progress =
            summary.xp_into_level / summary.xp_for_next_level;
    }

    return (
        <div
            className="roster-member"
            data-self={isSelf ? "true" : undefined}
        >
            <span className="xp-ring-wrap">
                <span
                    className="xp-ring xp-ring-md"
                    style={{ "--p": progress }}
                >
                    <span
                        className="avatar"
                        data-color={member.avatar_color}
                        aria-hidden="true"
                    >
                        {initialsFor(member)}
                    </span>
                </span>

                {level != null && (
                    <span className="xp-ring-level">
                        {level}
                    </span>
                )}
            </span>

            <div className="roster-main">
                <p className="roster-name">
                    {member.display_name ?? displayName(member)}

                    {isSelf && (
                        <span className="roster-role">You</span>
                    )}
                </p>

                <p className="roster-role">
                    {ROLE_LABEL[member.role] ?? member.role}
                </p>

                {summary != null && (
                    <span
                        className="roster-bar"
                        style={{ "--p": progress }}
                        aria-hidden="true"
                    />
                )}
            </div>

            <div className="roster-stat">
                {balance != null && (
                    <span className="roster-xp">
                        {balance}
                    </span>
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