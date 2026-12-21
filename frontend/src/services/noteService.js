import api from "./api";

/*
 * The household notice board. Paths match note_app/urls.py:
 *   /api/notes/        CRUD -- every member reads, only parents write
 *
 * An expired announcement drops off the board by default; ?include_expired
 * brings it back, which is what the board's "show expired" toggle sends.
 */

export const getNotes = async ({ includeExpired = false, pinned } = {}) => {
    const response = await api.get("notes/", {
        params: {
            ...(includeExpired ? { include_expired: "true" } : {}),
            ...(pinned ? { pinned: "true" } : {}),
            page_size: 200,
        },
    });
    return response.data;
};

export const createNote = async (noteData) => {
    const response = await api.post("notes/", noteData);
    return response.data;
};

export const updateNote = async (id, changes) => {
    const response = await api.patch(`notes/${id}/`, changes);
    return response.data;
};

export const deleteNote = async (id) => {
    await api.delete(`notes/${id}/`);
    return { deleted: true, id };
};
