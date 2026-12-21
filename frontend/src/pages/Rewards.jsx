import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Gift, History, LogOut, Plus } from "lucide-react";

import AppShell from "../layouts/AppShell";
import { useAuth } from "../context/useAuth";
import RewardCard from "../components/rewards/RewardCard";
import RewardForm from "../components/rewards/RewardForm";
import RedemptionCard from "../components/rewards/RedemptionCard";
import SkeletonList from "../components/SkeletonList";

import {
    approveRedemption,
    denyRedemption,
    deleteReward,
    fulfillRedemption,
    getRedemptions,
    getRewards,
    redeemReward,
} from "../services/rewardService";
import { getMemberXp } from "../services/householdService";
import { displayName, initialsFor, roleLabel } from "../utils/profile";
import { LOCALE } from "../utils/dates.js";

function listOf(data) {
    return Array.isArray(data) ? data : (data?.results ?? []);
}

/**
 * The rewards shelf and the redemption queue.
 *
 * Who sees what is decided by the API, not here: a child's GET
 * /api/redemptions/ already returns only their own, and every parent-only
 * action 403s for a child. The role checks below only keep the UI from
 * offering a button that is going to be refused.
 *
 * XP balance is read back from the server after every action that moves it
 * -- redeem and deny-with-refund both return the member's new balance --
 * so the wallet never drifts from the ledger.
 */
