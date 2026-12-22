import api from "./api";

export async function getMeals({ week, start, end } = {}) {
    const filters = {
        page_size: 200,
    };

    if (week) {
        filters.week = week;
    }

    if (start) {
        filters.start = start;
    }

    if (end) {
        filters.end = end;
    }

    const response = await api.get("meals/", {
        params: filters,
    });

    return response.data;
}

export async function createMeal(mealData) {
    const response = await api.post("meals/", mealData);
    return response.data;
}

export async function updateMeal(id, changes) {
    const response = await api.patch(`meals/${id}/`, changes);
    return response.data;
}

export async function deleteMeal(id) {
    await api.delete(`meals/${id}/`);

    return {
        deleted: true,
        id: id,
    };
}

export const MEAL_SLOTS = [
    { value: "breakfast", label: "Breakfast" },
    { value: "lunch", label: "Lunch" },
    { value: "dinner", label: "Dinner" },
    { value: "snack", label: "Snack" },
];