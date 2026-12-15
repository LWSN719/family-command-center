import api from "./api";

export const getHouseholds = async () => {
    const response = await api.get("households/");
    return response.data;
};

export const createHousehold = async (householdData) => {
    const response = await api.post("households/", householdData);
    return response.data;
};

export const getHousehold = async (id) => {
    const response = await api.get(`households/${id}/`);
    return response.data;
};

export const updateHousehold = async (id, householdData) => {
    const response = await api.patch(`households/${id}/`, householdData);
    return response.data;
};

export const joinHousehold = async (inviteCode) => {
    const response = await api.post("households/join/", {
        invite_code: inviteCode,
    });
    return response.data;
};

export const getMembers = async () => {
    const response = await api.get("members/");
    return response.data;
};

export const getMemberXp = async (id) => {
    const response = await api.get(`members/${id}/xp/`);
    return response.data;
};