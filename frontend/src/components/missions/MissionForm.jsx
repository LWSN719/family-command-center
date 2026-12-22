import { useState } from "react";
import { ListChecks, X } from "lucide-react";

import {
    createMission,
    updateMission,
} from "../../services/missionService";

import { displayName } from "../../utils/profile";

const MAX_XP_VALUE = 500;

function toLocalInputValue(iso) {
    if (!iso) {
        return "";
    }

    const date = new Date(iso);
    const offsetMs = date.getTimezoneOffset() * 60 * 1000;
    const localDate = new Date(date.getTime() - offsetMs);

    return localDate.toISOString().slice(0, 16);
}

export default function MissionForm({
    mission = null,
    members = [],
    onClose,
    onSaved,
}) {
    const editing = Boolean(mission);

    const [form, setForm] = useState({
        title: mission?.title ?? "",
        description: mission?.description ?? "",
        assignee: mission?.assignee != null
            ? String(mission.assignee)
            : "",
        tag: mission?.tag ?? "",
        xp_value: mission?.xp_value != null
            ? String(mission.xp_value)
            : "",
        due_at: toLocalInputValue(mission?.due_at),
    });

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [fieldErrors, setFieldErrors] = useState({});

    function handleChange(event) {
        const name = event.target.name;
        const value = event.target.value;

        setForm((previous) => ({
            ...previous,
            [name]: value,
        }));
    }

    function errorFor(name) {
        const message = fieldErrors[name];

        if (Array.isArray(message)) {
            return message[0];
        }

        return message;
    }

    async function handleSubmit(event) {
        event.preventDefault();

        if (loading) {
            return;
        }

        setError("");
        setFieldErrors({});

        const xp = Number(form.xp_value);

        if (!Number.isInteger(xp) || xp < 0 || xp > MAX_XP_VALUE) {
            setFieldErrors({
                xp_value: [
                    `Enter a whole number between 0 and ${MAX_XP_VALUE}.`,
                ],
            });

            return;
        }

        setLoading(true);

        try {
            let assignee = null;
            let dueDate = null;

            if (form.assignee) {
                assignee = Number(form.assignee);
            }

            if (form.due_at) {
                dueDate = new Date(form.due_at).toISOString();
            }

            const payload = {
                title: form.title.trim(),
                description: form.description.trim(),
                assignee: assignee,
                tag: form.tag.trim(),
                xp_value: xp,
                due_at: dueDate,
            };

            let saved;

            if (editing) {
                saved = await updateMission(mission.id, payload);
            } else {
                saved = await createMission(payload);
            }

            onSaved(saved);
            onClose();
        } catch (err) {
            let data = {};

            if (err.response && err.response.data) {
                data = err.response.data;
            }

            if (data.detail) {
                setError(data.detail);
            } else if (
                typeof data === "object" &&
                Object.keys(data).length > 0
            ) {
                setFieldErrors(data);
            } else {
                setError("Couldn't save this mission.");
            }
        } finally {
            setLoading(false);
        }
    }

    let buttonText = "Create mission";

    if (editing) {
        buttonText = "Save changes";
    }

    if (loading) {
        buttonText = "Saving...";
    }

    return (
        <div
            className="modal-scrim"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mission-form-title"
        >
            <div className="panel modal-panel">
                <header className="section-head">
                    <h2
                        className="section-title"
                        id="mission-form-title"
                    >
                        <ListChecks />{" "}
                        {editing ? "Edit mission" : "New mission"}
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
                        <label
                            className="field-label"
                            htmlFor="mission-title"
                        >
                            Title
                        </label>

                        <input
                            className="input"
                            id="mission-title"
                            name="title"
                            value={form.title}
                            onChange={handleChange}
                            maxLength={200}
                            placeholder="Take out the recycling"
                            aria-invalid={Boolean(errorFor("title"))}
                            required
                        />

                        {errorFor("title") && (
                            <p className="field-error">
                                {errorFor("title")}
                            </p>
                        )}
                    </div>

                    <div className="field">
                        <label
                            className="field-label"
                            htmlFor="mission-description"
                        >
                            Description{" "}
                            <span className="optional">optional</span>
                        </label>

                        <textarea
                            className="input"
                            id="mission-description"
                            name="description"
                            rows={3}
                            value={form.description}
                            onChange={handleChange}
                            placeholder="Blue bin to the curb before 7am."
                        />
                    </div>

                    <div className="field">
                        <label
                            className="field-label"
                            htmlFor="mission-assignee"
                        >
                            Assign to
                        </label>

                        <select
                            className="input"
                            id="mission-assignee"
                            name="assignee"
                            value={form.assignee}
                            onChange={handleChange}
                            aria-describedby="mission-assignee-hint"
                        >
                            <option value="">
                                Nobody yet — anyone can pick it up
                            </option>

                            {members.map((member) => (
                                <option
                                    key={member.id}
                                    value={member.id}
                                >
                                    {displayName(member)}
                                </option>
                            ))}
                        </select>

                        {errorFor("assignee") ? (
                            <p
                                className="field-error"
                                id="mission-assignee-hint"
                            >
                                {errorFor("assignee")}
                            </p>
                        ) : (
                            <p
                                className="field-hint"
                                id="mission-assignee-hint"
                            >
                                An unassigned mission needs someone on it
                                before XP can be awarded.
                            </p>
                        )}
                    </div>

                    <div className="form-row">
                        <div className="field">
                            <label
                                className="field-label"
                                htmlFor="mission-xp"
                            >
                                XP reward
                            </label>

                            <input
                                className="input"
                                id="mission-xp"
                                name="xp_value"
                                type="number"
                                inputMode="numeric"
                                min={0}
                                max={MAX_XP_VALUE}
                                step={1}
                                value={form.xp_value}
                                onChange={handleChange}
                                aria-invalid={Boolean(errorFor("xp_value"))}
                                required
                            />

                            {errorFor("xp_value") && (
                                <p className="field-error">
                                    {errorFor("xp_value")}
                                </p>
                            )}
                        </div>

                        <div className="field">
                            <label
                                className="field-label"
                                htmlFor="mission-tag"
                            >
                                Category{" "}
                                <span className="optional">optional</span>
                            </label>

                            <input
                                className="input"
                                id="mission-tag"
                                name="tag"
                                value={form.tag}
                                onChange={handleChange}
                                maxLength={40}
                                placeholder="Kitchen"
                            />
                        </div>
                    </div>

                    <div className="field">
                        <label
                            className="field-label"
                            htmlFor="mission-due"
                        >
                            Due{" "}
                            <span className="optional">optional</span>
                        </label>

                        <input
                            className="input"
                            id="mission-due"
                            name="due_at"
                            type="datetime-local"
                            value={form.due_at}
                            onChange={handleChange}
                        />
                    </div>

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
                            <ListChecks />
                            {buttonText}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}