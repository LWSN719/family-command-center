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
    const [managingMembers, setManagingMembers] = useState(false);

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
                setMissionsError("Couldn't load missions.");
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

    const today = new Date().toLocaleDateString(LOCALE, {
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

    /* The server has already stored the new role by the time this runs,
       so the roster takes the row it sent back rather than guessing. The
       member themselves picks it up on their next load -- /auth/me/ is
       re-read on mount and on every profile switch -- and their very next
       request already carries it, because authorization reads the stored
       role and not anything cached in the session. */
    const handleRoleChanged = (member) => {
        setMembers((previous) =>
            previous.map((entry) =>
                entry.id === member.id
                    ? { ...entry, role: member.role }
                    : entry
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

    /* ---- The tiles both dashboards are built from ---------------------
       A parent and a child see different things, but they should not
       see two different designs. Each tile is defined once here and
       placed by whichever branch wants it. */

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

            {members.length ? (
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
                <p className="tile-quiet">Just you so far.</p>
            )}

            {/* The code a new member joins with. Parents only: it is the
                household's front door, not a fact for everyone. */}
            {isParent && household?.invite_code && (
                <>
                    <p className="tile-figure-label">Invite code</p>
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

            {/* Only a parent sets where the household is. */}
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

    const missionTile = (title, list, emptyLine) => (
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
                    <span className="tile-count">{list.length}</span>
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

            {missionsLoading ? (
                <SkeletonList rows={2} label="Loading missions" />
            ) : missionsError ? (
                <div className="notice tone-danger" role="alert">
                    <p>{missionsError}</p>
                </div>
            ) : list.length ? (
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
            ) : (
                <p className="tile-quiet">{emptyLine}</p>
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
                /* ---------------- PARENT: run the household ------------
                   Bento, and the order is the argument. Two full-width
                   bands first: the state of the household in figures,
                   then the household itself -- who is in it and how far
                   each of them is round their level, which is what a
                   parent opens this page to see.

                   Under them the working split: what stops if this
                   parent does not act, then everything else, with the
                   reference column (weather, dates) beside it. Columns
                   rather than a free grid down there: see .bento-col. */
                <div className="bento">
                    <section className="tile tile-hero" data-plain="true">
                        <div>
                            <p className="tile-hero-greeting">
                                {awaiting.length
                                    ? `${awaiting.length} ${
                                          awaiting.length === 1
                                              ? "mission needs"
                                              : "missions need"
                                      } your approval.`
                                    : "Everything's handled."}
                            </p>
                            <p className="tile-hero-sub">
                                {open.length
                                    ? `${open.length} open ${
                                          open.length === 1
                                              ? "mission"
                                              : "missions"
                                      } across the household.`
                                    : "No open missions right now."}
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
                                        awaiting.length > 0 ? "true" : undefined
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

                    {/* The household itself, across the full width:
                        every member, their level and how far round it
                        they are. It was a list filed under the weather
                        in the narrow column. */}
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
                                <SkeletonList rows={1} label="Loading approvals" />
                            ) : awaiting.length ? (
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
                                    Nothing to review. Approved missions pay out
                                    right away.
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
                /* ---------------- CHILD: play it -----------------------
                   The same bento as the parent sees, holding what a kid
                   actually came for: their level, their missions, and
                   nothing they cannot act on. */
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
        <div className="roster-member" data-self={isSelf ? "true" : undefined}>
            <span className="xp-ring-wrap">
                <span className="xp-ring xp-ring-md" style={{ "--p": progress }}>
                    <span
                        className="avatar"
                        data-color={member.avatar_color}
                        aria-hidden="true"
                    >
                        {initialsFor(member)}
                    </span>
                </span>

                {level != null && (
                    <span className="xp-ring-level">{level}</span>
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

                {/* The ring says how far round the level they are; this
                    says it again at a size you can read across a room.
                    Only drawn when the API gave us real progress. */}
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
