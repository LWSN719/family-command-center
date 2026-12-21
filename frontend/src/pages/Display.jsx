import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    CalendarDays,
    CookingPot,
    Flag,
    ListChecks,
    MapPin,
    Megaphone,
    Moon,
    PartyPopper,
    Sun,
    X,
} from "lucide-react";

import BrandMark from "../components/BrandMark.jsx";
import { useAuth } from "../context/useAuth";
import { useTheme } from "../context/themeContext";

import { getEvents } from "../services/calendarService";
import { getMeals } from "../services/mealService";
import { getMissions } from "../services/missionService";
import { getNotes } from "../services/noteService";
import { getMemberXp, getMembers } from "../services/householdService";
import {
    getCurrentWeather,
    getUpcomingHolidays,
    getWeatherForecast,
} from "../services/integrationService";

import { listOf } from "../utils/collections";
import { WEATHER_ICONS } from "../utils/icons";
import { displayName, initialsFor, initialsFromName } from "../utils/profile";
import {
    addDays,
    clockParts,
    dateKeyOf,
    formatDayLong,
    toDateKey,
} from "../utils/dates";

/* How often the board re-reads the household. Long enough that a kitchen
   tablet is not hammering the API all day, short enough that a mission
   ticked off upstairs shows downstairs before anyone wonders. */
const REFRESH_MS = 5 * 60 * 1000;

const OUTSTANDING = ["assigned", "rejected", "pending_approval"];

/**
 * The wall display: a kitchen tablet or TV, read from across the room.
 *
 * It is the same data as the dashboard, laid out for distance -- no
 * sidebar, no forms, nothing to tap by accident. `.display` in
 * styles/display.css scales the root font size with the screen, so every
 * rem-based component grows together rather than each one being re-sized
 * here.
 *
 * It is an authenticated route like any other, and it shows exactly what
 * the signed-in profile may see: a parent's board carries the whole
 * household, a child's carries their own missions and progress, because
 * the API withholds the rest. Nothing here widens that -- a failed
 * per-member XP read is simply a member drawn without a level.
 */
