import { useCallback, useEffect, useMemo, useState } from "react";
import {
    CalendarDays,
    ChevronLeft,
    ChevronRight,
    Flag,
    MapPin,
    Plus,
    Users,
} from "lucide-react";

import PageShell from "../components/PageShell";
import SkeletonList from "../components/SkeletonList";
import EventForm from "../components/calendar/EventForm";
import EventDetail from "../components/calendar/EventDetail";
import { useAuth } from "../context/useAuth";

import {
    deleteEvent as deleteEventRequest,
    getEvents,
} from "../services/calendarService";
import { getHolidays } from "../services/integrationService";
import { getMembers } from "../services/householdService";
import { listOf, readError } from "../utils/collections";
import {
    WEEKDAYS_SHORT,
    addMonths,
    clockParts,
    formatDayLong,
    formatMonthYear,
    fromDateKey,
    isToday,
    monthGrid,
    toDateKey,
} from "../utils/dates";

/**
 * The household calendar.
 *
 * Two sources, deliberately kept apart on screen:
 *
 *   events     /api/events/, household-owned and parent-managed. A child
 *              reads the whole household's calendar and writes none of it.
 *   holidays   /api/holidays/, the cached Nager.Date proxy. These belong
 *              to no household, cannot be edited, and are drawn as a flag
 *              rather than as a colored event block so nobody mistakes one
 *              for something they can change.
 *
 * The month grid is 42 days, so it reaches into the month before and after
 * -- and in January and December into another year. Both the event range
 * and the holiday years are taken from the grid itself rather than from
 * the month, or the outside days come back empty.
 */
