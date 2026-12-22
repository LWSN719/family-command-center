import { useEffect, useMemo, useState } from "react";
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

export default function Calendar() {
    const { user } = useAuth();
    const isParent = user.role === "parent";

    const [cursor, setCursor] = useState(() => {
        const now = new Date();

        return new Date(
            now.getFullYear(),
            now.getMonth(),
            1
        );
    });

    const [events, setEvents] = useState([]);
    const [holidays, setHolidays] = useState([]);
    const [members, setMembers] = useState([]);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [holidayError, setHolidayError] = useState("");
    const [notice, setNotice] = useState("");
    const [busy, setBusy] = useState(false);

    const [selectedKey, setSelectedKey] = useState(
        () => toDateKey(new Date())
    );

    const [detailEvent, setDetailEvent] = useState(null);
    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState(null);
    const [formDate, setFormDate] = useState(null);

    const grid = useMemo(() => monthGrid(cursor), [cursor]);

    const rangeStart = toDateKey(grid[0]);
    const rangeEnd = toDateKey(grid[grid.length - 1]);

    useEffect(() => {
        let cancelled = false;

        async function loadCalendar() {
            setLoading(true);
            setError("");
            setHolidayError("");

            const firstYear = grid[0].getFullYear();
            const lastYear = grid[grid.length - 1].getFullYear();

            const years = [firstYear];

            if (lastYear !== firstYear) {
                years.push(lastYear);
            }

            const requests = [
                getEvents({
                    start: rangeStart,
                    end: rangeEnd,
                }),
            ];

            for (const year of years) {
                requests.push(getHolidays(year));
            }

            const results = await Promise.allSettled(requests);

            if (cancelled) {
                return;
            }

            const eventResult = results[0];

            if (eventResult.status === "fulfilled") {
                setEvents(listOf(eventResult.value));
            } else {
                setError(
                    readError(
                        eventResult.reason,
                        "Couldn't load the calendar."
                    )
                );

                setEvents([]);
            }

            const collected = [];
            let holidaysFailed = false;

            for (let i = 1; i < results.length; i++) {
                const result = results[i];

                if (result.status === "fulfilled") {
                    const holidayList = result.value?.holidays ?? [];

                    for (const holiday of holidayList) {
                        collected.push(holiday);
                    }
                } else {
                    holidaysFailed = true;
                }
            }

            if (holidaysFailed) {
                setHolidayError(
                    "Holidays aren't loading right now. Your own events are up to date."
                );
            }

            setHolidays(collected);
            setLoading(false);
        }

        loadCalendar();

        return () => {
            cancelled = true;
        };
    }, [grid, rangeStart, rangeEnd]);

    useEffect(() => {
        let cancelled = false;

        async function loadMembers() {
            try {
                const data = await getMembers();

                if (!cancelled) {
                    setMembers(listOf(data));
                }
            } catch {
                // The calendar can still load without the member list.
            }
        }

        loadMembers();

        return () => {
            cancelled = true;
        };
    }, []);

    const eventsByDay = useMemo(() => {
        const days = new Map();

        for (const event of events) {
            const start = new Date(event.starts_at);

            if (Number.isNaN(start.getTime())) {
                continue;
            }

            let end = start;

            if (event.ends_at) {
                end = new Date(event.ends_at);
            }

            const cursorDay = new Date(
                start.getFullYear(),
                start.getMonth(),
                start.getDate()
            );

            let lastDay = end;

            if (Number.isNaN(end.getTime())) {
                lastDay = cursorDay;
            }

            for (let step = 0; step < 60; step++) {
                const key = toDateKey(cursorDay);

                if (!days.has(key)) {
                    days.set(key, []);
                }

                days.get(key).push(event);

                if (toDateKey(cursorDay) === toDateKey(lastDay)) {
                    break;
                }

                if (cursorDay > lastDay) {
                    break;
                }

                cursorDay.setDate(cursorDay.getDate() + 1);
            }
        }

        for (const list of days.values()) {
            list.sort((a, b) => {
                if (a.all_day !== b.all_day) {
                    if (a.all_day) {
                        return -1;
                    }

                    return 1;
                }

                return a.starts_at.localeCompare(b.starts_at);
            });
        }

        return days;
    }, [events]);

    const holidaysByDay = useMemo(() => {
        const days = new Map();

        for (const holiday of holidays) {
            if (!holiday || !holiday.date) {
                continue;
            }

            if (!days.has(holiday.date)) {
                days.set(holiday.date, []);
            }

            days.get(holiday.date).push(holiday);
        }

        return days;
    }, [holidays]);

    const selectedDate = fromDateKey(selectedKey) ?? new Date();
    const selectedEvents = eventsByDay.get(selectedKey) ?? [];
    const selectedHolidays = holidaysByDay.get(selectedKey) ?? [];

    function goToToday() {
        const now = new Date();

        setCursor(
            new Date(now.getFullYear(), now.getMonth(), 1)
        );

        setSelectedKey(toDateKey(now));
    }

    function handleSaved(saved) {
        setEvents((previous) => {
            const exists = previous.some(
                (entry) => entry.id === saved.id
            );

            if (exists) {
                return previous.map((entry) => {
                    if (entry.id === saved.id) {
                        return saved;
                    }

                    return entry;
                });
            }

            return [...previous, saved];
        });

        setNotice(`Saved “${saved.title}”.`);
        setError("");
        setDetailEvent(null);
    }

    async function handleDelete(event) {
        if (busy) {
            return;
        }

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
            setError(
                readError(err, "Couldn't delete this event.")
            );
        } finally {
            setBusy(false);
        }
    }

    function openNewEvent(dateKey) {
        setEditing(null);
        setFormDate(dateKey ?? selectedKey);
        setShowForm(true);
    }

    function openEditEvent(event) {
        setEditing(event);
        setFormDate(null);
        setDetailEvent(null);
        setShowForm(true);
    }

    function closeForm() {
        setShowForm(false);
        setEditing(null);
    }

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
                        onClick={() =>
                            setCursor((previous) => addMonths(previous, -1))
                        }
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
                        onClick={() =>
                            setCursor((previous) => addMonths(previous, 1))
                        }
                        aria-label="Next month"
                        title="Next month"
                    >
                        <ChevronRight />
                    </button>
                </header>

                {loading ? (
                    <SkeletonList
                        rows={5}
                        label="Loading the calendar"
                    />
                ) : (
                    <div className="month">
                        <div
                            className="month-weekdays"
                            aria-hidden="true"
                        >
                            {WEEKDAYS_SHORT.map((day) => (
                                <span key={day}>{day}</span>
                            ))}
                        </div>

                        <div className="month-grid">
                            {grid.map((day) => {
                                const key = toDateKey(day);

                                const dayEvents =
                                    eventsByDay.get(key) ?? [];

                                const dayHolidays =
                                    holidaysByDay.get(key) ?? [];

                                const outside =
                                    day.getMonth() !== cursor.getMonth();

                                const selected = key === selectedKey;

                                let selectedStyle;

                                if (selected) {
                                    selectedStyle = {
                                        outline:
                                            "2px solid var(--color-primary)",
                                        outlineOffset: "-2px",
                                    };
                                }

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
                                        style={selectedStyle}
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
                        <SkeletonList
                            rows={2}
                            label="Loading events"
                        />
                    ) : selectedEvents.length > 0 ? (
                        <ol className="agenda">
                            {selectedEvents.map((event) => {
                                const { time, suffix } = clockParts(
                                    event.starts_at
                                );

                                let attendees = "Whole household";

                                if (
                                    event.attendee_names &&
                                    event.attendee_names.length > 0
                                ) {
                                    attendees =
                                        event.attendee_names.join(", ");
                                }

                                return (
                                    <li key={event.id}>
                                        <button
                                            className="agenda-item w-full text-left"
                                            type="button"
                                            onClick={() => setDetailEvent(event)}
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
                                                        {attendees}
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

                            <p className="empty-title">
                                Nothing on this day
                            </p>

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
                    onClose={closeForm}
                    onSaved={handleSaved}
                />
            )}

            {detailEvent && (
                <EventDetail
                    event={detailEvent}
                    canEdit={isParent}
                    busy={busy}
                    onEdit={openEditEvent}
                    onDelete={handleDelete}
                    onClose={() => setDetailEvent(null)}
                />
            )}
        </PageShell>
    );
}