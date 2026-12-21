import { useState } from "react";
import { Megaphone, X } from "lucide-react";

import { createNote, updateNote } from "../../services/noteService";
import { NOTE_COLORS } from "../../utils/eventColors";
import { readError } from "../../utils/collections";
import { fromLocalInputValue, toLocalInputValue } from "../../utils/dates";

/**
 * Write or edit a notice. Parents only; the API refuses a child's write
 * with `parent_role_required` whatever this form renders.
 *
 * `expires_at` is what makes a notice an announcement rather than a
 * permanent note: past it, the board drops the slip unless the reader asks
 * for expired ones. Left blank it stays up until somebody takes it down.
 */
export default function NoteForm({ note = null, onClose, onSaved }) {
    const editing = !!note;

    const [form, setForm] = useState({
        title: note?.title ?? "",
        body: note?.body ?? "",
        color: note?.color ?? "",
        is_pinned: note?.is_pinned ?? false,
        expires_at: toLocalInputValue(note?.expires_at),
    });

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [fieldErrors, setFieldErrors] = useState({});

    const handleChange = (event) => {
        const { name, value, type, checked } = event.target;
        setForm((previous) => ({
            ...previous,
            [name]: type === "checkbox" ? checked : value,
        }));
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        setError("");
        setFieldErrors({});

        if (!form.title.trim()) {
            setFieldErrors({ title: "Give this notice a title." });
            return;
        }

        setLoading(true);

        try {
            const payload = {
                title: form.title.trim(),
                body: form.body.trim(),
                color: form.color,
                is_pinned: form.is_pinned,
                expires_at: fromLocalInputValue(form.expires_at),
            };

            const saved = editing
                ? await updateNote(note.id, payload)
                : await createNote(payload);

            onSaved(saved);
            onClose();
        } catch (err) {
            const data = err.response?.data ?? {};

            if (data.detail) {
                setError(data.detail);
            } else if (typeof data === "object" && Object.keys(data).length) {
                setFieldErrors(data);
            } else {
                setError(readError(err, "Couldn't save this notice."));
            }
        } finally {
            setLoading(false);
        }
    };

    const errorFor = (name) => {
        const value = fieldErrors[name];
        return Array.isArray(value) ? value[0] : value;
    };

    return (
        <div
            className="modal-scrim"
            role="dialog"
            aria-modal="true"
            aria-labelledby="note-form-title"
        >
            <div className="panel modal-panel">
                <header className="section-head">
                    <h2 className="section-title" id="note-form-title">
                        <Megaphone />{" "}
                        {editing ? "Edit notice" : "New notice"}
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
                        <label className="field-label" htmlFor="note-title">
                            Title
                        </label>
                        <input
                            className="input"
                            id="note-title"
                            name="title"
                            value={form.title}
                            onChange={handleChange}
                            maxLength={200}
                            placeholder="Grandma visits Saturday"
                            aria-invalid={errorFor("title") ? "true" : undefined}
                            required
                        />
                        {errorFor("title") && (
                            <p className="field-error">{errorFor("title")}</p>
                        )}
                    </div>

                    <div className="field">
                        <label className="field-label" htmlFor="note-body">
                            Message{" "}
                            <span className="optional">optional</span>
                        </label>
                        <textarea
                            className="input"
                            id="note-body"
                            name="body"
                            rows={4}
                            value={form.body}
                            onChange={handleChange}
                            placeholder="She lands at 11. Please tidy the guest room by Friday night."
                        />
                        <p className="field-hint">
                            Line breaks are kept exactly as you type them.
                        </p>
                    </div>

                    <div className="form-row">
                        <div className="field">
                            <label
                                className="field-label"
                                htmlFor="note-color"
                            >
                                Paper
                            </label>
                            <select
                                className="input"
                                id="note-color"
                                name="color"
                                value={form.color}
                                onChange={handleChange}
                            >
                                {NOTE_COLORS.map((option) => (
                                    <option
                                        key={option.value || "plain"}
                                        value={option.value}
                                    >
                                        {option.label}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="field">
                            <label
                                className="field-label"
                                htmlFor="note-expires"
                            >
                                Take down after{" "}
                                <span className="optional">optional</span>
                            </label>
                            <input
                                className="input"
                                id="note-expires"
                                name="expires_at"
                                type="datetime-local"
                                value={form.expires_at}
                                onChange={handleChange}
                                aria-invalid={
                                    errorFor("expires_at") ? "true" : undefined
                                }
                            />
                            {errorFor("expires_at") && (
                                <p className="field-error">
                                    {errorFor("expires_at")}
                                </p>
                            )}
                        </div>
                    </div>

                    <label className="check">
                        <input
                            type="checkbox"
                            name="is_pinned"
                            checked={form.is_pinned}
                            onChange={handleChange}
                        />
                        Pin to the top of the board
                    </label>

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
                            <Megaphone />
                            {loading
                                ? "Saving…"
                                : editing
                                  ? "Save changes"
                                  : "Post notice"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
