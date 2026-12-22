import { Check, Gift, PackageCheck, X } from "lucide-react";

const STATUS_LABELS = {
    pending: "Pending approval",
    approved: "Approved",
    denied: "Denied",
    fulfilled: "Fulfilled",
};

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

    let requestedAt = "";

    if (redemption.requested_at) {
        requestedAt = new Date(
            redemption.requested_at
        ).toLocaleString(undefined, {
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
        });
    }

    let who = redemption.member_name ?? `Member #${redemption.member}`;

    if (redemption.member === user.id) {
        who = "You";
    }

    return (
        <li>
            <div className="ledger-row">
                <span className="reward-icon" aria-hidden="true">
                    <Gift />
                </span>

                <div className="ledger-main">
                    <p className="ledger-title">
                        {redemption.reward_name}
                    </p>

                    <p className="ledger-meta">
                        {who}

                        {requestedAt && ` · ${requestedAt}`}

                        {redemption.note && ` · “${redemption.note}”`}
                    </p>
                </div>

                <div className="ledger-end">
                    <data
                        className="ledger-amount"
                        value={redemption.xp_spent}
                    >
                        −{redemption.xp_spent}
                    </data>

                    <span
                        className="status"
                        data-status={redemption.status}
                    >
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