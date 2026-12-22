import api from "./api";

export async function getMissions(filters = {}) {
    const response = await api.get("missions/", {
        params: filters,
    });

    return response.data;
}

export async function createMission(missionData) {
    const response = await api.post("missions/", missionData);
    return response.data;
}

export async function updateMission(id, missionData) {
    const response = await api.patch(`missions/${id}/`, missionData);
    return response.data;
}

export async function deleteMission(id) {
    await api.delete(`missions/${id}/`);

    return { deleted: true };
}

export async function completeMission(id) {
    const response = await api.post(`missions/${id}/complete/`);
    return response.data;
}

export async function approveMission(id) {
    const response = await api.post(`missions/${id}/approve/`);
    return response.data;
}

export async function rejectMission(id, note) {
    const response = await api.post(`missions/${id}/reject/`, {
        note: note,
    });

    return response.data;
}