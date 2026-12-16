import { useState } from 'react';
import { X } from "lucide-react";
import { createMission } from "../../services/missionService";

export default function CreateMissionForm({ members, onClose, onCreated }) {
    const [formData, setFormData] = useState({
        title: "",
        description: "",
        assignee: "",
        tag: "",
        xp_value: "",
        due_at: "",
    });

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("")

    const handleChange = (event) => {
        const { name, value } = event.target;

        setFormData((prev) => ({
            ...prev, 
            [name]: value,
        }));
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        setLoading(true);
        setError("");

        try {
            const mission = await createMission({
                ...formData,
                asignee: formData.asignee
                ? Number(formData.asignee)
                : null,
                xp_value: Number(formData.xp_value),
                due_at: formData.due_at
                ? new Date(formData.due_at).toISOString()
                : null,

            });

            onCreated(mission);
            onClose();
        } catch (err) {
            setError(
                err.response?.data?.detail ||
                "Unable to create mission."
            );
        } finally {
            setLoading(false);
        }
    };

    const inputStyle =
    "w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-blue-500";

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
                <div className="mb-6 flex items-center justify-between">
                    <h2 className="text-xl font-bold">
                        Create Mission
                    </h2>

                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close"
                        disabled={loading}
                    >
                        <X size={22} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label className="mb-1 block font-medium">
                            Mission Title
                        </label>
                        <input
                            name="title"
                            value={formData.title}
                            onChange={handleChange}
                            className={inputStyle}
                            maxLength={200}
                            placeholder="Take out the trash"
                            required
                        />
                    </div>

                    <div>
                        <label className="mb-1 block font-medium">
                            Description
                        </label>
                        <textarea
                            name="description"
                            value={formData.description}
                            onChange={handleChange}
                            className={inputStyle}
                            placeholder="Describe what needs to be done."
                            rows={3}
                        />
                    </div>

                    <div>
                        <label className="mb-1 block font-medium">
                            Assign To
                        </label>
                        <select
                            name="assignee"
                            value={formData.assignee}
                            onChange={handleChange}
                            className={inputStyle}
                        >
                            <option value="">Unassigned</option>

                            {members.map((member) => (
                                <option
                                    key={member.id}
                                    value={member.id}
                                >
                                    {`${member.first_name || ""} ${member.last_name || ""}`.trim() ||
                                        member.username}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="mb-1 block font-medium">
                            Category
                        </label>
                        <input
                            name="tag"
                            value={formData.tag}
                            onChange={handleChange}
                            className={inputStyle}
                            maxLength={40}
                            placeholder="Kitchen, Laundry, Yard..."
                        />
                    </div>

                    <div>
                        <label className="mb-1 block font-medium">
                            XP Reward
                        </label>
                        <input
                            type="number"
                            name="xp_value"
                            value={formData.xp_value}
                            onChange={handleChange}
                            className={inputStyle}
                            min={0}
                            max={500}
                            required
                        />
                    </div>

                    <div>
                        <label className="mb-1 block font-medium">
                            Due Date
                        </label>
                        <input
                            type="datetime-local"
                            name="due_at"
                            value={formData.due_at}
                            onChange={handleChange}
                            className={inputStyle}
                        />
                    </div>

                    {error && (
                        <p className="text-sm text-red-600">
                            {error}
                        </p>
                    )}

                    <div className="flex justify-end gap-3 pt-4">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={loading}
                            className="rounded-lg border px-4 py-2"
                        >
                            Cancel
                        </button>

                        <button
                            type="submit"
                            disabled={loading}
                            className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                        >
                            {loading ? "Creating..." : "Create Mission"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}