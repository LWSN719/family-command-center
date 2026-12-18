import api from "./api";

/*
 * Missions. Paths match mission_app/urls.py:
 *   /api/missions/                 CRUD -- parent-only for writes
 *   /api/missions/{id}/complete/   the assignee (or a parent) marks it done
 *   /api/missions/{id}/approve/    a parent approves; XP is awarded here
 *   /api/missions/{id}/reject/     a parent sends it back with a note
 *
 * Status moves only through those three actions, never through PATCH, so
 * XP can't be awarded by writing a field.
 */

export const getMissions = async (filters = {}) => {
    const response = await api.get("missions/", { params: filters });
    return response.data;
};

export const createMission = async (missionData) => {
    const response = await api.post("missions/", missionData);
    return response.data;
};

export const updateMission = async (id, missionData) => {
    const response = await api.patch(`missions/${id}/`, missionData);
    return response.data;
};

export const deleteMission = async (id) => {
    await api.delete(`missions/${id}/`);
    return { deleted: true };
};

export const completeMission = async (id) => {
    const response = await api.post(`missions/${id}/complete/`);
    return response.data;
};

/**
 * Approve a mission. This is where XP is actually distributed.
 *
 * Returns `{ mission, xp_awarded, member_xp_total, member_xp_balance,
 * level, achievements_unlocked }` -- the award, the assignee's new totals
 * and any badges the approval unlocked, all from the one transaction that
 * wrote them, so nothing has to be polled for or recomputed.
 *
 * A parent cannot approve work they completed themselves; the API refuses
 * with `self_approval_forbidden`.
 */
export const approveMission = async (id) => {
    const response = await api.post(`missions/${id}/approve/`);
    return response.data;
};

/** Send a mission back. Status returns to "assigned" with the note attached. */
export const rejectMission = async (id, note) => {
    const response = await api.post(`missions/${id}/reject/`, { note });
    return response.data;
};
