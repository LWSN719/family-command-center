import api from "./api";

export async function getRewards(filters = {}) {
    const response = await api.get("rewards/", {
        params: filters,
    });

    return response.data;
}

export async function createReward(rewardData) {
    const response = await api.post("rewards/", rewardData);
    return response.data;
}

export async function updateReward(id, rewardData) {
    const response = await api.patch(
        `rewards/${id}/`,
        rewardData
    );

    return response.data;
}

export async function deleteReward(id) {
    const response = await api.delete(`rewards/${id}/`);

    if (response.status === 204) {
        return {
            deleted: true,
            reward: null,
        };
    }

    return {
        deleted: false,
        reward: response.data,
    };
}

export async function redeemReward(id) {
    const response = await api.post(`rewards/${id}/redeem/`);
    return response.data;
}

export async function getRedemptions(filters = {}) {
    const response = await api.get("redemptions/", {
        params: filters,
    });

    return response.data;
}

export async function approveRedemption(id) {
    const response = await api.post(`redemptions/${id}/approve/`);
    return response.data;
}

export async function denyRedemption(id, note = "") {
    const response = await api.post(`redemptions/${id}/deny/`, {
        note: note,
    });

    return response.data;
}

export async function fulfillRedemption(id) {
    const response = await api.post(`redemptions/${id}/fulfill/`);
    return response.data;
}