import { Check, Gift, PackageCheck, X } from "lucide-react";

const STATUS_LABELS = {
    pending: "Pending approval",
    approved: "Approved",
    denied: "Denied",
    fulfilled: "Fulfilled",
};

/**
 * One redemption in the queue.
 *
 * Renders as a row in the .ledger -- a statement of account. Cards
 * would be identical boxes repeating the same four fields; a ledger
 * aligns the amounts so a column of them can actually be read.
 *
 * Status colour comes from .status[data-status], which already covers all
 * four of this model's values, so the label is never colour alone.
 *
 * Parent-only actions mirror reward_app/views.py:
 *   approve   pending only
 *   deny      pending or approved (Redemption.is_refundable) -- refunds XP
 *   fulfill   approved only
 */
export default function RedemptionCard({
    redemption,
    user,
    onApprove,
    onDeny,
    onFulfill,
    busy = false,
}) {
    const isParent = user.role === "parent";
    const isPending = redemption.status === "pending";
    const isApproved = redemption.status === "approved";

    const requestedAt = redemption.requested_at
        ? new Date(redemption.requested_at).toLocaleString(undefined, {
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
          })
        : "";

    const who =
        redemption.member === user.id
            ? "You"
            : (redemption.member_name ?? `Member #${redemption.member}`);

    return (
        <li>
            <div className="ledger-row">
                <span className="reward-icon" aria-hidden="true">
                    <Gift />
                </span>

                <div className="ledger-main">
                    <p className="ledger-title">{redemption.reward_name}</p>

                    <p className="ledger-meta">
                        {who}
                        {requestedAt ? ` · ${requestedAt}` : ""}
                        {redemption.note ? ` · “${redemption.note}”` : ""}
                    </p>
                </div>

                <div className="ledger-end">
                    <data
                        className="ledger-amount"
                        value={redemption.xp_spent}
                    >
                        −{redemption.xp_spent}
                    </data>

                    <span className="status" data-status={redemption.status}>
                        {STATUS_LABELS[redemption.status] ?? redemption.status}
                    </span>
                </div>
            </div>

            {isParent && (isPending || isApproved) && (
                <div className="ledger-actions">
                    {isPending && (
                        <button
                            className="btn btn-primary btn-sm"
                            type="button"
                            onClick={() => onApprove(redemption)}
                            disabled={busy}
                        >
                            <Check size={16} />
                            Approve
                        </button>
                    )}

                    {isApproved && (
                        <button
                            className="btn btn-primary btn-sm"
                            type="button"
                            onClick={() => onFulfill(redemption)}
                            disabled={busy}
                        >
                            <PackageCheck size={16} />
                            Given
                        </button>
                    )}

                    <button
                        className="btn btn-ghost btn-sm"
                        type="button"
                        onClick={() => onDeny(redemption)}
                        disabled={busy}
                    >
                        <X size={16} />
                        Deny &amp; refund
                    </button>
                </div>
            )}
        </li>
    );
}