export default function Calendar() {
    const { user } = useAuth();
    const isParent = user.role === "parent";

    const [cursor, setCursor] = useState(() => {
        const now = new Date();
        return new Date(now.getFullYear(), now.getMonth(), 1);
    });

    const [events, setEvents] = useState([]);
    const [holidays, setHolidays] = useState([]);
    const [members, setMembers] = useState([]);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [holidayError, setHolidayError] = useState("");
    const [notice, setNotice] = useState("");
    const [busy, setBusy] = useState(false);

    const [selectedKey, setSelectedKey] = useState(() => toDateKey(new Date()));
    const [detailEvent, setDetailEvent] = useState(null);
    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState(null);
    const [formDate, setFormDate] = useState(null);

    const grid = useMemo(() => monthGrid(cursor), [cursor]);
    const rangeStart = toDateKey(grid[0]);
    const rangeEnd = toDateKey(grid[grid.length - 1]);

    const loadEvents = useCallback(async () => {
        const data = await getEvents({ start: rangeStart, end: rangeEnd });
        return listOf(data);
    }, [rangeStart, rangeEnd]);

    useEffect(() => {
        let cancelled = false;

        const load = async () => {
            setLoading(true);
            setError("");
            setHolidayError("");

            const years = [
                ...new Set([
                    grid[0].getFullYear(),
                    grid[grid.length - 1].getFullYear(),
                ]),
            ];

            const [eventResult, ...holidayResults] = await Promise.allSettled([
                loadEvents(),
                ...years.map((year) => getHolidays(year)),
            ]);

            if (cancelled) return;

            if (eventResult.status === "fulfilled") {
                setEvents(eventResult.value);
            } else {
                setError(
                    readError(eventResult.reason, "Couldn't load the calendar.")
                );
                setEvents([]);
            }

            const collected = holidayResults.flatMap((result) =>
                result.status === "fulfilled"
                    ? (result.value?.holidays ?? [])
                    : []
            );

            if (holidayResults.some((r) => r.status === "rejected")) {
                // Holidays come from an upstream provider that may be down.
                // That must not take the household's own calendar with it.
                setHolidayError(
                    "Holidays aren't loading right now. Your own events are up to date."
                );
            }

            setHolidays(collected);
            setLoading(false);
        };

        load();

        return () => {
            cancelled = true;
        };
    }, [grid, loadEvents]);

    useEffect(() => {
        let cancelled = false;

        getMembers()
            .then((data) => {
                if (!cancelled) setMembers(listOf(data));
            })
            .catch(() => {
                // Only used to tick attendees on the form.
            });

        return () => {
            cancelled = true;
        };
    }, []);

    /* An event occupies every local day from its start to its end, so a
       two-day trip shows on both. The API filters on starts_at alone, so
       the span is worked out here from what it returned. */
    const eventsByDay = useMemo(() => {
        const map = new Map();

        for (const event of events) {
            const start = new Date(event.starts_at);
            if (Number.isNaN(start.getTime())) continue;

            const end = event.ends_at ? new Date(event.ends_at) : start;
            const cursorDay = new Date(
                start.getFullYear(),
                start.getMonth(),
                start.getDate()
            );
            const lastDay = Number.isNaN(end.getTime()) ? cursorDay : end;

            // A runaway ends_at must not spin here; a month's worth of
            // span is far more than the grid can show anyway.
            for (let step = 0; step < 60; step += 1) {
                const key = toDateKey(cursorDay);
                if (!map.has(key)) map.set(key, []);
                map.get(key).push(event);

                if (
                    cursorDay.getFullYear() === lastDay.getFullYear() &&
                    cursorDay.getMonth() === lastDay.getMonth() &&
                    cursorDay.getDate() === lastDay.getDate()
                ) {
                    break;
                }
                if (cursorDay > lastDay) break;
                cursorDay.setDate(cursorDay.getDate() + 1);
            }
        }

        for (const list of map.values()) {
            list.sort((a, b) => {
                if (a.all_day !== b.all_day) return a.all_day ? -1 : 1;
                return a.starts_at.localeCompare(b.starts_at);
            });
        }

        return map;
    }, [events]);

    const holidaysByDay = useMemo(() => {
        const map = new Map();
        for (const holiday of holidays) {
            if (!holiday?.date) continue;
            if (!map.has(holiday.date)) map.set(holiday.date, []);
            map.get(holiday.date).push(holiday);
        }
        return map;
    }, [holidays]);

    const selectedDate = fromDateKey(selectedKey) ?? new Date();
    const selectedEvents = eventsByDay.get(selectedKey) ?? [];
    const selectedHolidays = holidaysByDay.get(selectedKey) ?? [];

    const goToToday = () => {
        const now = new Date();
        setCursor(new Date(now.getFullYear(), now.getMonth(), 1));
        setSelectedKey(toDateKey(now));
    };

    const handleSaved = (saved) => {
        setEvents((previous) =>
            previous.some((entry) => entry.id === saved.id)
                ? previous.map((entry) =>
                      entry.id === saved.id ? saved : entry
                  )
                : [...previous, saved]
        );
        setNotice(`Saved “${saved.title}”.`);
        setError("");
        setDetailEvent(null);
    };

    const handleDelete = async (event) => {
        setBusy(true);
        setError("");
        setNotice("");

        try {
            await deleteEventRequest(event.id);
            setEvents((previous) =>
                previous.filter((entry) => entry.id !== event.id)
            );
            setDetailEvent(null);
            setNotice(`Deleted “${event.title}”.`);
        } catch (err) {
            setError(readError(err, "Couldn't delete this event."));
        } finally {
            setBusy(false);
        }
    };

    const openNewEvent = (dateKey) => {
        setEditing(null);
        setFormDate(dateKey ?? selectedKey);
        setShowForm(true);
    };

    return (
        <PageShell
            eyebrow="Household calendar"
            title={formatMonthYear(cursor)}
            actions={
                isParent ? (
                    <button
                        className="btn btn-primary"
                        type="button"
                        onClick={() => openNewEvent(selectedKey)}
                        disabled={loading}
                    >
                        <Plus size={16} />
                        New event
                    </button>
                ) : null
            }
        >
            {error && (
                <div className="notice tone-danger" role="alert">
                    <p>{error}</p>
                </div>
            )}

            {notice && (
                <div className="notice tone-success" role="status">
                    <p>{notice}</p>
                </div>
            )}

            {holidayError && (
                <div className="notice tone-warning" role="status">
                    <p>{holidayError}</p>
                </div>
            )}

            <section className="tile tone-calendar">
                <header className="tile-head">
                    <h2 className="tile-title">
                        <CalendarDays aria-hidden="true" />{" "}
                        {formatMonthYear(cursor)}
                    </h2>

                    <span className="tile-rule" />

                    <button
                        className="btn btn-ghost btn-icon btn-sm"
                        type="button"
                        onClick={() => setCursor((c) => addMonths(c, -1))}
                        aria-label="Previous month"
                        title="Previous month"
                    >
                        <ChevronLeft />
                    </button>

                    <button
                        className="btn btn-ghost btn-sm"
                        type="button"
                        onClick={goToToday}
                    >
                        Today
                    </button>

                    <button
                        className="btn btn-ghost btn-icon btn-sm"
                        type="button"
                        onClick={() => setCursor((c) => addMonths(c, 1))}
                        aria-label="Next month"
                        title="Next month"
                    >
                        <ChevronRight />
                    </button>
                </header>

                {loading ? (
                    <SkeletonList rows={5} label="Loading the calendar" />
                ) : (
                    <div className="month">
                        <div className="month-weekdays" aria-hidden="true">
                            {WEEKDAYS_SHORT.map((day) => (
                                <span key={day}>{day}</span>
                            ))}
                        </div>

                        <div className="month-grid">
                            {grid.map((day) => {
                                const key = toDateKey(day);
                                const dayEvents = eventsByDay.get(key) ?? [];
                                const dayHolidays =
                                    holidaysByDay.get(key) ?? [];
                                const outside =
                                    day.getMonth() !== cursor.getMonth();
                                const selected = key === selectedKey;

                                return (
                                    <button
                                        className="month-cell text-left"
                                        type="button"
                                        key={key}
                                        data-today={
                                            isToday(day) ? "true" : "false"
                                        }
                                        data-outside={
                                            outside ? "true" : undefined
                                        }
                                        aria-pressed={selected}
                                        aria-label={`${formatDayLong(day)}, ${dayEvents.length} events`}
                                        onClick={() => setSelectedKey(key)}
                                        style={
                                            selected
                                                ? {
                                                      outline:
                                                          "2px solid var(--color-primary)",
                                                      outlineOffset: "-2px",
                                                  }
                                                : undefined
                                        }
                                    >
                                        <span className="month-date">
                                            {day.getDate()}
                                        </span>

                                        {dayHolidays.map((holiday) => (
                                            <span
                                                className="holiday"
                                                key={holiday.name}
                                            >
                                                <Flag aria-hidden="true" />
                                                {holiday.name}
                                            </span>
                                        ))}

                                        {dayEvents.slice(0, 3).map((event) => (
                                            <span
                                                className="month-event"
                                                key={event.id}
                                                data-all-day={
                                                    event.all_day
                                                        ? "true"
                                                        : undefined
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
                                                {event.title}
                                            </span>
                                        ))}

                                        {dayEvents.length > 3 && (
                                            <span className="achievement-progress">
                                                +{dayEvents.length - 3} more
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}
            </section>

            <section className="tile tone-calendar">
                <header className="tile-head">
                    <h2 className="tile-title">
                        <CalendarDays /> {formatDayLong(selectedDate)}
                    </h2>

                    <span className="tile-rule" />

                    {isParent && (
                        <button
                            className="btn btn-secondary btn-sm"
                            type="button"
                            onClick={() => openNewEvent(selectedKey)}
                        >
                            <Plus size={16} />
                            Add to this day
                        </button>
                    )}
                </header>

                <div className="tile-body">
                    {selectedHolidays.length > 0 && (
                        <p className="holiday-next">
                            <Flag aria-hidden="true" />{" "}
                            <strong>
                                {selectedHolidays
                                    .map((holiday) => holiday.name)
                                    .join(", ")}
                            </strong>{" "}
                            — public holiday
                        </p>
                    )}

                    {loading ? (
                        <SkeletonList rows={2} label="Loading events" />
                    ) : selectedEvents.length ? (
                        <ol className="agenda">
                            {selectedEvents.map((event) => {
                                const { time, suffix } = clockParts(
                                    event.starts_at
                                );

                                return (
                                    <li key={event.id}>
                                        <button
                                            className="agenda-item w-full text-left"
                                            type="button"
                                            onClick={() =>
                                                setDetailEvent(event)
                                            }
                                            data-all-day={
                                                event.all_day
                                                    ? "true"
                                                    : undefined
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
                                                        {time}{" "}
                                                        <span>{suffix}</span>
                                                    </>
                                                )}
                                            </time>

                                            {/* Spans, not div/p: this sits
                                                inside a <button>, whose
                                                content model is phrasing
                                                only. `block` puts the
                                                layout back. */}
                                            <span className="agenda-body block">
                                                <span className="agenda-title block">
                                                    {event.title}
                                                </span>

                                                <span className="agenda-meta">
                                                    {event.location && (
                                                        <span>
                                                            <MapPin />
                                                            {event.location}
                                                        </span>
                                                    )}

                                                    <span>
                                                        <Users />
                                                        {event.attendee_names
                                                            ?.length
                                                            ? event.attendee_names.join(
                                                                  ", "
                                                              )
                                                            : "Whole household"}
                                                    </span>
                                                </span>
                                            </span>
                                        </button>
                                    </li>
                                );
                            })}
                        </ol>
                    ) : (
                        <div className="empty">
                            <CalendarDays />
                            <p className="empty-title">Nothing on this day</p>
                            <p className="empty-text">
                                {isParent
                                    ? "Add something and the whole household will see it."
                                    : "A parent adds events to the household calendar."}
                            </p>
                        </div>
                    )}
                </div>
            </section>

            {showForm && (
                <EventForm
                    event={editing}
                    members={members}
                    defaultDate={formDate}
                    onClose={() => {
                        setShowForm(false);
                        setEditing(null);
                    }}
                    onSaved={handleSaved}
                />
            )}

            {detailEvent && (
                <EventDetail
                    event={detailEvent}
                    canEdit={isParent}
                    busy={busy}
                    onEdit={(event) => {
                        setEditing(event);
                        setFormDate(null);
                        setDetailEvent(null);
                        setShowForm(true);
                    }}
                    onDelete={handleDelete}
                    onClose={() => setDetailEvent(null)}
                />
            )}
        </PageShell>
    );
}
