import api from "./api";

/*
 * Achievements. Paths match achievement_app/urls.py and the members route
 * in household_app:
 *   /api/achievements/                  the whole catalog, earned state
 *                                       folded in for one member
 *   /api/members/{id}/achievements/     only what that member has earned
 *
 * The catalog is read-only: badges are defined in
 * achievement_app/catalog.py and awarded by the engine on mission
 * approval, so there is nothing to POST.
 */

/**
 * The full badge catalog with `earned`, `earned_at` and `progress`.
 *
 * `member` chooses whose state to show and defaults to the caller. A child
 * may only ask about themselves; asking about anyone else returns the
 * catalog with every badge unearned rather than an error, which is the
 * API's way of not confirming another member's standing.
 */
export const getAchievements = async (member) => {
    const response = await api.get("achievements/", {
        params: {
            ...(member ? { member } : {}),
            // The catalog is small and fixed today, but asking for it in
            // one page keeps the grid from silently truncating if it grows.
            page_size: 200,
        },
    });
    return response.data;
};

/** Just the badges one member has already earned, newest first. */
export const getMemberAchievements = async (memberId) => {
    const response = await api.get(`members/${memberId}/achievements/`);
    return response.data;
};
