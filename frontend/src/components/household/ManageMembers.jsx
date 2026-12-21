import { useState } from "react";
import { ShieldCheck, Users, X } from "lucide-react";

import { updateMemberRole } from "../../services/householdService";
import { ROLE_LABEL, displayName, initialsFor } from "../../utils/profile";

/**
 * Who is in the household, and what each of them may do.
 *
 * This exists because of a real gap: a partner who registers their own
 * account and joins with the invite code arrives as a child, which is the
 * right default -- an invite code gets passed around, and it must not
 * carry parenthood with it -- but until now there was no way to raise
 * them afterwards. The endpoint always allowed it. Nothing in the app did.
 *
 * Every rule shown here is the server's, and the server is what applies
 * them. A hidden button is a courtesy:
 *
 *   only a parent may change a role      403 parent_role_required
 *   nobody may change their own          403 self_role_change_forbidden
 *   another household's member           404, never 403
 *   the last parent cannot be demoted    409 last_parent_required
 *
 * The confirmation step is not security. It is there because promoting
 * somebody hands them approval over missions, XP and everyone's PINs, and
 * that should take two taps rather than one stray thumb.
 */
export default function ManageMembers({ members, currentUser, onClose, onRoleChanged }) {
    const [confirming, setConfirming] = useState(null);
    const [busyId, setBusyId] = useState(null);
    const [error, setError] = useState("");
    const [done, setDone] = useState("");

    const parents = members.filter((member) => member.role === "parent");

    const handleChange = async (member, role) => {
        setBusyId(member.id);
        setError("");
        setDone("");

        try {
            const updated = await updateMemberRole(member.id, role);
            onRoleChanged(updated);
            setConfirming(null);
            setDone(
                role === "parent"
                    ? `${displayName(updated)} is now a parent.`
                    : `${displayName(updated)} is now a child.`
            );
        } catch (err) {
            const data = err.response?.data ?? {};
            setError(
                data.detail ||
                    "That change was refused. Nothing has changed."
            );
        } finally {
            setBusyId(null);
        }
    };

    return (
        <div
            className="modal-scrim"
            role="dialog"
            aria-modal="true"
            aria-labelledby="manage-members-title"
        >
            <div className="panel modal-panel">
                <header className="section-head">
                    <h2 className="section-title" id="manage-members-title">
                        <Users /> Manage members
                    </h2>

                    <button
                        className="btn btn-ghost btn-icon"
                        type="button"
                        onClick={onClose}
                        aria-label="Close"
                        disabled={busyId != null}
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
                        const isLastParent = isParent && parents.length < 2;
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
                                                {" "}
                                                You
                                            </span>
                                        )}
                                    </p>

                                    <p className="row-meta">
                                        <span
                                            className="role-chip"
                                            data-role={member.role}
                                        >
                                            {isParent && (
                                                <ShieldCheck
                                                    aria-hidden="true"
                                                />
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
                                        disabled={busyId != null}
                                        onClick={() => {
                                            setError("");
                                            setDone("");
                                            setConfirming(member.id);
                                        }}
                                    />
                                </div>

                                {confirming === member.id && (
                                    <ConfirmRoleChange
                                        member={member}
                                        nextRole={nextRole}
                                        busy={busyId === member.id}
                                        onCancel={() => setConfirming(null)}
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
                        disabled={busyId != null}
                    >
                        Done
                    </button>
                </div>
            </div>
        </div>
    );
}

/**
 * The one control on a member's row, or the reason there isn't one.
 *
 * Saying why a button is missing is worth the few words: "you cannot
 * change your own role" is a rule someone can work with, where a row that
 * is simply inert looks broken.
 */
function RoleButton({
    member,
    isSelf,
    isParent,
    isLastParent,
    disabled,
    onClick,
}) {
    if (isSelf) {
        return <span className="row-meta">Your own role</span>;
    }

    if (isLastParent) {
        return <span className="row-meta">The only parent</span>;
    }

    return (
        <button
            className="btn btn-secondary btn-sm"
            type="button"
            onClick={onClick}
            disabled={disabled}
        >
            {isParent ? "Make a child" : "Make a parent"}
            <span className="sr-only"> — {displayName(member)}</span>
        </button>
    );
}

function ConfirmRoleChange({ member, nextRole, busy, onCancel, onConfirm }) {
    const name = displayName(member);

    return (
        <span className="confirm-inline">
            <span className="confirm-text">
                {nextRole === "parent"
                    ? `Give ${name} parent access?`
                    : `Make ${name} a child again?`}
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
                {busy
                    ? "Saving…"
                    : nextRole === "parent"
                      ? "Yes, promote"
                      : "Yes, change"}
            </button>
        </span>
    );
}
