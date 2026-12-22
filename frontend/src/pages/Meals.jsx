import { useEffect, useState } from "react";
import {
    ChevronLeft,
    ChevronRight,
    CookingPot,
    ExternalLink,
    Plus,
} from "lucide-react";

import PageShell from "../components/PageShell";
import SkeletonList from "../components/SkeletonList";
import MealForm from "../components/meals/MealForm";
import { useAuth } from "../context/useAuth";

import { MEAL_SLOTS, getMeals } from "../services/mealService";
import { getMembers } from "../services/householdService";
import { listOf, readError } from "../utils/collections";

import {
    addDays,
    isToday,
    LOCALE,
    startOfWeek,
    toDateKey,
} from "../utils/dates.js";

import { initialsFromName } from "../utils/profile";

export default function Meals() {
    const { user } = useAuth();
    const isParent = user.role === "parent";

    const [weekStart, setWeekStart] = useState(
        () => startOfWeek(new Date())
    );

    const [meals, setMeals] = useState([]);
    const [members, setMembers] = useState([]);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");

    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState(null);
    const [slotTarget, setSlotTarget] = useState(null);

    const weekKey = toDateKey(weekStart);

    const days = [];

    for (let i = 0; i < 7; i++) {
        days.push(addDays(weekStart, i));
    }

    useEffect(() => {
        let cancelled = false;

        async function loadMeals() {
            setLoading(true);
            setError("");

            try {
                const data = await getMeals({
                    week: weekKey,
                });

                if (!cancelled) {
                    setMeals(listOf(data));
                }
            } catch (err) {
                if (!cancelled) {
                    setError(
                        readError(err, "Couldn't load the meal plan.")
                    );

                    setMeals([]);
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        }

        loadMeals();

        return () => {
            cancelled = true;
        };
    }, [weekKey]);

    useEffect(() => {
        let cancelled = false;

        async function loadMembers() {
            try {
                const data = await getMembers();

                if (!cancelled) {
                    setMembers(listOf(data));
                }
            } catch {
                // The meal plan can still load without the member list.
            }
        }

        loadMembers();

        return () => {
            cancelled = true;
        };
    }, []);

    function findMeal(dateKey, slot) {
        return meals.find(
            (meal) =>
                meal.date === dateKey &&
                meal.slot === slot
        );
    }

    function handleSaved(saved) {
        setMeals((previous) => {
            const exists = previous.some(
                (entry) => entry.id === saved.id
            );

            if (exists) {
                return previous.map((entry) => {
                    if (entry.id === saved.id) {
                        return saved;
                    }

                    return entry;
                });
            }

            return [...previous, saved];
        });

        setError("");
        setNotice(`Saved “${saved.name}”.`);
    }

    function handleDeleted(meal) {
        setMeals((previous) =>
            previous.filter((entry) => entry.id !== meal.id)
        );

        setNotice(`Took “${meal.name}” off the plan.`);
    }

    const todayKey = toDateKey(new Date());
    const dinnerTonight = findMeal(todayKey, "dinner");
    const showsToday = days.some((day) => isToday(day));

    function openSlot(dateKey, slot) {
        if (!isParent) {
            return;
        }

        const existing = findMeal(dateKey, slot);

        setEditing(existing ?? null);

        setSlotTarget({
            date: dateKey,
            slot: slot,
        });

        setShowForm(true);
    }

    function planMeal() {
        let dateKey = weekKey;

        if (showsToday) {
            dateKey = todayKey;
        }

        openSlot(dateKey, "dinner");
    }

    function closeForm() {
        setShowForm(false);
        setEditing(null);
        setSlotTarget(null);
    }

    const weekEnd = addDays(weekStart, 6);

    const startLabel = weekStart.toLocaleDateString(LOCALE, {
        month: "short",
        day: "numeric",
    });

    const endLabel = weekEnd.toLocaleDateString(LOCALE, {
        month: "short",
        day: "numeric",
    });

    const weekLabel = `${startLabel} – ${endLabel}`;
    const plannedCount = meals.length;

    return (
        <PageShell
            eyebrow="Meal plan"
            title="Meals"
            actions={
                isParent ? (
                    <button
                        className="btn btn-primary"
                        type="button"
                        onClick={planMeal}
                        disabled={loading}
                    >
                        <Plus size={16} />
                        Plan a meal
                    </button>
                ) : null
            }
        >
            {error && (
                <div className="notice tone-danger" role="alert">
                    <p>{error}</p>
                </div>
            )}

            {notice && (
                <div className="notice tone-success" role="status">
                    <p>{notice}</p>
                </div>
            )}

            {showsToday && dinnerTonight && (
                <section className="panel panel-tinted tone-meals">
                    <div className="panel-body">
                        <div className="meal-tonight">
                            <span className="icon-tile icon-tile-lg tone-meals">
                                <CookingPot />
                            </span>

                            <div>
                                <p className="meal-tonight-label">
                                    Dinner tonight
                                </p>

                                <p className="meal-tonight-name">
                                    {dinnerTonight.name}
                                </p>

                                {dinnerTonight.cook_name && (
                                    <p className="meal-cook">
                                        <span
                                            className="avatar avatar-xs"
                                            aria-hidden="true"
                                        >
                                            {initialsFromName(
                                                dinnerTonight.cook_name
                                            )}
                                        </span>

                                        {dinnerTonight.cook_name} is cooking
                                    </p>
                                )}

                                {dinnerTonight.recipe_url && (
                                    <p className="meal-cook">
                                        <a
                                            className="link"
                                            href={dinnerTonight.recipe_url}
                                            target="_blank"
                                            rel="noreferrer noopener"
                                        >
                                            <ExternalLink size={13} />
                                            Recipe
                                        </a>
                                    </p>
                                )}
                            </div>
                        </div>
                    </div>
                </section>
            )}

            <section className="tile tone-meals">
                <header className="tile-head">
                    <h2 className="tile-title">
                        <CookingPot aria-hidden="true" /> {weekLabel}
                    </h2>

                    {plannedCount > 0 && (
                        <span className="tile-count">
                            {plannedCount}
                        </span>
                    )}

                    <span className="tile-rule" />

                    <button
                        className="btn btn-ghost btn-icon btn-sm"
                        type="button"
                        onClick={() =>
                            setWeekStart((week) => addDays(week, -7))
                        }
                        aria-label="Previous week"
                        title="Previous week"
                    >
                        <ChevronLeft />
                    </button>

                    <button
                        className="btn btn-ghost btn-sm"
                        type="button"
                        onClick={() =>
                            setWeekStart(startOfWeek(new Date()))
                        }
                    >
                        This week
                    </button>

                    <button
                        className="btn btn-ghost btn-icon btn-sm"
                        type="button"
                        onClick={() =>
                            setWeekStart((week) => addDays(week, 7))
                        }
                        aria-label="Next week"
                        title="Next week"
                    >
                        <ChevronRight />
                    </button>
                </header>

                {loading ? (
                    <SkeletonList
                        rows={5}
                        label="Loading the meal plan"
                    />
                ) : (
                    <div className="meal-plan">
                        <div
                            className="meal-plan-head"
                            aria-hidden="true"
                        >
                            <span />

                            {MEAL_SLOTS.map((slot) => (
                                <span key={slot.value}>
                                    {slot.label}
                                </span>
                            ))}
                        </div>

                        {days.map((day) => {
                            const dateKey = toDateKey(day);

                            const dayLabel = day.toLocaleDateString(
                                undefined,
                                {
                                    weekday: "long",
                                    month: "long",
                                    day: "numeric",
                                }
                            );

                            return (
                                <section
                                    className="meal-day"
                                    key={dateKey}
                                    data-today={
                                        isToday(day) ? "true" : undefined
                                    }
                                >
                                    <h3 className="meal-day-label">
                                        <span>
                                            {day.toLocaleDateString(
                                                undefined,
                                                { weekday: "short" }
                                            )}
                                        </span>

                                        {day.getDate()}
                                    </h3>

                                    {MEAL_SLOTS.map((slot) => (
                                        <MealCell
                                            key={slot.value}
                                            slot={slot}
                                            meal={findMeal(
                                                dateKey,
                                                slot.value
                                            )}
                                            canEdit={isParent}
                                            onOpen={() =>
                                                openSlot(
                                                    dateKey,
                                                    slot.value
                                                )
                                            }
                                            dayLabel={dayLabel}
                                        />
                                    ))}
                                </section>
                            );
                        })}
                    </div>
                )}

                {!loading && plannedCount === 0 && (
                    <div className="empty">
                        <CookingPot />

                        <p className="empty-title">
                            Nothing planned this week
                        </p>

                        <p className="empty-text">
                            {isParent
                                ? "Tap any slot above to put something on the menu."
                                : "A parent fills in the week's meals here."}
                        </p>
                    </div>
                )}
            </section>

            {showForm && slotTarget && (
                <MealForm
                    meal={editing}
                    members={members}
                    defaultDate={slotTarget.date}
                    defaultSlot={slotTarget.slot}
                    onClose={closeForm}
                    onSaved={handleSaved}
                    onDeleted={handleDeleted}
                />
            )}
        </PageShell>
    );
}

function MealCell({ slot, meal, canEdit, onOpen, dayLabel }) {
    const content = (
        <>
            <span className="meal-slot">
                {slot.label}
            </span>

            <span className="meal-name block">
                {meal ? meal.name : "Not planned"}
            </span>

            {meal && meal.cook_name && (
                <span className="meal-cook">
                    <span
                        className="avatar avatar-xs"
                        aria-hidden="true"
                    >
                        {initialsFromName(meal.cook_name)}
                    </span>

                    {meal.cook_name}
                </span>
            )}
        </>
    );

    if (!canEdit) {
        return (
            <div
                className="meal"
                data-slot={slot.value}
                data-empty={meal ? undefined : "true"}
            >
                {content}
            </div>
        );
    }

    let buttonLabel =
        `Plan ${slot.label.toLowerCase()} for ${dayLabel}`;

    if (meal) {
        buttonLabel =
            `Edit ${slot.label.toLowerCase()} on ${dayLabel}: ${meal.name}`;
    }

    return (
        <button
            className="meal items-start text-left"
            type="button"
            data-slot={slot.value}
            data-empty={meal ? undefined : "true"}
            onClick={onOpen}
            aria-label={buttonLabel}
        >
            {content}
        </button>
    );
}