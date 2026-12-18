import { useState } from "react";
import {
    AlertTriangle,
    Check,
    Clock,
    Pencil,
    Trash2,
    Undo2,
} from "lucide-react";

import {
    approveMission,
    completeMission,
    rejectMission,
} from "../../services/missionService";
import { initialsFor } from "../../utils/profile";

const STATUS_LABELS = {
    assigned: "To do",
    pending_approval: "Waiting for approval",
    approved: "Approved",
    rejected: "Sent back",
    expired: "Expired",
};

/**
 * One mission in the list.
 *
 * Uses the .mission classes from styles/features/missions.css, which take
 * the API's status value straight through as data-status and colour the
 * rail from it. That is the same treatment the dashboard and wall display
 * use, so a mission looks the same everywhere.
 *
 * The button rules below mirror mission_app/views.py exactly:
 *   complete  the assignee, or any parent; not once it is pending or done
 *   approve   a parent, on a pending mission, who did NOT complete it
 *   reject    a parent, on a pending mission
 *   edit/del  a parent, any time
 *
 * The approve rule is the subtle one. The API refuses self-approval on
 * (completed_by or assignee), so this reads completed_by -- a parent who
 * ticked off a child's mission may not then approve their own tick.
 */
export default function MissionCard({
    mission,
    user,
    members = [],
    onUpdated,
    onDeleted,
    onEdit,
    onXpAwarded,
}) {
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [showRejectForm, setShowRejectForm] = useState(false);
    const [rejectionNote, setRejectionNote] = useState("");

    const isParent = user.role === "parent";
    const isAssignee = mission.assignee === user.id;
    const isPending = mission.status === "pending_approval";
    const isApproved = mission.status === "approved";

    const canComplete =
        ["assigned", "rejected"].includes(mission.status) &&
        mission.assignee != null &&
        (isAssignee || isParent);

    // Whoever pressed "done" is the one who may not approve it.
    const completer = mission.completed_by ?? mission.assignee;
    const canApprove =
        isParent && isPending && mission.assignee != null && completer !== user.id;

    const canReject = isParent && isPending;

    const overdue =
        mission.due_at &&
        !isApproved &&
        new Date(mission.due_at) < new Date();

    const assignedMember = members.find(
        (member) => member.id === mission.assignee
    );

    const run = async (work, fallback) => {
        setLoading(true);
        setError("");

        try {
            await work();
        } catch (err) {
            setError(err.response?.data?.detail || fallback);
        } finally {
            setLoading(false);
        }
    };

    const handleComplete = () =>
        run(
            async () => onUpdated(await completeMission(mission.id)),
            "Unable to mark this done."
        );

    const handleApprove = () =>
        run(async () => {
            // Approving is what awards the XP; the response carries the
            // assignee's new totals and any badge it unlocked.
            const result = await approveMission(mission.id);
            onUpdated(result.mission);
            onXpAwarded?.(result);
        }, "Unable to approve this mission.");

    const handleReject = (event) => {
        event.preventDefault();

        return run(async () => {
            onUpdated(await rejectMission(mission.id, rejectionNote));
            setShowRejectForm(false);
            setRejectionNote("");
        }, "Unable to send this back.");
    };

    const dueLabel = mission.due_at
        ? new Date(mission.due_at).toLocaleString(undefined, {
              weekday: "short",
              hour: "numeric",
              minute: "2-digit",
          })
        : "";

    return (
        <li
            className="mission"
            data-status={mission.status}
            data-overdue={overdue ? "true" : undefined}
        >
            {canComplete ? (
                <button
                    className="mission-check"
                    type="button"
                    onClick={handleComplete}
                    disabled={loading}
                    aria-label={`Mark "${mission.title}" done`}
                    title="Mark done"
                >
                    <Check aria-hidden="true" />
                </button>
            ) : (
                <span className="mission-check" aria-hidden="true">
                    <Check />
                </span>
            )}

            <div className="mission-main">
                <p className="mission-title">{mission.title}</p>

                {mission.description && (
                    <p className="mission-desc">{mission.description}</p>
                )}

                <div className="mission-meta">
                    {mission.assignee_name ? (
                        <span className="member">
                            <span
                                className="avatar avatar-xs"
                                data-color={assignedMember?.avatar_color}
                                aria-hidden="true"
                            >
                                {initialsFor(
                                    assignedMember ?? {
                                        first_name: mission.assignee_name,
                                    }
                                )}
                            </span>
                            {mission.assignee_name}
                        </span>
                    ) : (
                        <span className="chip">Unassigned</span>
                    )}

                    {mission.status !== "assigned" && (
                        <span className="status" data-status={mission.status}>
                            {STATUS_LABELS[mission.status] ?? mission.status}
                        </span>
                    )}

                    {mission.tag && (
                        <span className="chip">{mission.tag}</span>
                    )}

                    {dueLabel && (
                        <span className="mission-due">
                            <Clock aria-hidden="true" />
                            {overdue ? `Overdue — ${dueLabel}` : dueLabel}
                        </span>
                    )}
                </div>

                {mission.rejection_note && (
                    <p className="mission-note">
                        <AlertTriangle aria-hidden="true" />
                        {mission.rejection_note}
                    </p>
                )}

                {error && (
                    <p className="mission-note" role="alert">
                        <AlertTriangle aria-hidden="true" />
                        {error}
                    </p>
                )}

                {showRejectForm && canReject && (
                    <form className="form" onSubmit={handleReject}>
                        <div className="field">
                            <label
                                className="field-label"
                                htmlFor={`reject-${mission.id}`}
                            >
                                What needs another go?
                            </label>
                            <textarea
                                className="input"
                                id={`reject-${mission.id}`}
                                rows={2}
                                value={rejectionNote}
                                onChange={(event) =>
                                    setRejectionNote(event.target.value)
                                }
                                maxLength={500}
                                required
                            />
                        </div>

                        <div className="btn-row">
                            <button
                                className="btn btn-ghost"
                                type="button"
                                onClick={() => setShowRejectForm(false)}
                                disabled={loading}
                            >
                                Cancel
                            </button>

                            <button
                                className="btn btn-primary"
                                type="submit"
                                disabled={loading}
                            >
                                <Undo2 size={16} />
                                Send back
                            </button>
                        </div>
                    </form>
                )}

                {(canApprove || (canReject && !showRejectForm) || isParent) && (
                    <div className="mission-actions">
                        {canApprove && (
                            <button
                                className="btn btn-primary btn-sm"
                                type="button"
                                onClick={handleApprove}
                                disabled={loading}
                            >
                                <Check size={16} />
                                Approve
                            </button>
                        )}

                        {canReject && !showRejectForm && (
                            <button
                                className="btn btn-danger btn-sm"
                                type="button"
                                onClick={() => setShowRejectForm(true)}
                                disabled={loading}
                            >
                                <Undo2 size={16} />
                                Send back
                            </button>
                        )}

                        {isParent && onEdit && (
                            <button
                                className="btn btn-ghost btn-sm"
                                type="button"
                                onClick={() => onEdit(mission)}
                                disabled={loading}
                            >
                                <Pencil size={16} />
                                Edit
                            </button>
                        )}

                        {isParent && onDeleted && (
                            <button
                                className="btn btn-danger btn-sm"
                                type="button"
                                onClick={() => onDeleted(mission)}
                                disabled={loading}
                            >
                                <Trash2 size={16} />
                                Delete
                            </button>
                        )}
                    </div>
                )}

            </div>

            <div className="mission-end">
                <data
                    className="xp-coin"
                    value={mission.xp_value}
                    title={`${mission.xp_value} XP`}
                >
                    {mission.xp_value}
                </data>
            </div>
        </li>
    );
}
