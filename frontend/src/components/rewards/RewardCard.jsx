import { Coins, Gift, Pencil, Trash2 } from "lucide-react";

/**
 * One item on the rewards shelf.
 *
 * Uses the classes rewards.css already defines for this exact card --
 * .reward with data-affordable / data-available, .price-tag, .reward-foot
 * -- so a reward looks the same here as on the dashboard and the wall
 * display.
 *
 * Every rule below is cosmetic. The API decides what is actually allowed:
 * a child POSTing to a parent-only route gets a 403, and redeeming
 * something unaffordable or out of stock is refused server-side in the
 * same transaction that would have debited the XP.
 */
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

    // stock: null means unlimited, 0 means out of stock.
    const inStock = reward.stock === null || reward.stock > 0;
    const available = reward.is_available ?? (reward.is_active && inStock);

    // The serializer computes affordability per caller; fall back to the
    // balance we hold in case the field is missing from an older payload.
    const affordable = reward.affordable_for_me ?? balance >= reward.xp_cost;
    const shortfall = Math.max(0, reward.xp_cost - balance);

    const canRedeem = available && affordable && !busy;

    const redeemLabel = !reward.is_active
        ? "Unavailable"
        : !inStock
          ? "Out of stock"
          : !affordable
            ? "Not enough XP"
            : busy
              ? "Redeeming…"
              : "Redeem";

    return (
        <article
            className="reward"
            data-affordable={affordable ? "true" : "false"}
            data-available={available ? "true" : "false"}
        >
            <div className="reward-top">
                <span className="reward-icon" aria-hidden="true">
                    {reward.icon ? reward.icon : <Gift />}
                </span>

                <span
                    className="reward-stock"
                    data-low={
                        reward.stock !== null && reward.stock <= 2
                            ? "true"
                            : undefined
                    }
                >
                    {reward.stock === null
                        ? "In stock"
                        : reward.stock === 0
                          ? "Sold out"
                          : `${reward.stock} left`}
                </span>
            </div>

            <h3 className="reward-name">{reward.name}</h3>

            {reward.description && (
                <p className="reward-desc">{reward.description}</p>
            )}

            <div className="reward-foot">
                <data className="price-tag" value={reward.xp_cost}>
                    {reward.xp_cost}
                </data>

                {!affordable && available ? (
                    <span className="reward-shortfall">
                        {shortfall} short
                    </span>
                ) : reward.requires_approval ? (
                    <span className="reward-shortfall">Needs approval</span>
                ) : null}
            </div>

            <div className="btn-row">
                {/* Anyone with XP can spend it, parents included -- that is
                    what the API allows, and a parent saving up for
                    something is a normal thing in a family. */}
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
