import api from "./api";

export async function getHouseholds() {
    const response = await api.get("households/");
    return response.data;
}

export async function createHousehold(householdData) {
    const response = await api.post("households/", householdData);
    return response.data;
}

export async function getHousehold(id) {
    const response = await api.get(`households/${id}/`);
    return response.data;
}

export async function updateHousehold(id, householdData) {
    const response = await api.patch(
        `households/${id}/`,
        householdData
    );

    return response.data;
}

export async function joinHousehold(inviteCode) {
    const response = await api.post("households/join/", {
        invite_code: inviteCode,
    });

    return response.data;
}

export async function getMembers() {
    const response = await api.get("members/");
    return response.data;
}

export async function getMemberXp(id) {
    const response = await api.get(`members/${id}/xp/`);
    return response.data;
}

export async function addChild(householdId, childData) {
    const data = {
        ...childData,
        role: "child",
    };

    const response = await api.post(
        `households/${householdId}/members/`,
        data
    );

    return response.data;
}

export async function setMemberPin(memberId, { pin, currentPin }) {
    const data = {
        pin: pin,
    };

    if (currentPin) {
        data.current_pin = currentPin;
    }

    const response = await api.post(
        `members/${memberId}/pin/`,
        data
    );

    return response.data;
}

export async function updateMemberRole(memberId, role) {
    const response = await api.patch(`members/${memberId}/`, {
        role: role,
    });

    return response.data;
}