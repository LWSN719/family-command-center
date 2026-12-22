import api from "./api";

const PAGE_SIZE = 200;

export async function getEvents({ start, end, member } = {}) {
    const filters = {
        page_size: PAGE_SIZE,
    };

    if (start) {
        filters.start = start;
    }

    if (end) {
        filters.end = end;
    }

    if (member) {
        filters.member = member;
    }

    const response = await api.get("events/", {
        params: filters,
    });

    return response.data;
}

export async function createEvent(eventData) {
    const response = await api.post("events/", eventData);
    return response.data;
}

export async function updateEvent(id, changes) {
    const response = await api.patch(`events/${id}/`, changes);
    return response.data;
}

export async function deleteEvent(id) {
    await api.delete(`events/${id}/`);

    return {
        deleted: true,
        id: id,
    };
}