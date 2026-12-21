import api from "./api";

/*
 * The shared meal plan. Paths match meal_app/urls.py:
 *   /api/meals/        CRUD -- every member reads, only parents write
 *
 * ?week=YYYY-MM-DD returns the Monday-to-Sunday week containing that date,
 * so any day in the week is a valid argument. The model allows one meal per
 * slot per day, and the serializer reports a clash as a field error on
 * `slot` rather than a 500 -- MealForm surfaces that as written.
 */

export const getMeals = async ({ week, start, end } = {}) => {
    const response = await api.get("meals/", {
        params: {
            ...(week ? { week } : {}),
            ...(start ? { start } : {}),
            ...(end ? { end } : {}),
            page_size: 200,
        },
    });
    return response.data;
};

export const createMeal = async (mealData) => {
    const response = await api.post("meals/", mealData);
    return response.data;
};

export const updateMeal = async (id, changes) => {
    const response = await api.patch(`meals/${id}/`, changes);
    return response.data;
};

export const deleteMeal = async (id) => {
    await api.delete(`meals/${id}/`);
    return { deleted: true, id };
};

export const MEAL_SLOTS = [
    { value: "breakfast", label: "Breakfast" },
    { value: "lunch", label: "Lunch" },
    { value: "dinner", label: "Dinner" },
    { value: "snack", label: "Snack" },
];
