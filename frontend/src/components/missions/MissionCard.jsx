import { useState } from "react";
import { CheckCircle, XCircle } from "lucide-react";

import {
    completeMission,
    approveMission,
    rejectMission,
} from "../../services/missionService";

export default function MissionCard({ mission, user, onUpdated }) {
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [showRejectForm, setShowRejectForm] = useState(false);
    const [rejectionNote, setRejectionNote] = useState("");

    const isParent = user.role === "parent";
    const isAssignee = mission.assignee === user.id;
    const isPending = mission.status === "pending_approval";

    const canComplete =
        ["assigned", "rejected"].includes(mission.status) &&
        mission.assignee != null &&
        (isAssignee || isParent);

    const canApprove =
        isParent &&
        isPending &&
        mission.assignee != null &&
        (mission.completed_by ?? mission.assignee) !== user.id;

    const canReject = isParent && isPending;

    const handleComplete = async () => {
        setLoading(true);
        setError("");

        try {
            const updatedMission = await completeMission(mission.id);
            onUpdated(updatedMission);
        } catch (err) {
            setError(
                err.response?.data?.detail ||
                "Unable to complete mission."
            );
        } finally {
            setLoading(false);
        }
    };

    const handleApprove = async () => {
        setLoading(true);
        setError("");

        try {
            const result = await approveMission(mission.id);
            onUpdated(result.mission, true);
        } catch (err) {
            setError(
                err.response?.data?.detail ||
                "Unable to approve mission."
            );
        } finally {
            setLoading(false);
        }
    };

    const handleReject = async (event) => {
        event.preventDefault();
        setLoading(true);
        setError("");

        try {
            const updatedMission = await rejectMission(
                mission.id,
                rejectionNote
            );

            onUpdated(updatedMission);
            setShowRejectForm(false);
            setRejectionNote("");
        } catch (err) {
            setError(
                err.response?.data?.detail ||
                "Unable to reject mission."
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <li className="row">
            <div className="row-main">
                <p className="row-title">
                    {mission.title}
                </p>

                {mission.description && (
                    <p className="row-meta">
                        {mission.description}
                    </p>
                )}

                <p className="row-meta">
                    {mission.assignee_name || "Unassigned"}
                </p>

                <p className="row-meta capitalize">
                    {mission.status.replaceAll("_", " ")}
                </p>

                {mission.due_at && (
                    <p className="row-meta">
                        Due: {new Date(mission.due_at).toLocaleString()}
                    </p>
                )}

                {mission.rejection_note && (
                    <p className="text-sm text-red-600">
                        {mission.rejection_note}
                    </p>
                )}

                {isPending && (
                    <p className="text-sm text-amber-600">
                        Waiting for parent approval
                    </p>
                )}

                {mission.status === "approved" && (
                    <p className="text-sm text-green-600">
                        Mission approved!
                    </p>
                )}

                {showRejectForm && canReject && (
                    <form
                        onSubmit={handleReject}
                        className="mt-3 space-y-2"
                    >
                        <textarea
                            value={rejectionNote}
                            onChange={(event) =>
                                setRejectionNote(event.target.value)
                            }
                            placeholder="What needs to be fixed?"
                            className="w-full rounded-lg border p-2"
                            maxLength={500}
                            required
                        />

                        <div className="flex gap-2">
                            <button
                                type="submit"
                                disabled={loading}
                                className="btn btn-primary"
                            >
                                Send Back
                            </button>

                            <button
                                type="button"
                                disabled={loading}
                                onClick={() => setShowRejectForm(false)}
                                className="btn btn-ghost"
                            >
                                Cancel
                            </button>
                        </div>
                    </form>
                )}

                {error && (
                    <p className="text-sm text-red-600">
                        {error}
                    </p>
                )}
            </div>

            <div className="row-end">
                <span className="xp">
                    {mission.xp_value} XP
                </span>

                {canComplete && (
                    <button
                        className="btn btn-primary"
                        onClick={handleComplete}
                        disabled={loading}
                    >
                        <CheckCircle size={16} />
                        Complete
                    </button>
                )}

                {canApprove && (
                    <button
                        className="btn btn-primary"
                        onClick={handleApprove}
                        disabled={loading}
                    >
                        <CheckCircle size={16} />
                        Approve
                    </button>
                )}

                {canReject && !showRejectForm && (
                    <button
                        className="btn btn-ghost text-red-600"
                        onClick={() => setShowRejectForm(true)}
                        disabled={loading}
                    >
                        <XCircle size={16} />
                        Reject
                    </button>
                )}
            </div>
        </li>
    );
}