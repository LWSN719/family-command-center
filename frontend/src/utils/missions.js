/* Helpers for grouping a household's missions.

   The mission board shows a parent two lists: their own work, and
   everyone else's. Splitting is done here rather than in the page so the
   one rule that matters -- every mission lands in exactly one list, and
   none is dropped -- can be read and tested on its own. */

// Open work first, finished work last -- the order a family reads it in.
export const STATUS_ORDER = {
    pending_approval: 0,
    assigned: 1,
    rejected: 2,
    expired: 3,
    approved: 4,
};

/** A copy of `missions`, most-urgent status first. */
export function sortByStatus(missions) {
    return [...missions].sort(
        (a, b) =>
            (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9)
    );
}

/**
 * Split a parent's missions into their own and the rest of the household.
 *
 * `mine` is every mission assigned to `memberId`; `household` is
 * everything else, which includes the unassigned pool -- those are
 * nobody's yet, and leaving them out would make a mission a parent can
 * see through the API vanish from the only page that lists it.
 *
 * The two lists are a partition: `mine.length + household.length` always
 * equals `missions.length`, and no mission appears in both.
 */
export function splitOwnMissions(missions, memberId) {
    const mine = [];
    const household = [];

    for (const mission of missions) {
        (mission.assignee === memberId ? mine : household).push(mission);
    }

    return { mine: sortByStatus(mine), household: sortByStatus(household) };
}

/** How many of these are waiting on a parent to approve them. */
export function pendingApprovalCount(missions) {
    return missions.filter(
        (mission) => mission.status === "pending_approval"
    ).length;
}
