import { useState } from "react";
import { Gift, X } from "lucide-react";

import { createReward, updateReward } from "../../services/rewardService";

/**
 * Create or edit a reward. Parents only -- the API enforces that too.
 *
 * `reward` absent means "create"; passing one switches to edit and PATCHes
 * only what changed.
 *
 * Two fields need care because the API's types are narrower than an
 * <input>'s string:
 *   xp_cost  a positive integer, 1..100000 (reward_app.models.MAX_XP_COST)
 *   stock    null means unlimited, 0 means out of stock -- so an empty
 *            field has to become null, not 0 or "".
 */
const MAX_XP_COST = 100000;

export default function RewardForm({ reward = null, onClose, onSaved }) {
    const editing = !!reward;

    const [form, setForm] = useState({
        name: reward?.name ?? "",
        description: reward?.description ?? "",
        xp_cost: reward?.xp_cost != null ? String(reward.xp_cost) : "",
        // null (unlimited) has to show as an empty field, not "null".
        stock: reward?.stock != null ? String(reward.stock) : "",
        is_active: reward?.is_active ?? true,
        requires_approval: reward?.requires_approval ?? true,
    });

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [fieldErrors, setFieldErrors] = useState({});

    const handleChange = (event) => {
        const { name, type, checked, value } = event.target;

        setForm((previous) => ({
            ...previous,
            [name]: type === "checkbox" ? checked : value,
        }));
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        setError("");
        setFieldErrors({});

        const cost = Number(form.xp_cost);

        if (!Number.isInteger(cost) || cost < 1 || cost > MAX_XP_COST) {
            setFieldErrors({
                xp_cost: [`Enter a whole number between 1 and ${MAX_XP_COST}.`],
            });
            return;
        }

        const trimmedStock = form.stock.trim();
        let stock = null;

        if (trimmedStock !== "") {
            stock = Number(trimmedStock);
            if (!Number.isInteger(stock) || stock < 0) {
                setFieldErrors({
                    stock: ["Leave blank for unlimited, or enter 0 or more."],
                });
                return;
            }
        }

        setLoading(true);

        try {
            const payload = {
                name: form.name.trim(),
                description: form.description.trim(),
                xp_cost: cost,
                stock,
                is_active: form.is_active,
                requires_approval: form.requires_approval,
            };

            const saved = editing
                ? await updateReward(reward.id, payload)
                : await createReward(payload);

            onSaved(saved);
            onClose();
        } catch (err) {
            const data = err.response?.data ?? {};

            if (data.detail) {
                setError(data.detail);
            } else if (typeof data === "object") {
                // DRF field errors, e.g. { xp_cost: ["Ensure this value ..."] }
                setFieldErrors(data);
                if (!Object.keys(data).length) {
                    setError("Could not save this reward.");
                }
            } else {
                setError("Could not save this reward.");
            }
        } finally {
            setLoading(false);
        }
    };

    const errorFor = (name) => fieldErrors[name]?.[0];

    return (
        <div
            className="modal-scrim"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reward-form-title"
        >
            <div className="panel modal-panel">
                <header className="section-head">
                    <h2 className="section-title" id="reward-form-title">
                        <Gift /> {editing ? "Edit reward" : "New reward"}
                    </h2>

                    <button
                        className="btn btn-ghost btn-icon"
                        type="button"
                        onClick={onClose}
                        aria-label="Close"
                        disabled={loading}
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
                    <div className="field">
                        <label className="field-label" htmlFor="reward-name">
                            Name
                        </label>
                        <input
                            className="input"
                            id="reward-name"
                            name="name"
                            value={form.name}
                            onChange={handleChange}
                            maxLength={120}
                            aria-invalid={errorFor("name") ? "true" : undefined}
                            required
                        />
                        {errorFor("name") && (
                            <p className="field-error">{errorFor("name")}</p>
                        )}
                    </div>

                    <div className="field">
                        <label
                            className="field-label"
                            htmlFor="reward-description"
                        >
                            Description{" "}
                            <span className="optional">optional</span>
                        </label>
                        <textarea
                            className="input"
                            id="reward-description"
                            name="description"
                            rows={3}
                            value={form.description}
                            onChange={handleChange}
                        />
                    </div>

                    <div className="form-row">
                        <div className="field">
                            <label
                                className="field-label"
                                htmlFor="reward-xp-cost"
                            >
                                XP cost
                            </label>
                            <input
                                className="input"
                                id="reward-xp-cost"
                                name="xp_cost"
                                type="number"
                                inputMode="numeric"
                                min={1}
                                max={MAX_XP_COST}
                                step={1}
                                value={form.xp_cost}
                                onChange={handleChange}
                                aria-invalid={
                                    errorFor("xp_cost") ? "true" : undefined
                                }
                                required
                            />
                            {errorFor("xp_cost") && (
                                <p className="field-error">
                                    {errorFor("xp_cost")}
                                </p>
                            )}
                        </div>

                        <div className="field">
                            <label
                                className="field-label"
                                htmlFor="reward-stock"
                            >
                                Stock{" "}
                                <span className="optional">optional</span>
                            </label>
                            <input
                                className="input"
                                id="reward-stock"
                                name="stock"
                                type="number"
                                inputMode="numeric"
                                min={0}
                                step={1}
                                value={form.stock}
                                onChange={handleChange}
                                aria-describedby="reward-stock-hint"
                                aria-invalid={
                                    errorFor("stock") ? "true" : undefined
                                }
                            />
                            {errorFor("stock") ? (
                                <p className="field-error">
                                    {errorFor("stock")}
                                </p>
                            ) : (
                                <p
                                    className="field-hint"
                                    id="reward-stock-hint"
                                >
                                    Blank for unlimited. 0 is out of stock.
                                </p>
                            )}
                        </div>
                    </div>

                    <fieldset className="fieldset">
                        <legend>Availability</legend>

                        <label className="check">
                            <input
                                type="checkbox"
                                name="is_active"
                                checked={form.is_active}
                                onChange={handleChange}
                            />
                            Active — shows in the rewards list
                        </label>

                        <label className="check">
                            <input
                                type="checkbox"
                                name="requires_approval"
                                checked={form.requires_approval}
                                onChange={handleChange}
                            />
                            Needs a parent to approve each redemption
                        </label>
                    </fieldset>

                    <div className="btn-row">
                        <button
                            className="btn btn-ghost"
                            type="button"
                            onClick={onClose}
                            disabled={loading}
                        >
                            Cancel
                        </button>

                        <button
                            className="btn btn-primary"
                            type="submit"
                            disabled={loading}
                        >
                            <Gift />
                            {loading
                                ? "Saving…"
                                : editing
                                  ? "Save changes"
                                  : "Create reward"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
