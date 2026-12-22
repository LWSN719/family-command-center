import api from "./api";

export async function getAchievements(member) {
    const filters = {
        page_size: 200,
    };

    if (member) {
        filters.member = member;
    }

    const response = await api.get("achievements/", {
        params: filters,
    });

    return response.data;
}

export async function getMemberAchievements(memberId) {
    const response = await api.get(
        `members/${memberId}/achievements/`
    );

    return response.data;
}