import api from "./api";

/*
 * Shopping lists. Paths match list_app/urls.py:
 *   /api/lists/                 the lists themselves -- PARENT-only writes
 *   /api/lists/{id}/items/      GET and POST items -- open to EVERY member
 *   /api/list-items/{id}/       PATCH and DELETE one item -- every member
 *
 * The split is deliberate and worth keeping straight: a child may add
 * things to the list and tick them off, but may not create or delete a
 * whole list. There is no POST on /api/list-items/ at all; a new item is
 * always created under its list.
 */

export const getLists = async () => {
    const response = await api.get("lists/", { params: { page_size: 200 } });
    return response.data;
};

export const createList = async (listData) => {
    const response = await api.post("lists/", listData);
    return response.data;
};

export const updateList = async (id, changes) => {
    const response = await api.patch(`lists/${id}/`, changes);
    return response.data;
};

export const deleteList = async (id) => {
    await api.delete(`lists/${id}/`);
    return { deleted: true, id };
};

export const getListItems = async (listId) => {
    const response = await api.get(`lists/${listId}/items/`, {
        params: { page_size: 200 },
    });
    return response.data;
};

export const addListItem = async (listId, itemData) => {
    const response = await api.post(`lists/${listId}/items/`, itemData);
    return response.data;
};

export const updateListItem = async (itemId, changes) => {
    const response = await api.patch(`list-items/${itemId}/`, changes);
    return response.data;
};

export const deleteListItem = async (itemId) => {
    await api.delete(`list-items/${itemId}/`);
    return { deleted: true, id: itemId };
};

/**
 * Tick an item off, or un-tick it.
 *
 * `done_at` and `done_by` are stamped by the server on the transition --
 * they are read-only on the serializer -- so this sends only `is_done` and
 * takes the names back from the response.
 */
export const setListItemDone = async (itemId, isDone) =>
    updateListItem(itemId, { is_done: isDone });