export default function Rewards() {
    const { user, logout, switchProfile } = useAuth();
    const navigate = useNavigate();

    const [rewards, setRewards] = useState([]);
    const [redemptions, setRedemptions] = useState([]);
    const [xp, setXp] = useState(null);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [busyId, setBusyId] = useState(null);

    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState(null);

    const isParent = user.role === "parent";

    useEffect(() => {
        let cancelled = false;

        const load = async () => {
            setLoading(true);
            setError("");

            const [rewardResult, redemptionResult, xpResult] =
                await Promise.allSettled([
                    getRewards(),
                    getRedemptions(),
                    getMemberXp(user.id),
                ]);

            if (cancelled) return;

            if (rewardResult.status === "fulfilled") {
                setRewards(listOf(rewardResult.value));
            } else {
                setError("Couldn't load rewards.");
            }

            if (redemptionResult.status === "fulfilled") {
                setRedemptions(listOf(redemptionResult.value));
            }

            if (xpResult.status === "fulfilled") {
                setXp(xpResult.value);
            }

            setLoading(false);
        };

        load();

        return () => {
            cancelled = true;
        };
    }, [user.id]);

    const readError = (err, fallback) => {
        const data = err.response?.data;
        if (!data) return fallback;
        if (typeof data.detail === "string") return data.detail;
        const field = Object.values(data).find(Array.isArray);
        return field?.[0] ?? fallback;
    };

    /** Run one action with a spinner on its card and a shared error line. */
    const run = async (id, work, fallbackMessage) => {
        setBusyId(id);
        setError("");
        setNotice("");

        try {
            await work();
        } catch (err) {
            setError(readError(err, fallbackMessage));
        } finally {
            setBusyId(null);
        }
    };

    // --- rewards --------------------------------------------------------

    const handleSaved = (saved) => {
        setRewards((previous) =>
            previous.some((reward) => reward.id === saved.id)
                ? previous.map((reward) =>
                      reward.id === saved.id ? saved : reward
                  )
                : [...previous, saved]
        );
        setNotice(`Saved “${saved.name}”.`);
    };

    const handleDelete = (reward) =>
        run(
            reward.id,
            async () => {
                const result = await deleteReward(reward.id);

                if (result.deleted) {
                    setRewards((previous) =>
                        previous.filter((entry) => entry.id !== reward.id)
                    );
                    setNotice(`Deleted “${reward.name}”.`);
                    return;
                }

                // It had redemptions, so the API deactivated it instead of
                // deleting it -- the XP ledger has to keep pointing at
                // something. Show the row in its new, inactive state.
                setRewards((previous) =>
                    previous.map((entry) =>
                        entry.id === reward.id ? result.reward : entry
                    )
                );
                setNotice(
                    `“${reward.name}” has been redeemed before, so it was ` +
                        "turned off rather than deleted."
                );
            },
            "Couldn't delete this reward."
        );

    const handleRedeem = (reward) =>
        run(
            reward.id,
            async () => {
                const result = await redeemReward(reward.id);

                setRedemptions((previous) => [
                    result.redemption,
                    ...previous,
                ]);

                // The server tells us the new balance; don't compute it.
                setXp((previous) =>
                    previous
                        ? {
                              ...previous,
                              xp_balance: result.member_xp_balance,
                              level: result.level,
                          }
                        : previous
                );

                // Stock and affordability both moved.
                const fresh = await getRewards();
                setRewards(listOf(fresh));

                setNotice(
                    `Redeemed “${reward.name}” for ${result.xp_spent} XP.`
                );
            },
            "Couldn't redeem this reward."
        );

    // --- redemptions ----------------------------------------------------

    const replaceRedemption = (updated) =>
        setRedemptions((previous) =>
            previous.map((entry) =>
                entry.id === updated.id ? updated : entry
            )
        );

    const handleApprove = (redemption) =>
        run(
            redemption.id,
            async () => {
                replaceRedemption(await approveRedemption(redemption.id));
                setNotice(`Approved “${redemption.reward_name}”.`);
            },
            "Couldn't approve this redemption."
        );

    const handleDeny = (redemption, note = "") =>
        run(
            redemption.id,
            async () => {
                // Denying is what refunds: the API returns the XP and the
                // member's new balance in the same response.
                const result = await denyRedemption(redemption.id, note);
                replaceRedemption(result.redemption);

                if (result.redemption.member === user.id) {
                    setXp((previous) =>
                        previous
                            ? {
                                  ...previous,
                                  xp_balance: result.member_xp_balance,
                                  level: result.level,
                              }
                            : previous
                    );
                }

                // The refund may have put a reward back in reach.
                setRewards(listOf(await getRewards()));

                setNotice(
                    `Denied “${result.redemption.reward_name}” and refunded ` +
                        `${result.xp_refunded} XP.`
                );
            },
            "Couldn't deny this redemption."
        );

    const handleFulfill = (redemption) =>
        run(
            redemption.id,
            async () => {
                replaceRedemption(await fulfillRedemption(redemption.id));
                setNotice(`Marked “${redemption.reward_name}” as given.`);
            },
            "Couldn't mark this as fulfilled."
        );

    // --- shell ----------------------------------------------------------

    const handleSwitchProfile = async () => {
        await switchProfile();
        navigate("/profiles", { replace: true });
    };

    const handleSignOut = async () => {
        await logout();
        navigate("/login", { replace: true });
    };

    const today = new Date().toLocaleDateString(LOCALE, {
        weekday: "long",
        month: "long",
        day: "numeric",
    });

    const balance = xp?.xp_balance ?? user.xp_balance ?? 0;
    const pendingCount = redemptions.filter(
        (entry) => entry.status === "pending"
    ).length;

    return (
        <AppShell
            household={user.household.name}
            member={{
                name: displayName(user),
                initials: initialsFor(user),
                color: user.avatar_color,
                meta: roleLabel(user),
            }}
            counts={{ rewards: isParent ? pendingCount : 0 }}
            today={today}
            onSwitchProfile={handleSwitchProfile}
            topbarActions={
                <button
                    className="btn btn-ghost btn-icon"
                    onClick={handleSignOut}
                    aria-label="Sign out of the household"
                    title="Sign out of the household"
                >
                    <LogOut />
                </button>
            }
        >
            <header className="deck-head">
                <div>
                    <span className="deck-eyebrow">Reward market</span>
                    <h1 className="deck-title">Rewards</h1>
                </div>
            </header>

            {error && (
                <div className="notice tone-danger" role="alert">
                    <p>{error}</p>
                </div>
            )}

            {notice && (
                <div className="notice tone-success" role="status">
                    <p>{notice}</p>
                </div>
            )}

            <section className="wallet tone-xp">
                <div className="wallet-balance">
                    <data className="wallet-amount" value={balance}>
                        {balance}
                    </data>
                    <span className="wallet-unit">XP</span>
                    <p className="wallet-label">to spend</p>
                </div>

                <div className="wallet-level">
                    <div className="meter-label">
                        <span className="level">Lv {xp?.level ?? 1}</span>

                        {xp ? (
                            <span>
                                {xp.xp_into_level} / {xp.xp_for_next_level} to
                                Lv {xp.level + 1}
                            </span>
                        ) : (
                            <span className="placeholder w-24" />
                        )}
                    </div>

                    <progress
                        className="meter meter-xp"
                        value={xp ? xp.xp_into_level : 0}
                        max={xp ? xp.xp_for_next_level : 1}
                    >
                        {xp
                            ? `${xp.xp_into_level} of ${xp.xp_for_next_level}`
                            : "Loading"}
                    </progress>
                </div>
            </section>

            <section className="tile tone-rewards">
                <header className="tile-head">
                    <h2 className="tile-title">
                        <Gift aria-hidden="true" /> The shelf
                    </h2>

                    <span className="tile-rule" />

                    {isParent && (
                        <button
                            className="btn btn-primary btn-sm"
                            type="button"
                            onClick={() => {
                                setEditing(null);
                                setShowForm(true);
                            }}
                            disabled={loading}
                        >
                            <Plus size={18} />
                            New reward
                        </button>
                    )}
                </header>

                {loading ? (
                    <SkeletonList rows={4} grid label="Loading rewards" />
                ) : rewards.length ? (
                    <div className="reward-grid">
                        {rewards.map((reward) => (
                            <RewardCard
                                key={reward.id}
                                reward={reward}
                                user={user}
                                balance={balance}
                                busy={busyId === reward.id}
                                onEdit={(target) => {
                                    setEditing(target);
                                    setShowForm(true);
                                }}
                                onDelete={handleDelete}
                                onRedeem={handleRedeem}
                            />
                        ))}
                    </div>
                ) : (
                    <div className="empty">
                        <Gift />
                        <p className="empty-title">No rewards yet</p>
                        <p className="empty-text">
                            {isParent
                                ? "Add something worth saving up for."
                                : "A parent adds rewards you can spend XP on."}
                        </p>
                    </div>
                )}
            </section>

            <section className="tile tone-activity">
                <header className="tile-head">
                    <h2 className="tile-title">
                        <History aria-hidden="true" />{" "}
                        {isParent ? "Redemptions" : "My redemptions"}
                    </h2>

                    {pendingCount > 0 && (
                        <span className="tile-count" data-alert="true">
                            {pendingCount}
                        </span>
                    )}

                    <span className="tile-rule" />
                </header>

                {loading ? (
                    <SkeletonList rows={3} label="Loading redemptions" />
                ) : redemptions.length ? (
                    <ul className="ledger">
                        {redemptions.map((redemption) => (
                            <RedemptionCard
                                key={redemption.id}
                                redemption={redemption}
                                user={user}
                                busy={busyId === redemption.id}
                                onApprove={handleApprove}
                                onDeny={handleDeny}
                                onFulfill={handleFulfill}
                            />
                        ))}
                    </ul>
                ) : (
                    <div className="empty">
                        <History />
                        <p className="empty-title">Nothing redeemed yet</p>
                        <p className="empty-text">
                            Redemptions show up here with what happened to
                            them.
                        </p>
                    </div>
                )}
            </section>

            {showForm && (
                <RewardForm
                    reward={editing}
                    onClose={() => {
                        setShowForm(false);
                        setEditing(null);
                    }}
                    onSaved={handleSaved}
                />
            )}
        </AppShell>
    );
}
