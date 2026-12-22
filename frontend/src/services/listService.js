import api from "./api";

export async function getLists() {
    const response = await api.get("lists/", {
        params: {
            page_size: 200,
        },
    });

    return response.data;
}

export async function createList(listData) {
    const response = await api.post("lists/", listData);
    return response.data;
}

export async function updateList(id, changes) {
    const response = await api.patch(`lists/${id}/`, changes);
    return response.data;
}

export async function deleteList(id) {
    await api.delete(`lists/${id}/`);

    return {
        deleted: true,
        id: id,
    };
}

export async function getListItems(listId) {
    const response = await api.get(`lists/${listId}/items/`, {
        params: {
            page_size: 200,
        },
    });

    return response.data;
}

export async function addListItem(listId, itemData) {
    const response = await api.post(
        `lists/${listId}/items/`,
        itemData
    );

    return response.data;
}

export async function updateListItem(itemId, changes) {
    const response = await api.patch(
        `list-items/${itemId}/`,
        changes
    );

    return response.data;
}

export async function deleteListItem(itemId) {
    await api.delete(`list-items/${itemId}/`);

    return {
        deleted: true,
        id: itemId,
    };
}

export async function setListItemDone(itemId, isDone) {
    return updateListItem(itemId, {
        is_done: isDone,
    });
}