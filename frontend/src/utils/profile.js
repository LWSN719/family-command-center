export const ROLE_LABEL = {
    parent: "Parent",
    child: "Child",
};

export function displayName(person) {
    if (!person) {
        return "";
    }

    if (person.display_name) {
        return person.display_name;
    }

    const first = person.first_name || "";
    const last = person.last_name || "";
    const fullName = `${first} ${last}`.trim();

    return fullName || person.username || "";
}

export function initialsFor(person) {
    if (!person) {
        return "";
    }

    const first = (person.first_name || "").trim();
    const last = (person.last_name || "").trim();

    if (first || last) {
        return (first.charAt(0) + last.charAt(0)).toUpperCase();
    }

    return displayName(person).slice(0, 2).toUpperCase();
}

export function initialsFromName(name) {
    if (!name || !name.trim()) {
        return "";
    }

    const parts = name.trim().split(/\s+/);

    if (parts.length === 1) {
        return parts[0].slice(0, 2).toUpperCase();
    }

    const first = parts[0];
    const last = parts[parts.length - 1];

    return (first.charAt(0) + last.charAt(0)).toUpperCase();
}

export function roleLabel(person) {
    if (!person) {
        return "";
    }

    return ROLE_LABEL[person.role] ?? person.role ?? "";
}

export function formatCountdown(totalSeconds) {
    const seconds = Math.max(0, Math.round(totalSeconds));
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = String(seconds % 60).padStart(2, "0");

    return `${minutes}:${remainingSeconds}`;
}

export const AVATAR_COLORS = [
    { value: "blue", label: "Blue" },
    { value: "green", label: "Green" },
    { value: "teal", label: "Teal" },
    { value: "orange", label: "Orange" },
    { value: "red", label: "Red" },
    { value: "pink", label: "Pink" },
    { value: "purple", label: "Purple" },
    { value: "brown", label: "Brown" },
    { value: "yellow", label: "Yellow" },
    { value: "gray", label: "Gray" },
];