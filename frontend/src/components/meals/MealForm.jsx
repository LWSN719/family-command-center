import { useState } from "react";
import { CookingPot, Trash2, X } from "lucide-react";

import {
    MEAL_SLOTS,
    createMeal,
    deleteMeal,
    updateMeal,
} from "../../services/mealService";
import { readError } from "../../utils/collections";
import { displayName } from "../../utils/profile";

/**
 * Plan a meal, change one, or take one off the plan. Parents only.
 *
 * The model allows one meal per slot per day, and the serializer reports a
 * clash as a field error on `slot` rather than letting the unique
 * constraint raise -- so a second dinner on the same evening lands under
 * the slot picker as "A dinner is already planned for ...", which is where
 * the reader can act on it.
 */
export default function MealForm({
    meal = null,
    members = [],
    defaultDate,
    defaultSlot = "dinner",
    onClose,
    onSaved,
    onDeleted,
}) {
    const editing = !!meal;

    const [form, setForm] = useState({
        date: meal?.date ?? defaultDate,
        slot: meal?.slot ?? defaultSlot,
        name: meal?.name ?? "",
        notes: meal?.notes ?? "",
        recipe_url: meal?.recipe_url ?? "",
        cook: meal?.cook != null ? String(meal.cook) : "",
    });

    const [loading, setLoading] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [error, setError] = useState("");
    const [fieldErrors, setFieldErrors] = useState({});

    const handleChange = (event) => {
        const { name, value } = event.target;
        setForm((previous) => ({ ...previous, [name]: value }));
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        setError("");
        setFieldErrors({});

        if (!form.name.trim()) {
            setFieldErrors({ name: "What's on the menu?" });
            return;
        }

        setLoading(true);

        try {
            const payload = {
                date: form.date,
                slot: form.slot,
                name: form.name.trim(),
                notes: form.notes.trim(),
                recipe_url: form.recipe_url.trim(),
                // "" would be sent as a blank pk; null means "nobody yet".
                cook: form.cook ? Number(form.cook) : null,
            };

            const saved = editing
                ? await updateMeal(meal.id, payload)
                : await createMeal(payload);

            onSaved(saved);
            onClose();
        } catch (err) {
            const data = err.response?.data ?? {};

            if (data.detail) {
                setError(data.detail);
            } else if (typeof data === "object" && Object.keys(data).length) {
                setFieldErrors(data);
            } else {
                setError(readError(err, "Couldn't save this meal."));
            }
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async () => {
        setDeleting(true);
        setError("");

        try {
            await deleteMeal(meal.id);
            onDeleted(meal);
            onClose();
        } catch (err) {
            setError(readError(err, "Couldn't remove this meal."));
        } finally {
            setDeleting(false);
        }
    };

    const errorFor = (name) => {
        const value = fieldErrors[name];
        return Array.isArray(value) ? value[0] : value;
    };

    const busy = loading || deleting;

    return (
        <div
            className="modal-scrim"
            role="dialog"
            aria-modal="true"
            aria-labelledby="meal-form-title"
        >
            <div className="panel modal-panel">
                <header className="section-head">
                    <h2 className="section-title" id="meal-form-title">
                        <CookingPot />{" "}
                        {editing ? "Edit meal" : "Plan a meal"}
                    </h2>

                    <button
                        className="btn btn-ghost btn-icon"
                        type="button"
                        onClick={onClose}
                        aria-label="Close"
                        disabled={busy}
                    >
                        <X />
                    </button>
                </header>

                {error && (
                    <div className="notice tone-danger" role="alert">
                        <p>{error}</p>
                    </div>
                )}

                <form className="form" onSubmit={handleSubmit}>
                    <div className="form-row">
                        <div className="field">
                            <label className="field-label" htmlFor="meal-date">
                                Day
                            </label>
                            <input
                                className="input"
                                id="meal-date"
                                name="date"
                                type="date"
                                value={form.date}
                                onChange={handleChange}
                                aria-invalid={
                                    errorFor("date") ? "true" : undefined
                                }
                                required
                            />
                            {errorFor("date") && (
                                <p className="field-error">
                                    {errorFor("date")}
                                </p>
                            )}
                        </div>

                        <div className="field">
                            <label className="field-label" htmlFor="meal-slot">
                                Meal
                            </label>
                            <select
                                className="input"
                                id="meal-slot"
                                name="slot"
                                value={form.slot}
                                onChange={handleChange}
                                aria-invalid={
                                    errorFor("slot") ? "true" : undefined
                                }
                            >
                                {MEAL_SLOTS.map((option) => (
                                    <option
                                        key={option.value}
                                        value={option.value}
                                    >
                                        {option.label}
                                    </option>
                                ))}
                            </select>
                            {errorFor("slot") && (
                                <p className="field-error">
                                    {errorFor("slot")}
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="field">
                        <label className="field-label" htmlFor="meal-name">
                            On the menu
                        </label>
                        <input
                            className="input"
                            id="meal-name"
                            name="name"
                            value={form.name}
                            onChange={handleChange}
                            maxLength={200}
                            placeholder="Sheet-pan chicken fajitas"
                            aria-invalid={errorFor("name") ? "true" : undefined}
                            required
                        />
                        {errorFor("name") && (
                            <p className="field-error">{errorFor("name")}</p>
                        )}
                    </div>

                    <div className="field">
                        <label className="field-label" htmlFor="meal-cook">
                            Who is cooking{" "}
                            <span className="optional">optional</span>
                        </label>
                        <select
                            className="input"
                            id="meal-cook"
                            name="cook"
                            value={form.cook}
                            onChange={handleChange}
                        >
                            <option value="">Nobody yet</option>

                            {members.map((member) => (
                                <option key={member.id} value={member.id}>
                                    {displayName(member)}
                                </option>
                            ))}
                        </select>
                        {errorFor("cook") && (
                            <p className="field-error">{errorFor("cook")}</p>
                        )}
                    </div>

                    <div className="field">
                        <label className="field-label" htmlFor="meal-recipe">
                            Recipe link{" "}
                            <span className="optional">optional</span>
                        </label>
                        <input
                            className="input"
                            id="meal-recipe"
                            name="recipe_url"
                            type="url"
                            value={form.recipe_url}
                            onChange={handleChange}
                            placeholder="https://"
                            aria-invalid={
                                errorFor("recipe_url") ? "true" : undefined
                            }
                        />
                        {errorFor("recipe_url") && (
                            <p className="field-error">
                                {errorFor("recipe_url")}
                            </p>
                        )}
                    </div>

                    <div className="field">
                        <label className="field-label" htmlFor="meal-notes">
                            Notes <span className="optional">optional</span>
                        </label>
                        <textarea
                            className="input"
                            id="meal-notes"
                            name="notes"
                            rows={3}
                            value={form.notes}
                            onChange={handleChange}
                            placeholder="Take the chicken out of the freezer in the morning."
                        />
                    </div>

                    <div className="btn-row">
                        <button
                            className="btn btn-ghost"
                            type="button"
                            onClick={onClose}
                            disabled={busy}
                        >
                            Cancel
                        </button>

                        {editing && (
                            <button
                                className="btn btn-danger"
                                type="button"
                                onClick={handleDelete}
                                disabled={busy}
                            >
                                <Trash2 />
                                {deleting ? "Removing…" : "Remove"}
                            </button>
                        )}

                        <button
                            className="btn btn-primary"
                            type="submit"
                            disabled={busy}
                        >
                            <CookingPot />
                            {loading
                                ? "Saving…"
                                : editing
                                  ? "Save changes"
                                  : "Add to the plan"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
