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

    const isOpen =
        mission.status === "assigned" ||
        mission.status === "rejected";

    const canComplete =
        isOpen &&
        mission.assignee != null &&
        (isAssignee || isParent);

    const completer =
        mission.completed_by ?? mission.assignee;

    const canApprove =
        isParent &&
        isPending &&
        mission.assignee != null &&
        completer !== user.id;

    const canReject = isParent && isPending;

    let overdue = false;

    if (mission.due_at && !isApproved) {
        overdue = new Date(mission.due_at) < new Date();
    }

    const assignedMember = members.find(
        (member) => member.id === mission.assignee
    );

    async function run(work, fallback) {
        if (loading) {
            return;
        }

        setLoading(true);
        setError("");

        try {
            await work();
        } catch (err) {
            let message = fallback;

            if (
                err.response &&
                err.response.data &&
                err.response.data.detail
            ) {
                message = err.response.data.detail;
            }

            setError(message);
        } finally {
            setLoading(false);
        }
    }

    async function handleComplete() {
        await run(
            async () => {
                const updated = await completeMission(mission.id);

                onUpdated(updated);
            },
            "Couldn't mark this done."
        );
    }

    async function handleApprove() {
        await run(
            async () => {
                const result = await approveMission(mission.id);

                onUpdated(result.mission);

                if (onXpAwarded) {
                    onXpAwarded(result);
                }
            },
            "Couldn't approve this mission."
        );
    }

    async function handleReject(event) {
        event.preventDefault();

        await run(
            async () => {
                const updated = await rejectMission(
                    mission.id,
                    rejectionNote
                );

                onUpdated(updated);
                setShowRejectForm(false);
                setRejectionNote("");
            },
            "Couldn't send this back."
        );
    }

    let dueLabel = "";

    if (mission.due_at) {
        dueLabel = new Date(mission.due_at).toLocaleString(
            undefined,
            {
                weekday: "short",
                hour: "numeric",
                minute: "2-digit",
            }
        );
    }

    let memberInitials = "";

    if (assignedMember) {
        memberInitials = initialsFor(assignedMember);
    } else if (mission.assignee_name) {
        memberInitials = initialsFor({
            first_name: mission.assignee_name,
        });
    }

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
                <p className="mission-title">
                    {mission.title}
                </p>

                {mission.description && (
                    <p className="mission-desc">
                        {mission.description}
                    </p>
                )}

                <div className="mission-meta">
                    {mission.assignee_name ? (
                        <span className="member">
                            <span
                                className="avatar avatar-xs"
                                data-color={assignedMember?.avatar_color}
                                aria-hidden="true"
                            >
                                {memberInitials}
                            </span>

                            {mission.assignee_name}
                        </span>
                    ) : (
                        <span className="chip">
                            Unassigned
                        </span>
                    )}

                    {mission.status !== "assigned" && (
                        <span
                            className="status"
                            data-status={mission.status}
                        >
                            {STATUS_LABELS[mission.status] ?? mission.status}
                        </span>
                    )}

                    {mission.tag && (
                        <span className="chip">
                            {mission.tag}
                        </span>
                    )}

                    {dueLabel && (
                        <span className="mission-due">
                            <Clock aria-hidden="true" />

                            {overdue
                                ? `Overdue — ${dueLabel}`
                                : dueLabel}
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
                                What needs another try?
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

                {isParent && (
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

                        {onEdit && (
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

                        {onDeleted && (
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