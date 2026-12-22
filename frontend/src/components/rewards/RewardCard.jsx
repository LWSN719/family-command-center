import { Coins, Gift, Pencil, Trash2 } from "lucide-react";

export default function RewardCard({
    reward,
    user,
    balance = 0,
    onEdit,
    onDelete,
    onRedeem,
    busy = false,
}) {
    const isParent = user.role === "parent";

    const inStock = reward.stock === null || reward.stock > 0;

    const available =
        reward.is_available ?? (reward.is_active && inStock);

    const affordable =
        reward.affordable_for_me ?? (balance >= reward.xp_cost);

    const shortfall = Math.max(
        0,
        reward.xp_cost - balance
    );

    const canRedeem = available && affordable && !busy;

    let redeemLabel = "Redeem";

    if (!reward.is_active) {
        redeemLabel = "Unavailable";
    } else if (!inStock) {
        redeemLabel = "Out of stock";
    } else if (!affordable) {
        redeemLabel = "Not enough XP";
    } else if (busy) {
        redeemLabel = "Redeeming...";
    }

    let stockLabel = "In stock";

    if (reward.stock === 0) {
        stockLabel = "Sold out";
    } else if (reward.stock !== null) {
        stockLabel = `${reward.stock} left`;
    }

    const lowStock =
        reward.stock !== null && reward.stock <= 2;

    let rewardMessage = "";

    if (!affordable && available) {
        rewardMessage = `${shortfall} short`;
    } else if (reward.requires_approval) {
        rewardMessage = "Needs approval";
    }

    return (
        <article
            className="reward"
            data-affordable={affordable ? "true" : "false"}
            data-available={available ? "true" : "false"}
        >
            <div className="reward-top">
                <span
                    className="reward-icon"
                    aria-hidden="true"
                >
                    {reward.icon ? reward.icon : <Gift />}
                </span>

                <span
                    className="reward-stock"
                    data-low={lowStock ? "true" : undefined}
                >
                    {stockLabel}
                </span>
            </div>

            <h3 className="reward-name">
                {reward.name}
            </h3>

            {reward.description && (
                <p className="reward-desc">
                    {reward.description}
                </p>
            )}

            <div className="reward-foot">
                <data
                    className="price-tag"
                    value={reward.xp_cost}
                >
                    {reward.xp_cost}
                </data>

                {rewardMessage && (
                    <span className="reward-shortfall">
                        {rewardMessage}
                    </span>
                )}
            </div>

            <div className="btn-row">
                <button
                    className="btn btn-primary btn-block"
                    type="button"
                    onClick={() => onRedeem(reward)}
                    disabled={!canRedeem}
                >
                    <Coins size={16} />
                    {redeemLabel}
                </button>

                {isParent && (
                    <>
                        <button
                            className="btn btn-ghost btn-sm btn-icon"
                            type="button"
                            onClick={() => onEdit(reward)}
                            disabled={busy}
                            aria-label={`Edit ${reward.name}`}
                            title="Edit"
                        >
                            <Pencil size={16} />
                        </button>

                        <button
                            className="btn btn-ghost btn-sm btn-icon"
                            type="button"
                            onClick={() => onDelete(reward)}
                            disabled={busy}
                            aria-label={`Delete ${reward.name}`}
                            title="Delete"
                        >
                            <Trash2 size={16} />
                        </button>
                    </>
                )}
            </div>
        </article>
    );
}