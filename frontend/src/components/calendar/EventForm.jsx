import { useState } from "react";
import { CalendarPlus, X } from "lucide-react";

import { createEvent, updateEvent } from "../../services/calendarService";
import { EVENT_COLORS } from "../../utils/eventColors";
import { displayName } from "../../utils/profile";
import { readError } from "../../utils/collections";
import {
    fromLocalInputValue,
    toDateKey,
    toLocalInputValue,
} from "../../utils/dates";

/**
 * Create or edit a household event. Parents only -- the API enforces that
 * too, and refuses a child's write with `parent_role_required` whatever
 * this form chooses to render.
 *
 * Two conversions matter, and both are the kind that silently shift a day:
 *
 *   all-day     the model has no "date only" column, so an all-day event
 *               is stored as local midnight to local 23:59 on its last
 *               day. Building those from a plain date string keeps them
 *               in the household's day rather than UTC's.
 *   timed       datetime-local gives local wall time with no zone; the
 *               API wants an ISO instant.
 *
 * `attendees` empty means the whole household, which is why there is no
 * "everyone" option -- unticking everybody already says it.
 */
export default function EventForm({
    event = null,
    members = [],
    defaultDate = null,
    onClose,
    onSaved,
}) {
    const editing = !!event;

    const initialAllDay = event?.all_day ?? false;
    const startKey = event?.starts_at
        ? toDateKey(new Date(event.starts_at))
        : (defaultDate ?? toDateKey(new Date()));
    const endKey = event?.ends_at
        ? toDateKey(new Date(event.ends_at))
        : startKey;

    const [form, setForm] = useState({
        title: event?.title ?? "",
        description: event?.description ?? "",
        location: event?.location ?? "",
        all_day: initialAllDay,
        start_date: startKey,
        end_date: endKey,
        starts_at: event?.starts_at
            ? toLocalInputValue(event.starts_at)
            : `${startKey}T09:00`,
        ends_at: event?.ends_at ? toLocalInputValue(event.ends_at) : "",
        color: event?.color ?? "",
        attendees: (event?.attendees ?? []).map(Number),
    });

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [fieldErrors, setFieldErrors] = useState({});

    const handleChange = (changeEvent) => {
        const { name, value, type, checked } = changeEvent.target;
        setForm((previous) => ({
            ...previous,
            [name]: type === "checkbox" ? checked : value,
        }));
    };

    const toggleAttendee = (id) => {
        setForm((previous) => ({
            ...previous,
            attendees: previous.attendees.includes(id)
                ? previous.attendees.filter((entry) => entry !== id)
                : [...previous.attendees, id],
        }));
    };

    /** Local midnight / end of day for an all-day event, as an instant. */
    const dayBound = (key, endOfDay) => {
        const [year, month, day] = key.split("-").map(Number);
        const date = endOfDay
            ? new Date(year, month - 1, day, 23, 59, 0, 0)
            : new Date(year, month - 1, day, 0, 0, 0, 0);
        return date.toISOString();
    };

    const buildTimes = () => {
        if (form.all_day) {
            if (!form.start_date) return null;
            const end = form.end_date || form.start_date;
            if (end < form.start_date) {
                setFieldErrors({
                    end_date: "An event can't end before it starts.",
                });
                return null;
            }
            return {
                starts_at: dayBound(form.start_date, false),
                ends_at: dayBound(end, true),
            };
        }

        const starts = fromLocalInputValue(form.starts_at);
        if (!starts) {
            setFieldErrors({ starts_at: "Choose when this starts." });
            return null;
        }

        const ends = fromLocalInputValue(form.ends_at);
        if (ends && ends < starts) {
            setFieldErrors({
                ends_at: "An event can't end before it starts.",
            });
            return null;
        }

        return { starts_at: starts, ends_at: ends };
    };

    const handleSubmit = async (submitEvent) => {
        submitEvent.preventDefault();
        setError("");
        setFieldErrors({});

        if (!form.title.trim()) {
            setFieldErrors({ title: "Give this event a title." });
            return;
        }

        const times = buildTimes();
        if (!times) return;

        setLoading(true);

        try {
            const payload = {
                title: form.title.trim(),
                description: form.description.trim(),
                location: form.location.trim(),
                all_day: form.all_day,
                color: form.color,
                attendees: form.attendees,
                ...times,
            };

            const saved = editing
                ? await updateEvent(event.id, payload)
                : await createEvent(payload);

            onSaved(saved);
            onClose();
        } catch (err) {
            const data = err.response?.data ?? {};

            if (data.detail) {
                setError(data.detail);
            } else if (typeof data === "object" && Object.keys(data).length) {
                setFieldErrors(data);
            } else {
                setError(readError(err, "Couldn't save this event."));
            }
        } finally {
            setLoading(false);
        }
    };

    const errorFor = (name) => {
        const value = fieldErrors[name];
        return Array.isArray(value) ? value[0] : value;
    };

    return (
        <div
            className="modal-scrim"
            role="dialog"
            aria-modal="true"
            aria-labelledby="event-form-title"
        >
            <div className="panel modal-panel">
                <header className="section-head">
                    <h2 className="section-title" id="event-form-title">
                        <CalendarPlus />{" "}
                        {editing ? "Edit event" : "New event"}
                    </h2>

                    <button
                        className="btn btn-ghost btn-icon"
                        type="button"
                        onClick={onClose}
                        aria-label="Close"
                        disabled={loading}
                    >
                        <X />
                    </button>
                </header>

                {error && (
                    <div className="notice tone-danger" role="alert">
                        <p>{error}</p>
                    </div>
                )}

                <form className="form" onSubmit={handleSubmit}>
                    <div className="field">
                        <label className="field-label" htmlFor="event-title">
                            Title
                        </label>
                        <input
                            className="input"
                            id="event-title"
                            name="title"
                            value={form.title}
                            onChange={handleChange}
                            maxLength={200}
                            placeholder="Soccer practice"
                            aria-invalid={errorFor("title") ? "true" : undefined}
                            required
                        />
                        {errorFor("title") && (
                            <p className="field-error">{errorFor("title")}</p>
                        )}
                    </div>

                    <label className="check">
                        <input
                            type="checkbox"
                            name="all_day"
                            checked={form.all_day}
                            onChange={handleChange}
                        />
                        All day
                    </label>

                    {form.all_day ? (
                        <div className="form-row">
                            <div className="field">
                                <label
                                    className="field-label"
                                    htmlFor="event-start-date"
                                >
                                    Starts
                                </label>
                                <input
                                    className="input"
                                    id="event-start-date"
                                    name="start_date"
                                    type="date"
                                    value={form.start_date}
                                    onChange={handleChange}
                                    required
                                />
                            </div>

                            <div className="field">
                                <label
                                    className="field-label"
                                    htmlFor="event-end-date"
                                >
                                    Ends{" "}
                                    <span className="optional">optional</span>
                                </label>
                                <input
                                    className="input"
                                    id="event-end-date"
                                    name="end_date"
                                    type="date"
                                    value={form.end_date}
                                    onChange={handleChange}
                                    aria-invalid={
                                        errorFor("end_date") ? "true" : undefined
                                    }
                                />
                                {errorFor("end_date") && (
                                    <p className="field-error">
                                        {errorFor("end_date")}
                                    </p>
                                )}
                            </div>
                        </div>
                    ) : (
                        <div className="form-row">
                            <div className="field">
                                <label
                                    className="field-label"
                                    htmlFor="event-starts"
                                >
                                    Starts
                                </label>
                                <input
                                    className="input"
                                    id="event-starts"
                                    name="starts_at"
                                    type="datetime-local"
                                    value={form.starts_at}
                                    onChange={handleChange}
                                    aria-invalid={
                                        errorFor("starts_at") ? "true" : undefined
                                    }
                                    required
                                />
                                {errorFor("starts_at") && (
                                    <p className="field-error">
                                        {errorFor("starts_at")}
                                    </p>
                                )}
                            </div>

                            <div className="field">
                                <label
                                    className="field-label"
                                    htmlFor="event-ends"
                                >
                                    Ends{" "}
                                    <span className="optional">optional</span>
                                </label>
                                <input
                                    className="input"
                                    id="event-ends"
                                    name="ends_at"
                                    type="datetime-local"
                                    value={form.ends_at}
                                    onChange={handleChange}
                                    aria-invalid={
                                        errorFor("ends_at") ? "true" : undefined
                                    }
                                />
                                {errorFor("ends_at") && (
                                    <p className="field-error">
                                        {errorFor("ends_at")}
                                    </p>
                                )}
                            </div>
                        </div>
                    )}

                    <div className="form-row">
                        <div className="field">
                            <label
                                className="field-label"
                                htmlFor="event-location"
                            >
                                Location{" "}
                                <span className="optional">optional</span>
                            </label>
                            <input
                                className="input"
                                id="event-location"
                                name="location"
                                value={form.location}
                                onChange={handleChange}
                                maxLength={200}
                                placeholder="Civic Field"
                            />
                        </div>

                        <div className="field">
                            <label
                                className="field-label"
                                htmlFor="event-color"
                            >
                                Color
                            </label>
                            <select
                                className="input"
                                id="event-color"
                                name="color"
                                value={form.color}
                                onChange={handleChange}
                            >
                                {EVENT_COLORS.map((option) => (
                                    <option
                                        key={option.value || "default"}
                                        value={option.value}
                                    >
                                        {option.label}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="field">
                        <label
                            className="field-label"
                            htmlFor="event-description"
                        >
                            Details{" "}
                            <span className="optional">optional</span>
                        </label>
                        <textarea
                            className="input"
                            id="event-description"
                            name="description"
                            rows={3}
                            value={form.description}
                            onChange={handleChange}
                            placeholder="Bring the folding chairs."
                        />
                    </div>

                    {members.length > 0 && (
                        <fieldset className="fieldset">
                            <legend>Who it is for</legend>

                            <div className="btn-row" style={{ flexWrap: "wrap", justifyContent: "flex-start", gap: "0.75rem 1.25rem" }}>
                                {members.map((member) => (
                                    <label className="check" key={member.id}>
                                        <input
                                            type="checkbox"
                                            checked={form.attendees.includes(
                                                member.id
                                            )}
                                            onChange={() =>
                                                toggleAttendee(member.id)
                                            }
                                        />
                                        {displayName(member)}
                                    </label>
                                ))}
                            </div>

                            <p className="field-hint">
                                Leave everyone unticked and it belongs to the
                                whole household.
                            </p>

                            {errorFor("attendees") && (
                                <p className="field-error">
                                    {errorFor("attendees")}
                                </p>
                            )}
                        </fieldset>
                    )}

                    <div className="btn-row">
                        <button
                            className="btn btn-ghost"
                            type="button"
                            onClick={onClose}
                            disabled={loading}
                        >
                            Cancel
                        </button>

                        <button
                            className="btn btn-primary"
                            type="submit"
                            disabled={loading}
                        >
                            <CalendarPlus />
                            {loading
                                ? "Saving…"
                                : editing
                                  ? "Save changes"
                                  : "Add event"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
