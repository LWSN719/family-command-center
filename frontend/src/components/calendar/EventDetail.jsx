import { CalendarDays, MapPin, Pencil, Trash2, Users, X } from "lucide-react";

import { formatDayLong, formatTime } from "../../utils/dates";

/**
 * One event, in full.
 *
 * Read-only for everyone; the edit and delete buttons appear only for a
 * parent, and only because the API would refuse a child's write anyway
 * (`parent_role_required`). Hiding them is a courtesy, not the control.
 */
export default function EventDetail({
    event,
    canEdit = false,
    busy = false,
    onEdit,
    onDelete,
    onClose,
}) {
    const starts = new Date(event.starts_at);
    const ends = event.ends_at ? new Date(event.ends_at) : null;

    const when = event.all_day
        ? ends && ends.toDateString() !== starts.toDateString()
            ? `${formatDayLong(starts)} – ${formatDayLong(ends)} · All day`
            : `${formatDayLong(starts)} · All day`
        : ends
          ? `${formatDayLong(starts)} · ${formatTime(event.starts_at)} – ${formatTime(event.ends_at)}`
          : `${formatDayLong(starts)} · ${formatTime(event.starts_at)}`;

    const attendees = event.attendee_names ?? [];

    return (
        <div
            className="modal-scrim"
            role="dialog"
            aria-modal="true"
            aria-labelledby="event-detail-title"
        >
            <div className="panel modal-panel">
                <header className="section-head">
                    <h2 className="section-title" id="event-detail-title">
                        <CalendarDays /> {event.title}
                    </h2>

                    <button
                        className="btn btn-ghost btn-icon"
                        type="button"
                        onClick={onClose}
                        aria-label="Close"
                    >
                        <X />
                    </button>
                </header>

                <div className="panel-body">
                    <dl className="details">
                        <dt>When</dt>
                        <dd>{when}</dd>

                        {event.location && (
                            <>
                                <dt>Where</dt>
                                <dd>
                                    <MapPin
                                        aria-hidden="true"
                                        size={14}
                                        style={{
                                            display: "inline",
                                            verticalAlign: "-0.125em",
                                            marginRight: "0.25rem",
                                        }}
                                    />
                                    {event.location}
                                </dd>
                            </>
                        )}

                        <dt>Who</dt>
                        <dd>
                            <Users
                                aria-hidden="true"
                                size={14}
                                style={{
                                    display: "inline",
                                    verticalAlign: "-0.125em",
                                    marginRight: "0.25rem",
                                }}
                            />
                            {attendees.length
                                ? attendees.join(", ")
                                : "The whole household"}
                        </dd>

                        {event.description && (
                            <>
                                <dt>Details</dt>
                                <dd style={{ whiteSpace: "pre-line" }}>
                                    {event.description}
                                </dd>
                            </>
                        )}
                    </dl>
                </div>

                <div className="btn-row">
                    <button
                        className="btn btn-ghost"
                        type="button"
                        onClick={onClose}
                    >
                        Close
                    </button>

                    {canEdit && (
                        <>
                            <button
                                className="btn btn-danger"
                                type="button"
                                onClick={() => onDelete(event)}
                                disabled={busy}
                            >
                                <Trash2 />
                                {busy ? "Deleting…" : "Delete"}
                            </button>

                            <button
                                className="btn btn-primary"
                                type="button"
                                onClick={() => onEdit(event)}
                                disabled={busy}
                            >
                                <Pencil />
                                Edit
                            </button>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
