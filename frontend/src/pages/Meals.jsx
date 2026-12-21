import { useEffect, useMemo, useState } from "react";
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
import { addDays, isToday, LOCALE, startOfWeek, toDateKey } from "../utils/dates.js";
import { initialsFromName } from "../utils/profile";

/**
 * The week's meal plan.
 *
 * `?week=` takes any day in the week and the API returns its Monday to
 * Sunday, matching the ISO weeks the calendar uses -- so a week here and a
 * week there are the same seven days.
 *
 * The grid always draws all four slots on all seven days, planned or not.
 * An empty slot is a real affordance for a parent (tap it to plan that
 * meal) and an honest "not planned" for everybody else, rather than a gap
 * that reads as a loading failure.
 */
export default function Meals() {
    const { user } = useAuth();
    const isParent = user.role === "parent";

    const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
    const [meals, setMeals] = useState([]);
    const [members, setMembers] = useState([]);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");

    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState(null);
    const [slotTarget, setSlotTarget] = useState(null);

    const weekKey = toDateKey(weekStart);

    const days = useMemo(
        () => Array.from({ length: 7 }, (_, index) => addDays(weekStart, index)),
        [weekStart]
    );

    useEffect(() => {
        let cancelled = false;

        const load = async () => {
            setLoading(true);
            setError("");

            try {
                const data = await getMeals({ week: weekKey });
                if (!cancelled) setMeals(listOf(data));
            } catch (err) {
                if (!cancelled) {
                    setError(readError(err, "Couldn't load the meal plan."));
                    setMeals([]);
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        load();

        return () => {
            cancelled = true;
        };
    }, [weekKey]);

    useEffect(() => {
        let cancelled = false;

        getMembers()
            .then((data) => {
                if (!cancelled) setMembers(listOf(data));
            })
            .catch(() => {
                // Only used to pick a cook.
            });

        return () => {
            cancelled = true;
        };
    }, []);

    /* "2026-12-18|dinner" -> the meal, so a cell is one lookup rather than
       a scan of the week per slot. */
    const byDayAndSlot = useMemo(() => {
        const map = new Map();
        for (const meal of meals) {
            map.set(`${meal.date}|${meal.slot}`, meal);
        }
        return map;
    }, [meals]);

    const handleSaved = (saved) => {
        setMeals((previous) =>
            previous.some((entry) => entry.id === saved.id)
                ? previous.map((entry) =>
                      entry.id === saved.id ? saved : entry
                  )
                : [...previous, saved]
        );
        setError("");
        setNotice(`Saved “${saved.name}”.`);
    };

    const handleDeleted = (meal) => {
        setMeals((previous) =>
            previous.filter((entry) => entry.id !== meal.id)
        );
        setNotice(`Took “${meal.name}” off the plan.`);
    };

    const todayKey = toDateKey(new Date());
    const dinnerTonight = byDayAndSlot.get(`${todayKey}|dinner`);
    const showsToday = days.some((day) => isToday(day));

    const openSlot = (dateKey, slot) => {
        if (!isParent) return;
        const existing = byDayAndSlot.get(`${dateKey}|${slot}`);
        setEditing(existing ?? null);
        setSlotTarget({ date: dateKey, slot });
        setShowForm(true);
    };

    const weekLabel = `${weekStart.toLocaleDateString(LOCALE, {
        month: "short",
        day: "numeric",
    })} – ${addDays(weekStart, 6).toLocaleDateString(LOCALE, {
        month: "short",
        day: "numeric",
    })}`;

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
                        onClick={() =>
                            openSlot(
                                // Planning from the header should land in
                                // the week being looked at, not jump the
                                // form back to today.
                                showsToday ? todayKey : toDateKey(weekStart),
                                "dinner"
                            )
                        }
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
                                            <ExternalLink size={13} /> Recipe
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
                        <span className="tile-count">{plannedCount}</span>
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
                        onClick={() => setWeekStart(startOfWeek(new Date()))}
                    >
                        This week
                    </button>

                    <button
                        className="btn btn-ghost btn-icon btn-sm"
                        type="button"
                        onClick={() => setWeekStart((week) => addDays(week, 7))}
                        aria-label="Next week"
                        title="Next week"
                    >
                        <ChevronRight />
                    </button>
                </header>

                {loading ? (
                    <SkeletonList rows={5} label="Loading the meal plan" />
                ) : (
                    <div className="meal-plan">
                        <div className="meal-plan-head" aria-hidden="true">
                            <span />
                            {MEAL_SLOTS.map((slot) => (
                                <span key={slot.value}>{slot.label}</span>
                            ))}
                        </div>

                        {days.map((day) => {
                            const dateKey = toDateKey(day);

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
                                            meal={byDayAndSlot.get(
                                                `${dateKey}|${slot.value}`
                                            )}
                                            canEdit={isParent}
                                            onOpen={() =>
                                                openSlot(dateKey, slot.value)
                                            }
                                            dayLabel={day.toLocaleDateString(
                                                undefined,
                                                {
                                                    weekday: "long",
                                                    month: "long",
                                                    day: "numeric",
                                                }
                                            )}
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
                        <p className="empty-title">Nothing planned this week</p>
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
                    onClose={() => {
                        setShowForm(false);
                        setEditing(null);
                        setSlotTarget(null);
                    }}
                    onSaved={handleSaved}
                    onDeleted={handleDeleted}
                />
            )}
        </PageShell>
    );
}

/**
 * One slot on one day.
 *
 * A parent gets a button, because tapping the slot is how a meal is
 * planned or changed. Everyone else gets the same cell as plain text --
 * not a disabled button, which would invite a tap and refuse it.
 */
function MealCell({ slot, meal, canEdit, onOpen, dayLabel }) {
    const inside = (
        <>
            <span className="meal-slot">{slot.label}</span>

            {/* A span, because this same markup is rendered inside a
                <button> for a parent, and a <button> may hold phrasing
                content only. */}
            <span className="meal-name block">
                {meal ? meal.name : "Not planned"}
            </span>

            {meal?.cook_name && (
                <span className="meal-cook">
                    <span className="avatar avatar-xs" aria-hidden="true">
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
                {inside}
            </div>
        );
    }

    return (
        <button
            className="meal items-start text-left"
            type="button"
            data-slot={slot.value}
            data-empty={meal ? undefined : "true"}
            onClick={onOpen}
            aria-label={
                meal
                    ? `Edit ${slot.label.toLowerCase()} on ${dayLabel}: ${meal.name}`
                    : `Plan ${slot.label.toLowerCase()} for ${dayLabel}`
            }
        >
            {inside}
        </button>
    );
}
