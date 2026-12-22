export const WEEKDAYS_SHORT = [
    "Mon",
    "Tue",
    "Wed",
    "Thu",
    "Fri",
    "Sat",
    "Sun",
];

export const LOCALE = "en-US";

export function toDateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

export function fromDateKey(key) {
    if (!key) {
        return null;
    }

    const parts = key.split("-");

    const year = Number(parts[0]);
    const month = Number(parts[1]);
    const day = Number(parts[2]);

    if (!year || !month || !day) {
        return null;
    }

    return new Date(year, month - 1, day);
}

export function addDays(date, count) {
    const next = new Date(date);

    next.setDate(next.getDate() + count);

    return next;
}

export function addMonths(date, count) {
    return new Date(
        date.getFullYear(),
        date.getMonth() + count,
        1
    );
}

export function startOfWeek(date) {
    const day = date.getDay();

    let back = day - 1;

    if (day === 0) {
        back = 6;
    }

    const localDate = new Date(
        date.getFullYear(),
        date.getMonth(),
        date.getDate()
    );

    return addDays(localDate, -back);
}

export function monthGrid(monthDate) {
    const first = new Date(
        monthDate.getFullYear(),
        monthDate.getMonth(),
        1
    );

    const start = startOfWeek(first);
    const days = [];

    for (let i = 0; i < 42; i++) {
        days.push(addDays(start, i));
    }

    return days;
}

export function isSameDay(a, b) {
    if (!a || !b) {
        return false;
    }

    return toDateKey(a) === toDateKey(b);
}

export function isToday(date) {
    return isSameDay(date, new Date());
}

export function dateKeyOf(iso) {
    if (!iso) {
        return null;
    }

    const parsed = new Date(iso);

    if (Number.isNaN(parsed.getTime())) {
        return null;
    }

    return toDateKey(parsed);
}

export function clockParts(iso) {
    const parsed = new Date(iso);

    if (Number.isNaN(parsed.getTime())) {
        return {
            time: "",
            suffix: "",
        };
    }

    const formatted = parsed.toLocaleTimeString(LOCALE, {
        hour: "numeric",
        minute: "2-digit",
    });

    const match = formatted.match(/^(.*?)\s*([AP]\.?M\.?)$/i);

    if (match) {
        return {
            time: match[1].trim(),
            suffix: match[2].toUpperCase(),
        };
    }

    return {
        time: formatted,
        suffix: "",
    };
}

export function formatTime(iso) {
    const { time, suffix } = clockParts(iso);

    if (suffix) {
        return `${time} ${suffix}`;
    }

    return time;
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

export function timeAgo(iso) {
    const parsed = new Date(iso);

    if (Number.isNaN(parsed.getTime())) {
        return "";
    }

    const seconds = Math.round(
        (Date.now() - parsed.getTime()) / 1000
    );

    if (seconds < 60) {
        return "just now";
    }

    const minutes = Math.round(seconds / 60);

    if (minutes < 60) {
        return `${minutes}m ago`;
    }

    const hours = Math.round(minutes / 60);

    if (hours < 24) {
        return `${hours}h ago`;
    }

    const days = Math.round(hours / 24);

    if (days < 7) {
        return `${days}d ago`;
    }

    return parsed.toLocaleDateString(LOCALE, {
        month: "short",
        day: "numeric",
    });
}

export function toLocalInputValue(iso) {
    if (!iso) {
        return "";
    }

    const parsed = new Date(iso);

    if (Number.isNaN(parsed.getTime())) {
        return "";
    }

    const offsetMs = parsed.getTimezoneOffset() * 60 * 1000;

    const localDate = new Date(
        parsed.getTime() - offsetMs
    );

    return localDate.toISOString().slice(0, 16);
}

export function fromLocalInputValue(value) {
    if (!value) {
        return null;
    }

    const parsed = new Date(value);

    if (Number.isNaN(parsed.getTime())) {
        return null;
    }

    return parsed.toISOString();
}