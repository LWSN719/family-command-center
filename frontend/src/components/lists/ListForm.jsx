import { useState } from "react";
import { ShoppingCart, X } from "lucide-react";

import { createList, updateList } from "../../services/listService";
import { readError } from "../../utils/collections";

/**
 * Create or rename a shopping list. Parents only.
 *
 * The list itself is parent-managed; its contents are not. Any member may
 * add an item to a list and check it off, which is why the item controls
 * live on the page and not behind this form.
 */
export default function ListForm({ list = null, onClose, onSaved }) {
    const editing = !!list;

    const [form, setForm] = useState({
        name: list?.name ?? "",
        description: list?.description ?? "",
    });

    const [loading, setLoading] = useState(false);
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
            setFieldErrors({ name: "Give this list a name." });
            return;
        }

        setLoading(true);

        try {
            const payload = {
                name: form.name.trim(),
                description: form.description.trim(),
            };

            const saved = editing
                ? await updateList(list.id, payload)
                : await createList(payload);

            onSaved(saved);
            onClose();
        } catch (err) {
            const data = err.response?.data ?? {};

            if (data.detail) {
                setError(data.detail);
            } else if (typeof data === "object" && Object.keys(data).length) {
                setFieldErrors(data);
            } else {
                setError(readError(err, "Couldn't save this list."));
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
            aria-labelledby="list-form-title"
        >
            <div className="panel modal-panel">
                <header className="section-head">
                    <h2 className="section-title" id="list-form-title">
                        <ShoppingCart />{" "}
                        {editing ? "Rename list" : "New list"}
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
                        <label className="field-label" htmlFor="list-name">
                            Name
                        </label>
                        <input
                            className="input"
                            id="list-name"
                            name="name"
                            value={form.name}
                            onChange={handleChange}
                            maxLength={120}
                            placeholder="Groceries"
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
                            htmlFor="list-description"
                        >
                            What it is for{" "}
                            <span className="optional">optional</span>
                        </label>
                        <textarea
                            className="input"
                            id="list-description"
                            name="description"
                            rows={2}
                            value={form.description}
                            onChange={handleChange}
                            placeholder="The weekly grocery run."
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
                            <ShoppingCart />
                            {loading
                                ? "Saving…"
                                : editing
                                  ? "Save changes"
                                  : "Create list"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
