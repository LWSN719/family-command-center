import api from "./api";

/*
 * Household events. Paths match calendar_app/urls.py:
 *   /api/events/       CRUD -- every member reads, only parents write
 *
 * Dates on the wire:
 *   ?start= / ?end=    plain YYYY-MM-DD, read in the household's timezone.
 *                      Omitting both does NOT mean "everything" -- the API
 *                      falls back to the current week -- so every caller
 *                      here passes an explicit range.
 *   starts_at/ends_at  ISO 8601 instants.
 *
 * Holidays are a separate, read-only integration (integrationService), not
 * events: they are never stored against a household.
 */

// A month grid spans 42 days, and a busy family can clear the default page
// of 50. Ask for the API's maximum so a month is always one request.
const PAGE_SIZE = 200;

export const getEvents = async ({ start, end, member } = {}) => {
    const response = await api.get("events/", {
        params: {
            ...(start ? { start } : {}),
            ...(end ? { end } : {}),
            ...(member ? { member } : {}),
            page_size: PAGE_SIZE,
        },
    });
    return response.data;
};

export const createEvent = async (eventData) => {
    const response = await api.post("events/", eventData);
    return response.data;
};

export const updateEvent = async (id, changes) => {
    const response = await api.patch(`events/${id}/`, changes);
    return response.data;
};

export const deleteEvent = async (id) => {
    await api.delete(`events/${id}/`);
    return { deleted: true, id };
};
