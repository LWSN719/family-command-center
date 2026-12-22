import api from "./api";

export async function getNotes({ includeExpired = false, pinned } = {}) {
    const filters = {
        page_size: 200,
    };

    if (includeExpired) {
        filters.include_expired = "true";
    }

    if (pinned) {
        filters.pinned = "true";
    }

    const response = await api.get("notes/", {
        params: filters,
    });

    return response.data;
}

export async function createNote(noteData) {
    const response = await api.post("notes/", noteData);
    return response.data;
}

export async function updateNote(id, changes) {
    const response = await api.patch(`notes/${id}/`, changes);
    return response.data;
}

export async function deleteNote(id) {
    await api.delete(`notes/${id}/`);

    return {
        deleted: true,
        id: id,
    };
}