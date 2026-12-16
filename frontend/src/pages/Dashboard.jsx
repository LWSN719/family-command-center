import { useEffect, useState } from "react";
import {
    CalendarDays,
    CloudSun,
    KeyRound,
    ListChecks,
    LogOut,
    Users,
    Plus,
} from "lucide-react";

import AppShell from "../layouts/AppShell.jsx";
import { useAuth } from "../context/AuthContext";
import LocationSearch from "../components/LocationSearch";
import WeatherWidget from "../components/WeatherWidget";
import HolidayWidget from "../components/HolidayWidget";
import CreateMissionForm from "../components/missions/CreateMissionForm";

import {
    getHousehold,
    getMembers,
    getMemberXp,
} from "../services/householdService";

import { getMissions } from "../services/missionService";

const ROLE_LABEL = { parent: "Parent", child: "Child" };

function listOf(data) {
    return Array.isArray(data) ? data : (data?.results ?? []);
}

function initialsFor(person) {
    const first = person.first_name?.trim();
    const last = person.last_name?.trim();

    if (first || last) {
        return `${first?.[0] ?? ""}${last?.[0] ?? ""}`.toUpperCase();
    }

    return person.username.slice(0, 2).toUpperCase();
}

function displayName(person) {
    const full = [person.first_name, person.last_name]
        .filter(Boolean)
        .join(" ")
        .trim();

    return full || person.username;
}

function greeting(hour) {
    if (hour < 12) return "Good morning";
    if (hour < 18) return "Good afternoon";
    return "Good evening";
}

