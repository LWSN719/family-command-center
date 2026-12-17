import api from "./api";

export const getMissions = async () => {
    const response = await api.get("missions/");
    return response.data;
};

export const createMission = async (missionData) => {
    const response = await api.post("missions/", missionData);
    return response.data;
};

export const completeMission = async (id) => {
    const response = await api.post(`missions/${id}/complete/`);
    return response.data;
};

export const approveMission = async (id) => {
    const response = await api.post(`missions/${id}/approve/`);
    return response.data;
};

export const rejectMission = async (id, note) => {
    const response = await api.post(`missions/${id}/reject/`, {
        note,
    });

    return response.data;
};