export default function Display() {
    const { user } = useAuth();
    const navigate = useNavigate();

    const [now, setNow] = useState(() => new Date());

    /* The board follows the household's theme, and the evening button is
       an override on top of it rather than a second theme of its own:
       null means "whatever the app is". Without that, a household on the
       dark theme opened a dark board whose button offered to make it
       dark. */
    const { theme } = useTheme();
    const [themeOverride, setThemeOverride] = useState(null);
    const boardTheme = themeOverride ?? theme;
    const dark = boardTheme === "dark";

    const [events, setEvents] = useState([]);
    const [missions, setMissions] = useState([]);
    const [members, setMembers] = useState([]);
    const [memberXp, setMemberXp] = useState({});
    const [notes, setNotes] = useState([]);
    const [meals, setMeals] = useState([]);
    const [weather, setWeather] = useState(null);
    const [forecast, setForecast] = useState([]);
    const [holiday, setHoliday] = useState(null);

    const [loading, setLoading] = useState(true);

    const isParent = user.role === "parent";
    const viewerId = user.id;

    // The clock is its own interval: it has to tick every minute, and the
    // household does not.
    useEffect(() => {
        const timer = setInterval(() => setNow(new Date()), 15 * 1000);
        return () => clearInterval(timer);
    }, []);

    /* One effect owns the whole board: the first read, the five-minute
       refresh, and the teardown. The loader is declared inside it so the
       interval and the first call are provably the same function and
       nothing re-creates it on a re-render. */
    useEffect(() => {
        let cancelled = false;

        const load = async () => {
            const today = new Date();
            const todayKey = toDateKey(today);

            const [
                eventResult,
                missionResult,
                memberResult,
                noteResult,
                mealResult,
                weatherResult,
                forecastResult,
                holidayResult,
            ] = await Promise.allSettled([
                getEvents({
                    start: todayKey,
                    end: toDateKey(addDays(today, 6)),
                }),
                getMissions({ status: OUTSTANDING.join(",") }),
                getMembers(),
                getNotes(),
                getMeals({ week: todayKey }),
                getCurrentWeather(),
                getWeatherForecast(4),
                getUpcomingHolidays(1),
            ]);

            if (cancelled) return;

            /* Every panel is settled on its own. A wall display with no
               internet should still show tonight's dinner and who owes a
               mission, so one failed upstream read never blanks the rest
               of the board. */
            if (eventResult.status === "fulfilled") {
                setEvents(listOf(eventResult.value));
            }
            if (missionResult.status === "fulfilled") {
                setMissions(listOf(missionResult.value));
            }
            if (noteResult.status === "fulfilled") {
                setNotes(listOf(noteResult.value));
            }
            if (mealResult.status === "fulfilled") {
                setMeals(listOf(mealResult.value));
            }
            if (weatherResult.status === "fulfilled") {
                setWeather(weatherResult.value);
            }
            if (forecastResult.status === "fulfilled") {
                setForecast(forecastResult.value?.days ?? []);
            }
            if (holidayResult.status === "fulfilled") {
                setHoliday(holidayResult.value?.holidays?.[0] ?? null);
            }

            setLoading(false);

            if (memberResult.status !== "fulfilled") return;

            const roster = listOf(memberResult.value);
            setMembers(roster);

            /* A child may read only their own progress, so a child's
               board asks for their own and nobody else's. The API is
               what enforces that -- a child asking about a sibling gets
               403 -- but firing the request anyway would be asking for
               something we already know is refused, and every refusal
               lands in the browser console as an error for whoever next
               opens the devtools on the kitchen tablet. */
            const subjects = isParent
                ? roster
                : roster.filter((member) => member.id === viewerId);

            /* allSettled, not all: a refusal or a dropped connection on
               one member must leave the other columns standing. A member
               without a summary is drawn without a level, never dropped. */
            const summaries = await Promise.allSettled(
                subjects.map((member) => getMemberXp(member.id))
            );

            if (cancelled) return;

            setMemberXp(
                Object.fromEntries(
                    summaries.flatMap((result, index) =>
                        result.status === "fulfilled"
                            ? [[subjects[index].id, result.value]]
                            : []
                    )
                )
            );
        };

        load();
        const timer = setInterval(load, REFRESH_MS);

        return () => {
            cancelled = true;
            clearInterval(timer);
        };
    }, [isParent, viewerId]);

    const todayKey = toDateKey(now);

    const todayEvents = events
        .filter((event) => {
            const start = dateKeyOf(event.starts_at);
            const end = event.ends_at ? dateKeyOf(event.ends_at) : start;
            return start <= todayKey && todayKey <= (end ?? start);
        })
        .sort((a, b) => {
            if (a.all_day !== b.all_day) return a.all_day ? -1 : 1;
            return a.starts_at.localeCompare(b.starts_at);
        });

    const upcomingEvents = events
        .filter((event) => (dateKeyOf(event.starts_at) ?? "") > todayKey)
        .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
        .slice(0, 4);

    const dinner = meals.find(
        (meal) => meal.date === todayKey && meal.slot === "dinner"
    );

    const pinnedNotes = notes.slice(0, 2);

    const groups = members
        .map((member) => ({
            member,
            summary: memberXp[member.id],
            missions: missions.filter(
                (mission) => mission.assignee === member.id
            ),
        }))
        .filter((group) => group.missions.length > 0);

    const unassigned = missions.filter((mission) => mission.assignee == null);

    const { time, suffix } = clockParts(now.toISOString());
    const WeatherIcon = weather
        ? (WEATHER_ICONS[weather.icon] ?? WEATHER_ICONS.default)
        : null;

    return (
        <div className="display" data-theme={boardTheme}>
            <header className="display-header">
                <div className="display-clock">
                    <time className="display-time" dateTime={now.toISOString()}>
                        {time}
                        <span>{suffix}</span>
                    </time>

                    <p className="display-date">{formatDayLong(now)}</p>
                </div>

                {weather && (
                    <div className="display-weather">
                        <div className="weather">
                            {WeatherIcon && (
                                <WeatherIcon
                                    className="weather-icon"
                                    aria-hidden="true"
                                />
                            )}

                            <div>
                                <p className="weather-temp">
                                    {Math.round(weather.temperature)}°
                                </p>
                                <p className="weather-label">
                                    {weather.condition}
                                    {weather.location?.label
                                        ? ` · ${weather.location.label}`
                                        : ""}
                                    {weather.stale ? " · last known" : ""}
                                </p>
                            </div>
                        </div>

                        {forecast.length > 1 && (
                            <ol className="forecast">
                                {forecast.slice(1, 4).map((day) => {
                                    const DayIcon =
                                        WEATHER_ICONS[day.icon] ??
                                        WEATHER_ICONS.default;
                                    const when = new Date(
                                        `${day.date}T12:00:00`
                                    );

                                    return (
                                        <li
                                            className="forecast-day"
                                            key={day.date}
                                        >
                                            <span>
                                                {when.toLocaleDateString(
                                                    undefined,
                                                    { weekday: "short" }
                                                )}
                                            </span>
                                            <DayIcon aria-hidden="true" />
                                            <span>
                                                {Math.round(day.high)}°{" "}
                                                <small>
                                                    {Math.round(day.low)}°
                                                </small>
                                            </span>
                                        </li>
                                    );
                                })}
                            </ol>
                        )}
                    </div>
                )}

                <div className="display-brand">
                    <span className="brand-mark">
                        <BrandMark />
                    </span>
                    {user.household?.name ?? "Family Command Center"}

                    <button
                        className="btn btn-ghost btn-icon btn-sm"
                        type="button"
                        onClick={() =>
                            setThemeOverride(dark ? "light" : "dark")
                        }
                        aria-label={
                            dark ? "Use the daytime theme" : "Use the evening theme"
                        }
                        title={dark ? "Daytime theme" : "Evening theme"}
                    >
                        {dark ? <Sun /> : <Moon />}
                    </button>

                    <button
                        className="btn btn-ghost btn-icon btn-sm"
                        type="button"
                        onClick={() => navigate("/dashboard")}
                        aria-label="Leave the wall display"
                        title="Leave the wall display"
                    >
                        <X />
                    </button>
                </div>
            </header>

            <div className="display-grid">
                {/* Today, then what is coming. */}
                <section className="display-panel tone-calendar">
                    <header className="section-head">
                        <h2 className="section-title">
                            <CalendarDays /> Today
                        </h2>
                    </header>

                    {todayEvents.length ? (
                        <ol className="agenda">
                            {todayEvents.map((event) => {
                                const parts = clockParts(event.starts_at);
                                const past =
                                    !event.all_day &&
                                    new Date(
                                        event.ends_at ?? event.starts_at
                                    ) < now;

                                return (
                                    <li
                                        className="agenda-item"
                                        key={event.id}
                                        data-past={past ? "true" : undefined}
                                        data-all-day={
                                            event.all_day ? "true" : undefined
                                        }
                                        style={
                                            event.color
                                                ? {
                                                      "--event-color":
                                                          event.color,
                                                  }
                                                : undefined
                                        }
                                    >
                                        <time
                                            className="agenda-time"
                                            dateTime={event.starts_at}
                                        >
                                            {event.all_day ? (
                                                "All day"
                                            ) : (
                                                <>
                                                    {parts.time}{" "}
                                                    <span>{parts.suffix}</span>
                                                </>
                                            )}
                                        </time>

                                        <div className="agenda-body">
                                            <p className="agenda-title">
                                                {event.title}
                                            </p>

                                            {/* Boolean(), not the bare
                                                expression: an event with
                                                no location and no named
                                                attendees leaves `0` as
                                                the value, and React
                                                renders a literal 0 on the
                                                wall. */}
                                            {Boolean(
                                                event.location ||
                                                    event.attendee_names
                                                        ?.length
                                            ) && (
                                                <p className="agenda-meta">
                                                    {event.location && (
                                                        <span>
                                                            <MapPin />
                                                            {event.location}
                                                        </span>
                                                    )}

                                                    {event.attendee_names
                                                        ?.length ? (
                                                        <span>
                                                            {event.attendee_names.join(
                                                                ", "
                                                            )}
                                                        </span>
                                                    ) : null}
                                                </p>
                                            )}
                                        </div>
                                    </li>
                                );
                            })}
                        </ol>
                    ) : loading ? (
                        <p className="quiet">Loading…</p>
                    ) : (
                        <div className="display-done">
                            <PartyPopper aria-hidden="true" /> Nothing on today
                        </div>
                    )}

                    {upcomingEvents.length > 0 && (
                        <>
                            <header
                                className="section-head"
                                style={{ marginTop: "1rem" }}
                            >
                                <h2 className="section-title">Coming up</h2>
                            </header>

                            <ol className="agenda">
                                {upcomingEvents.map((event) => {
                                    const when = new Date(event.starts_at);

                                    return (
                                        <li
                                            className="agenda-item"
                                            key={`next-${event.id}`}
                                            style={
                                                event.color
                                                    ? {
                                                          "--event-color":
                                                              event.color,
                                                      }
                                                    : undefined
                                            }
                                        >
                                            <time
                                                className="agenda-time"
                                                dateTime={event.starts_at}
                                            >
                                                {when.toLocaleDateString(
                                                    undefined,
                                                    {
                                                        weekday: "short",
                                                        day: "numeric",
                                                    }
                                                )}
                                            </time>

                                            <div className="agenda-body">
                                                <p className="agenda-title">
                                                    {event.title}
                                                </p>
                                            </div>
                                        </li>
                                    );
                                })}
                            </ol>
                        </>
                    )}
                </section>

                {/* One column per person, with what is still outstanding. */}
                <section className="display-panel display-members" aria-label="Missions">
                    {groups.map((group) => {
                        const summary = group.summary;

                        return (
                            <div
                                className="display-member"
                                key={group.member.id}
                            >
                                <div className="display-member-head">
                                    <span
                                        className="avatar avatar-lg"
                                        data-color={group.member.avatar_color}
                                        aria-hidden="true"
                                    >
                                        {initialsFor(group.member)}
                                    </span>

                                    <div className="member-text">
                                        <span className="member-name">
                                            {displayName(group.member)}
                                        </span>

                                        <span className="member-meta">
                                            {summary && (
                                                <span className="level">
                                                    Lv {summary.level}
                                                </span>
                                            )}
                                            {summary ? " · " : ""}
                                            {group.missions.length} to go
                                        </span>
                                    </div>

                                    {summary && (
                                        <data
                                            className="xp"
                                            value={summary.xp_balance}
                                        >
                                            {summary.xp_balance}
                                        </data>
                                    )}
                                </div>

                                {summary && (
                                    <progress
                                        className="meter meter-xp"
                                        value={summary.xp_into_level}
                                        max={summary.xp_for_next_level}
                                    >
                                        {summary.xp_into_level} of{" "}
                                        {summary.xp_for_next_level}
                                    </progress>
                                )}

                                <ul className="mission-list">
                                    {group.missions.map((mission) => (
                                        <li
                                            className="mission"
                                            data-status={mission.status}
                                            key={mission.id}
                                        >
                                            <div className="mission-main">
                                                <p className="mission-title">
                                                    {mission.title}
                                                </p>

                                                {mission.status ===
                                                    "pending_approval" && (
                                                    <div className="mission-meta">
                                                        <span>
                                                            Waiting to be
                                                            approved
                                                        </span>
                                                    </div>
                                                )}
                                            </div>

                                            <div className="mission-end">
                                                <data
                                                    className="xp"
                                                    value={mission.xp_value}
                                                >
                                                    {mission.xp_value}
                                                </data>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        );
                    })}

                    {unassigned.length > 0 && (
                        <div className="display-member">
                            <div className="display-member-head">
                                <span
                                    className="icon-tile icon-tile-lg tone-missions"
                                    aria-hidden="true"
                                >
                                    <ListChecks />
                                </span>

                                <div className="member-text">
                                    <span className="member-name">
                                        Up for grabs
                                    </span>
                                    <span className="member-meta">
                                        {unassigned.length} unassigned
                                    </span>
                                </div>
                            </div>

                            <ul className="mission-list">
                                {unassigned.map((mission) => (
                                    <li
                                        className="mission"
                                        data-status={mission.status}
                                        key={mission.id}
                                    >
                                        <div className="mission-main">
                                            <p className="mission-title">
                                                {mission.title}
                                            </p>
                                        </div>

                                        <div className="mission-end">
                                            <data
                                                className="xp"
                                                value={mission.xp_value}
                                            >
                                                {mission.xp_value}
                                            </data>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {!loading && !groups.length && !unassigned.length && (
                        <div className="display-member">
                            <div className="display-done">
                                <PartyPopper aria-hidden="true" /> Every
                                mission is done
                            </div>
                        </div>
                    )}
                </section>

                {/* The household at a glance. */}
                <aside className="display-side">
                    {dinner && (
                        <section className="display-panel panel-tinted tone-meals">
                            <div className="meal-tonight">
                                <span className="icon-tile icon-tile-lg tone-meals">
                                    <CookingPot />
                                </span>

                                <div>
                                    <p className="meal-tonight-label">
                                        Dinner tonight
                                    </p>
                                    <p className="meal-tonight-name">
                                        {dinner.name}
                                    </p>

                                    {dinner.cook_name && (
                                        <p className="meal-cook">
                                            <span
                                                className="avatar avatar-xs"
                                                aria-hidden="true"
                                            >
                                                {initialsFromName(
                                                    dinner.cook_name
                                                )}
                                            </span>
                                            {dinner.cook_name} is cooking
                                        </p>
                                    )}
                                </div>
                            </div>
                        </section>
                    )}

                    {pinnedNotes.length > 0 && (
                        <section className="display-panel tone-board">
                            <header className="section-head">
                                <h2 className="section-title">
                                    <Megaphone /> Notice board
                                </h2>
                            </header>

                            {pinnedNotes.map((note) => (
                                <article
                                    className="note"
                                    key={note.id}
                                    data-color={note.color || undefined}
                                    data-pinned={
                                        note.is_pinned ? "true" : undefined
                                    }
                                    style={{ marginBottom: "0.75rem" }}
                                >
                                    <h3 className="note-title">
                                        {note.title}
                                    </h3>

                                    {note.body && (
                                        <p className="note-body">
                                            {note.body}
                                        </p>
                                    )}
                                </article>
                            ))}
                        </section>
                    )}

                    {holiday && (
                        <section className="display-panel">
                            <p className="holiday-next">
                                <Flag aria-hidden="true" />{" "}
                                <strong>{holiday.name}</strong>{" "}
                                {holiday.days_away === 0
                                    ? "today"
                                    : holiday.days_away === 1
                                      ? "tomorrow"
                                      : `in ${holiday.days_away} days`}
                            </p>
                        </section>
                    )}
                </aside>
            </div>
        </div>
    );
}
