/* Small helpers shared by the profile picker, the dashboard and the shell.
   Kept in one place so a member is drawn the same way everywhere. */

export const ROLE_LABEL = { parent: "Parent", child: "Child" };

/** "Maya Lawson", falling back to whatever name the API gave us. */
export function displayName(person) {
    if (!person) return "";
    if (person.display_name) return person.display_name;

    const full = [person.first_name, person.last_name]
        .filter(Boolean)
        .join(" ")
        .trim();

    return full || person.username || "";
}

/** Up to two letters for the avatar: "ML", or "MA" from a single name. */
export function initialsFor(person) {
    if (!person) return "";

    const first = person.first_name?.trim();
    const last = person.last_name?.trim();

    if (first || last) {
        return `${first?.[0] ?? ""}${last?.[0] ?? ""}`.toUpperCase();
    }

    return displayName(person).slice(0, 2).toUpperCase();
}

export function roleLabel(person) {
    return ROLE_LABEL[person?.role] ?? person?.role ?? "";
}

/** "4:05" -- how long a locked profile has left, for the picker. */
export function formatCountdown(totalSeconds) {
    const seconds = Math.max(0, Math.round(totalSeconds));
    const minutes = Math.floor(seconds / 60);
    return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

/** The colors AddChildForm offers; they match .avatar[data-color] in CSS. */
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
