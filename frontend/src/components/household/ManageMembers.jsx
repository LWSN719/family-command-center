import { useState } from "react";
import { ShieldCheck, Users, X } from "lucide-react";

import { updateMemberRole } from "../../services/householdService";

import {
    ROLE_LABEL,
    displayName,
    initialsFor,
} from "../../utils/profile";

export default function ManageMembers({
    members,
    currentUser,
    onClose,
    onRoleChanged,
}) {
    const [confirming, setConfirming] = useState(null);
    const [busyId, setBusyId] = useState(null);
    const [error, setError] = useState("");
    const [done, setDone] = useState("");

    const parents = members.filter(
        (member) => member.role === "parent"
    );

    function openConfirmation(member) {
        setError("");
        setDone("");
        setConfirming(member.id);
    }

    function closeConfirmation() {
        setConfirming(null);
    }

    async function handleChange(member, role) {
        if (busyId !== null) {
            return;
        }

        setBusyId(member.id);
        setError("");
        setDone("");

        try {
            const updated = await updateMemberRole(
                member.id,
                role
            );

            onRoleChanged(updated);
            setConfirming(null);

            if (role === "parent") {
                setDone(
                    `${displayName(updated)} is now a parent.`
                );
            } else {
                setDone(
                    `${displayName(updated)} is now a child.`
                );
            }
        } catch (err) {
            let message =
                "That change was refused. Nothing has changed.";

            if (
                err.response &&
                err.response.data &&
                err.response.data.detail
            ) {
                message = err.response.data.detail;
            }

            setError(message);
        } finally {
            setBusyId(null);
        }
    }

    return (
        <div
            className="modal-scrim"
            role="dialog"
            aria-modal="true"
            aria-labelledby="manage-members-title"
        >
            <div className="panel modal-panel">
                <header className="section-head">
                    <h2
                        className="section-title"
                        id="manage-members-title"
                    >
                        <Users /> Manage members
                    </h2>

                    <button
                        className="btn btn-ghost btn-icon"
                        type="button"
                        onClick={onClose}
                        aria-label="Close"
                        disabled={busyId !== null}
                    >
                        <X />
                    </button>
                </header>

                <p className="quiet">
                    Parents approve missions, manage lists and the calendar,
                    and can set a child&rsquo;s PIN. A household can have as
                    many parents as it needs.
                </p>

                {error && (
                    <div className="notice tone-danger" role="alert">
                        <p>{error}</p>
                    </div>
                )}

                {done && (
                    <div className="notice tone-success" role="status">
                        <p>{done}</p>
                    </div>
                )}

                <div className="row-list">
                    {members.map((member) => {
                        const isSelf = member.id === currentUser.id;
                        const isParent = member.role === "parent";

                        const isLastParent =
                            isParent && parents.length < 2;

                        const nextRole = isParent ? "child" : "parent";

                        return (
                            <div className="row" key={member.id}>
                                <span
                                    className="avatar"
                                    data-color={member.avatar_color}
                                    aria-hidden="true"
                                >
                                    {initialsFor(member)}
                                </span>

                                <div className="row-main">
                                    <p className="row-title">
                                        {displayName(member)}

                                        {isSelf && (
                                            <span className="row-meta">
                                                {" "}You
                                            </span>
                                        )}
                                    </p>

                                    <p className="row-meta">
                                        <span
                                            className="role-chip"
                                            data-role={member.role}
                                        >
                                            {isParent && (
                                                <ShieldCheck aria-hidden="true" />
                                            )}

                                            {ROLE_LABEL[member.role] ??
                                                member.role}
                                        </span>
                                    </p>
                                </div>

                                <div className="row-end">
                                    <RoleButton
                                        member={member}
                                        isSelf={isSelf}
                                        isParent={isParent}
                                        isLastParent={isLastParent}
                                        disabled={busyId !== null}
                                        onClick={() =>
                                            openConfirmation(member)
                                        }
                                    />
                                </div>

                                {confirming === member.id && (
                                    <ConfirmRoleChange
                                        member={member}
                                        nextRole={nextRole}
                                        busy={busyId === member.id}
                                        onCancel={closeConfirmation}
                                        onConfirm={() =>
                                            handleChange(member, nextRole)
                                        }
                                    />
                                )}
                            </div>
                        );
                    })}
                </div>

                <div className="btn-row">
                    <button
                        className="btn btn-secondary"
                        type="button"
                        onClick={onClose}
                        disabled={busyId !== null}
                    >
                        Done
                    </button>
                </div>
            </div>
        </div>
    );
}

function RoleButton({
    member,
    isSelf,
    isParent,
    isLastParent,
    disabled,
    onClick,
}) {
    if (isSelf) {
        return (
            <span className="row-meta">
                Your own role
            </span>
        );
    }

    if (isLastParent) {
        return (
            <span className="row-meta">
                The only parent
            </span>
        );
    }

    return (
        <button
            className="btn btn-secondary btn-sm"
            type="button"
            onClick={onClick}
            disabled={disabled}
        >
            {isParent ? "Make a child" : "Make a parent"}

            <span className="sr-only">
                {" "}— {displayName(member)}
            </span>
        </button>
    );
}

function ConfirmRoleChange({
    member,
    nextRole,
    busy,
    onCancel,
    onConfirm,
}) {
    const name = displayName(member);

    let message = `Make ${name} a child again?`;
    let buttonText = "Yes, change";

    if (nextRole === "parent") {
        message = `Give ${name} parent access?`;
        buttonText = "Yes, promote";
    }

    if (busy) {
        buttonText = "Saving...";
    }

    return (
        <span className="confirm-inline">
            <span className="confirm-text">
                {message}
            </span>

            <button
                className="btn btn-ghost btn-sm"
                type="button"
                onClick={onCancel}
                disabled={busy}
            >
                Cancel
            </button>

            <button
                className="btn btn-primary btn-sm"
                type="button"
                onClick={onConfirm}
                disabled={busy}
            >
                {buttonText}
            </button>
        </span>
    );
}