export default function Dashboard() {
    const { user, logout } = useAuth();

    const [household, setHousehold] = useState(null);
    const [members, setMembers] = useState([]);
    const [xp, setXp] = useState(null);
    const [weatherRefresh, setWeatherRefresh] = useState(0);

    const [missions, setMissions] = useState([]);
    const [missionsLoading, setMissionsLoading] = useState(true);
    const [missionsError, setMissionsError] = useState("");
    const [showMissionForm, setShowMissionForm] = useState(false);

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
        };

        load();

        return () => {
            cancelled = true;
        };
    }, [householdId, user.id]);

    const today = new Date().toLocaleDateString(undefined, {
        weekday: "long",
        month: "long",
        day: "numeric",
    });

    const handleMissionCreated = (mission) => {
        setMissions((prev) => [mission, ...prev]);
    };

    return (
        <AppShell
            current="dashboard"
            household={user.household.name}
            member={{
                name: displayName(user),
                initials: initialsFor(user),
                color: user.avatar_color,
                meta: ROLE_LABEL[user.role] ?? user.role,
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
                    <h1 className="page-title">
                        {greeting(new Date().getHours())},{" "}
                        {user.first_name || user.username}
                    </h1>

                    <p className="page-subtitle">
                        {user.household.name}
                        {household?.member_count
                            ? ` · ${household.member_count} ${
                                  household.member_count === 1
                                      ? "member"
                                      : "members"
                              }`
                            : null}
                    </p>
                </div>
            </header>

            <div className="layout-split">
                <div className="stack">
                    <section className="section tone-missions">
                        <header className="section-head">
                            <h2 className="section-title">
                                <ListChecks /> Missions
                            </h2>

                            {user.role === "parent" && (
                                <button
                                    className="btn btn-primary"
                                    onClick={() =>
                                        setShowMissionForm(true)
                                    }
                                    disabled={missionsLoading}
                                >
                                    <Plus size={18} />
                                    Create Mission
                                </button>
                            )}
                        </header>

                        {missionsLoading ? (
                            <div className="empty">
                                <ListChecks />
                                <p>Loading missions...</p>
                            </div>
                        ) : missionsError ? (
                            <div className="empty">
                                <p className="text-red-600">
                                    {missionsError}
                                </p>
                            </div>
                        ) : missions.length ? (
                            <ul className="row-list">
                                {missions.map((mission) => (
                                    <li
                                        className="row"
                                        key={mission.id}
                                    >
                                        <div className="row-main">
                                            <p className="row-title">
                                                {mission.title}
                                            </p>

                                            {mission.description && (
                                                <p className="row-meta">
                                                    {mission.description}
                                                </p>
                                            )}

                                            <p className="row-meta">
                                                {mission.assignee_name ||
                                                    "Unassigned"}
                                            </p>

                                            <p className="row-meta capitalize">
                                                {mission.status?.replaceAll(
                                                    "_",
                                                    " "
                                                )}
                                            </p>
                                        </div>

                                        <div className="row-end">
                                            <span className="xp">
                                                {mission.xp_value} XP
                                            </span>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <div className="empty">
                                <ListChecks />
                                <p>No missions yet.</p>

                                <p className="text-sm">
                                    {user.role === "parent"
                                        ? "Create a mission to get started."
                                        : "Your missions will appear here."}
                                </p>
                            </div>
                        )}
                    </section>

                    <section className="section tone-neutral">
                        <header className="section-head">
                            <h2 className="section-title">
                                <Users /> Household
                            </h2>

                            <span className="section-meta">
                                {members.length
                                    ? `${members.length} ${
                                          members.length === 1
                                              ? "member"
                                              : "members"
                                      }`
                                    : null}
                            </span>
                        </header>

                        {members.length ? (
                            <ul className="row-list">
                                {members.map((member) => (
                                    <li
                                        className="row"
                                        key={member.id}
                                    >
                                        <span
                                            className="avatar"
                                            data-color={member.avatar_color}
                                            aria-hidden="true"
                                        >
                                            {initialsFor(member)}
                                        </span>

                                        <div className="row-main">
                                            <p className="row-title">
                                                {member.display_name ??
                                                    displayName(member)}
                                            </p>

                                            <p className="row-meta">
                                                {ROLE_LABEL[member.role] ??
                                                    member.role}
                                            </p>
                                        </div>

                                        <div className="row-end">
                                            {member.level != null && (
                                                <span className="level">
                                                    Lv {member.level}
                                                </span>
                                            )}
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <div className="empty">
                                <Users />
                                <p>Just you so far.</p>
                            </div>
                        )}
                    </section>
                </div>

                <div className="stack">
                    <section className="section tone-neutral">
                        <header className="section-head">
                            <h2 className="section-title">
                                <CloudSun /> Local Weather
                            </h2>
                        </header>

                        <WeatherWidget
                            refreshKey={weatherRefresh}
                        />

                        {user.role === "parent" && householdId && (
                            <LocationSearch
                                householdId={householdId}
                                onLocationSaved={() =>
                                    setWeatherRefresh((prev) => prev + 1)
                                }
                            />
                        )}
                    </section>

                    <section className="section tone-neutral">
                        <header className="section-head">
                            <h2 className="section-title">
                                <CalendarDays /> Upcoming Holidays
                            </h2>
                        </header>

                        <HolidayWidget
                            refreshKey={weatherRefresh}
                        />
                    </section>

                    <section className="wallet">
                        <div className="wallet-balance">
                            <p className="wallet-label">
                                Spendable
                            </p>

                            <data
                                className="xp xp-lg"
                                value={xp?.xp_balance ?? user.xp_balance}
                            >
                                {xp?.xp_balance ?? user.xp_balance}
                            </data>
                        </div>

                        <div className="wallet-level">
                            <div className="meter-label">
                                <span className="level">
                                    Lv {xp?.level ?? user.level}
                                </span>

                                {xp && (
                                    <span>
                                        {xp.xp_into_level} /{" "}
                                        {xp.xp_for_next_level}{" "}
                                        to Lv {xp.level + 1}
                                    </span>
                                )}
                            </div>

                            {xp && (
                                <progress
                                    className="meter meter-xp"
                                    value={xp.xp_into_level}
                                    max={xp.xp_for_next_level}
                                >
                                    {xp.xp_into_level} of{" "}
                                    {xp.xp_for_next_level}
                                </progress>
                            )}
                        </div>
                    </section>

                    {household?.invite_code && (
                        <section className="panel tone-rewards">
                            <header className="section-head">
                                <h2 className="section-title">
                                    <KeyRound /> Invite code
                                </h2>
                            </header>

                            <p className="text-sm text-ink-muted">
                                Share this so family can join the household.
                            </p>

                            <div className="code-display">
                                <code>{household.invite_code}</code>
                            </div>
                        </section>
                    )}
                </div>
            </div>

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