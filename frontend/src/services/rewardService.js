import api from "./api";

/*
 * Rewards and redemptions. Paths match reward_app/urls.py, which registers
 * both viewsets on the same router:
 *   /api/rewards/            CRUD, parent-only for writes
 *   /api/rewards/{id}/redeem/
 *   /api/redemptions/        list and read only -- no create route, because
 *                            a redemption is born with its XP debit
 *   /api/redemptions/{id}/{approve,deny,fulfill}/
 */

export const getRewards = async (filters = {}) => {
    const response = await api.get("rewards/", {
        params: filters,
    });

    return response.data;
};

export const createReward = async (rewardData) => {
    const response = await api.post("rewards/", rewardData);
    return response.data;
};

export const updateReward = async (id, rewardData) => {
    const response = await api.patch(
        `rewards/${id}/`,
        rewardData
    );

    return response.data;
};

/**
 * Delete a reward -- or retire it, which is what the API does instead when
 * the reward has been redeemed before, so the XP ledger keeps pointing at
 * something real.
 *
 *   204 No Content  -> really gone
 *   200 OK + reward -> deactivated, body is the updated reward
 *
 * Returns `{ deleted, reward }` so the caller can tell the two apart
 * without inspecting status codes itself.
 */
export const deleteReward = async (id) => {
    const response = await api.delete(`rewards/${id}/`);

    return {
        deleted: response.status === 204,
        reward: response.status === 204 ? null : response.data,
    };
};

/**
 * Spend the caller's own XP on a reward.
 *
 * Returns `{ redemption, xp_spent, member_xp_balance, member_xp_total,
 * level }` -- the new balance comes back with the redemption, so the UI
 * never has to work it out by subtraction.
 */
export const redeemReward = async (id) => {
    const response = await api.post(
        `rewards/${id}/redeem/`
    );

    return response.data;
};

export const getRedemptions = async (filters = {}) => {
    const response = await api.get("redemptions/", {
        params: filters,
    });

    return response.data;
};

export const approveRedemption = async (id) => {
    const response = await api.post(
        `redemptions/${id}/approve/`
    );

    return response.data;
};

/**
 * Deny a redemption and refund its XP in full.
 *
 * Denying *is* the refund -- there is no separate refund endpoint, because
 * XP is debited the moment a reward is redeemed and the only way it comes
 * back is this one. Works on a pending or an already-approved redemption
 * (Redemption.is_refundable); anything else returns 409.
 *
 * Returns `{ redemption, xp_refunded, member_xp_balance, member_xp_total,
 * level }`.
 */
export const denyRedemption = async (id, note = "") => {
    const response = await api.post(
        `redemptions/${id}/deny/`,
        { note }
    );

    return response.data;
};

export const fulfillRedemption = async (id) => {
    const response = await api.post(
        `redemptions/${id}/fulfill/`
    );

    return response.data;
};