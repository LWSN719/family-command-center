/* Date helpers shared by the calendar, the meal planner and the wall
   display.

   The API speaks two date shapes and they are not interchangeable:

     YYYY-MM-DD   a calendar day, interpreted by the backend in the
                  HOUSEHOLD's timezone (see household_app/timeutils.py).
                  Events are filtered with ?start=/?end=, meals with ?week=.
     ISO 8601     an instant, always UTC on the wire.

   Everything here works in the browser's local timezone, which is the
   household's in every realistic setup -- a kitchen tablet and the family's
   phones sit in the same place. Building the YYYY-MM-DD key from
   toISOString() instead would shift the whole grid by a day for anyone west
   of UTC, which is the bug these helpers exist to prevent.
*/

export const WEEKDAYS_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** "2026-12-18" for a Date, in local time. */
export function toDateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

/** "2026-12-18" -> a local midnight Date. new Date(key) would be UTC. */
export function fromDateKey(key) {
    if (!key) return null;
    const [year, month, day] = key.split("-").map(Number);
    if (!year || !month || !day) return null;
    return new Date(year, month - 1, day);
}

export function addDays(date, count) {
    const next = new Date(date);
    next.setDate(next.getDate() + count);
    return next;
}

export function addMonths(date, count) {
    /* Anchor on the 1st before shifting: adding a month to the 31st would
       otherwise skid into the month after next. */
    return new Date(date.getFullYear(), date.getMonth() + count, 1);
}

/** The Monday of the ISO week containing `date`, matching the API. */
export function startOfWeek(date) {
    const day = date.getDay(); // 0 = Sunday
    const back = day === 0 ? 6 : day - 1;
    return addDays(new Date(date.getFullYear(), date.getMonth(), date.getDate()), -back);
}

/** The 42 days of a Monday-first month grid, including the outside days. */
export function monthGrid(monthDate) {
    const first = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1);
    const start = startOfWeek(first);
    return Array.from({ length: 42 }, (_, index) => addDays(start, index));
}

export function isSameDay(a, b) {
    return !!a && !!b && toDateKey(a) === toDateKey(b);
}

export function isToday(date) {
    return isSameDay(date, new Date());
}

/* Pinned, not the browser's. A household in the US expects
   "December 18" and "4:00 PM" whatever a visiting laptop is set to, and
   the backend already keeps the household's own timezone -- so the
   LOCALE is fixed here while the ZONE stays the household's. */
export const LOCALE = "en-US";

/** The local day an ISO instant falls on, as a YYYY-MM-DD key. */
export function dateKeyOf(iso) {
    if (!iso) return null;
    const parsed = new Date(iso);
    return Number.isNaN(parsed.getTime()) ? null : toDateKey(parsed);
}

/** { time: "4:00", suffix: "PM" } -- the two halves .agenda-time wants. */
export function clockParts(iso) {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return { time: "", suffix: "" };

    const formatted = parsed.toLocaleTimeString(LOCALE, {
        hour: "numeric",
        minute: "2-digit",
    });

    const match = formatted.match(/^(.*?)\s*([AP]\.?M\.?)$/i);
    return match
        ? { time: match[1].trim(), suffix: match[2].toUpperCase() }
        : { time: formatted, suffix: "" };
}

export function formatTime(iso) {
    const { time, suffix } = clockParts(iso);
    return suffix ? `${time} ${suffix}` : time;
}

export function formatDayLong(date) {
    return date.toLocaleDateString(LOCALE, {
        weekday: "long",
        month: "long",
        day: "numeric",
    });
}

export function formatMonthYear(date) {
    return date.toLocaleDateString(LOCALE, {
        month: "long",
        year: "numeric",
    });
}

/** "2h ago", "3d ago" -- relative age for a note or an activity row. */
export function timeAgo(iso) {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return "";

    const seconds = Math.round((Date.now() - parsed.getTime()) / 1000);
    if (seconds < 60) return "just now";

    const minutes = Math.round(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;

    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours}h ago`;

    const days = Math.round(hours / 24);
    if (days < 7) return `${days}d ago`;

    return parsed.toLocaleDateString(LOCALE, {
        month: "short",
        day: "numeric",
    });
}

/** An ISO instant as the value a <input type="datetime-local"> wants. */
export function toLocalInputValue(iso) {
    if (!iso) return "";
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return "";
    const offsetMs = parsed.getTimezoneOffset() * 60 * 1000;
    return new Date(parsed.getTime() - offsetMs).toISOString().slice(0, 16);
}

/** The value of a datetime-local input back to an ISO instant, or null. */
export function fromLocalInputValue(value) {
    if (!value) return null;
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}
