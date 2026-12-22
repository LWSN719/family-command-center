export const STATUS_ORDER = {
    pending_approval: 0,
    assigned: 1,
    rejected: 2,
    expired: 3,
    approved: 4,
};

export function sortByStatus(missions) {
    const sorted = [...missions];

    sorted.sort((a, b) => {
        const first = STATUS_ORDER[a.status] ?? 9;
        const second = STATUS_ORDER[b.status] ?? 9;

        return first - second;
    });

    return sorted;
}

export function splitOwnMissions(missions, memberId) {
    const mine = [];
    const household = [];

    for (const mission of missions) {
        if (mission.assignee === memberId) {
            mine.push(mission);
        } else {
            household.push(mission);
        }
    }

    return {
        mine: sortByStatus(mine),
        household: sortByStatus(household),
    };
}

export function pendingApprovalCount(missions) {
    return missions.filter(
        (mission) => mission.status === "pending_approval"
    ).length;
}