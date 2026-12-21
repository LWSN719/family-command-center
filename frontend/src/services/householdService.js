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

/**
 * Create a child profile under this household.
 *
 * `childData` is `{ first_name, last_name?, pin, avatar_color? }`. No
 * username and no password: the backend generates an internal username and
 * leaves the account without a usable password, so the profile exists only
 * behind its PIN.
 */
export const addChild = async (householdId, childData) => {
    const response = await api.post(
        `households/${householdId}/members/`,
        {
            ...childData,
            role: "child",
        }
    );

    return response.data;
};

/**
 * Set or reset a member's PIN from inside the app.
 *
 * A parent may reset any child's PIN without knowing the old one -- that
 * is what a forgotten PIN needs. Changing your own requires `current_pin`.
 */
export const setMemberPin = async (memberId, { pin, currentPin }) => {
    const response = await api.post(`members/${memberId}/pin/`, {
        pin,
        ...(currentPin ? { current_pin: currentPin } : {}),
    });

    return response.data;
};

/**
 * Change a member's role.
 *
 * Reuses the member detail route -- there is no separate role endpoint,
 * and the rules live on the server: only a parent may do this, nobody may
 * change their own role, another household's member 404s, and the last
 * parent cannot be demoted (409 `last_parent_required`). The UI mirrors
 * those rules; it does not enforce them.
 */
export const updateMemberRole = async (memberId, role) => {
    const response = await api.patch(`members/${memberId}/`, { role });
    return response.data;
};
