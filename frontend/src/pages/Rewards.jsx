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
    if (Array.isArray(data)) {
        return data;
    }

    if (data && data.results) {
        return data.results;
    }

    return [];
}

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

        async function loadRewards() {
            setLoading(true);
            setError("");

            const results = await Promise.allSettled([
                getRewards(),
                getRedemptions(),
                getMemberXp(user.id),
            ]);

            if (cancelled) {
                return;
            }

            const rewardResult = results[0];
            const redemptionResult = results[1];
            const xpResult = results[2];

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
        }

        loadRewards();

        return () => {
            cancelled = true;
        };
    }, [user.id]);

    function readError(err, fallback) {
        if (!err.response || !err.response.data) {
            return fallback;
        }

        const data = err.response.data;

        if (typeof data.detail === "string") {
            return data.detail;
        }

        for (const field in data) {
            if (Array.isArray(data[field]) && data[field].length > 0) {
                return data[field][0];
            }
        }

        return fallback;
    }

    async function run(id, work, fallbackMessage) {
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
    }

    function handleSaved(saved) {
        setRewards((previous) => {
            const exists = previous.some(
                (reward) => reward.id === saved.id
            );

            if (exists) {
                return previous.map((reward) => {
                    if (reward.id === saved.id) {
                        return saved;
                    }

                    return reward;
                });
            }

            return [...previous, saved];
        });

        setNotice(`Saved “${saved.name}”.`);
    }

    async function handleDelete(reward) {
        await run(
            reward.id,
            async () => {
                const result = await deleteReward(reward.id);

                if (result.deleted) {
                    setRewards((previous) =>
                        previous.filter(
                            (entry) => entry.id !== reward.id
                        )
                    );

                    setNotice(`Deleted “${reward.name}”.`);
                } else {
                    setRewards((previous) =>
                        previous.map((entry) => {
                            if (entry.id === reward.id) {
                                return result.reward;
                            }

                            return entry;
                        })
                    );

                    setNotice(
                        `“${reward.name}” has been redeemed before, ` +
                        "so it was turned off rather than deleted."
                    );
                }
            },
            "Couldn't delete this reward."
        );
    }

    function updateXp(result) {
        setXp((previous) => {
            if (!previous) {
                return previous;
            }

            return {
                ...previous,
                xp_balance: result.member_xp_balance,
                level: result.level,
            };
        });
    }

    async function handleRedeem(reward) {
        await run(
            reward.id,
            async () => {
                const result = await redeemReward(reward.id);

                setRedemptions((previous) => [
                    result.redemption,
                    ...previous,
                ]);

                updateXp(result);

                const freshRewards = await getRewards();
                setRewards(listOf(freshRewards));

                setNotice(
                    `Redeemed “${reward.name}” for ${result.xp_spent} XP.`
                );
            },
            "Couldn't redeem this reward."
        );
    }

    function replaceRedemption(updated) {
        setRedemptions((previous) =>
            previous.map((entry) => {
                if (entry.id === updated.id) {
                    return updated;
                }

                return entry;
            })
        );
    }

    async function handleApprove(redemption) {
        await run(
            redemption.id,
            async () => {
                const updated = await approveRedemption(redemption.id);

                replaceRedemption(updated);

                setNotice(
                    `Approved “${redemption.reward_name}”.`
                );
            },
            "Couldn't approve this redemption."
        );
    }

    async function handleDeny(redemption, note = "") {
        await run(
            redemption.id,
            async () => {
                const result = await denyRedemption(
                    redemption.id,
                    note
                );

                replaceRedemption(result.redemption);

                if (result.redemption.member === user.id) {
                    updateXp(result);
                }

                const freshRewards = await getRewards();
                setRewards(listOf(freshRewards));

                setNotice(
                    `Denied “${result.redemption.reward_name}” and ` +
                    `refunded ${result.xp_refunded} XP.`
                );
            },
            "Couldn't deny this redemption."
        );
    }

    async function handleFulfill(redemption) {
        await run(
            redemption.id,
            async () => {
                const updated = await fulfillRedemption(redemption.id);

                replaceRedemption(updated);

                setNotice(
                    `Marked “${redemption.reward_name}” as given.`
                );
            },
            "Couldn't mark this as fulfilled."
        );
    }

    function openNewReward() {
        setEditing(null);
        setShowForm(true);
    }

    function openEditReward(reward) {
        setEditing(reward);
        setShowForm(true);
    }

    function closeForm() {
        setShowForm(false);
        setEditing(null);
    }

    async function handleSwitchProfile() {
        await switchProfile();

        navigate("/profiles", {
            replace: true,
        });
    }

    async function handleSignOut() {
        await logout();

        navigate("/login", {
            replace: true,
        });
    }

    const today = new Date().toLocaleDateString(LOCALE, {
        weekday: "long",
        month: "long",
        day: "numeric",
    });

    const balance = xp?.xp_balance ?? user.xp_balance ?? 0;

    const pendingCount = redemptions.filter(
        (entry) => entry.status === "pending"
    ).length;

    let rewardContent;

    if (loading) {
        rewardContent = (
            <SkeletonList rows={4} grid label="Loading rewards" />
        );
    } else if (rewards.length > 0) {
        rewardContent = (
            <div className="reward-grid">
                {rewards.map((reward) => (
                    <RewardCard
                        key={reward.id}
                        reward={reward}
                        user={user}
                        balance={balance}
                        busy={busyId === reward.id}
                        onEdit={openEditReward}
                        onDelete={handleDelete}
                        onRedeem={handleRedeem}
                    />
                ))}
            </div>
        );
    } else {
        rewardContent = (
            <div className="empty">
                <Gift />

                <p className="empty-title">
                    No rewards yet
                </p>

                <p className="empty-text">
                    {isParent
                        ? "Add something worth saving up for."
                        : "A parent adds rewards you can spend XP on."}
                </p>
            </div>
        );
    }

    let redemptionContent;

    if (loading) {
        redemptionContent = (
            <SkeletonList rows={3} label="Loading redemptions" />
        );
    } else if (redemptions.length > 0) {
        redemptionContent = (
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
        );
    } else {
        redemptionContent = (
            <div className="empty">
                <History />

                <p className="empty-title">
                    Nothing redeemed yet
                </p>

                <p className="empty-text">
                    Redemptions show up here with what happened to them.
                </p>
            </div>
        );
    }

    return (
        <AppShell
            household={user.household.name}
            member={{
                name: displayName(user),
                initials: initialsFor(user),
                color: user.avatar_color,
                meta: roleLabel(user),
            }}
            counts={{
                rewards: isParent ? pendingCount : 0,
            }}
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
                    <span className="deck-eyebrow">
                        Reward market
                    </span>

                    <h1 className="deck-title">
                        Rewards
                    </h1>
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

                    <p className="wallet-label">
                        to spend
                    </p>
                </div>

                <div className="wallet-level">
                    <div className="meter-label">
                        <span className="level">
                            Lv {xp?.level ?? 1}
                        </span>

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
                            onClick={openNewReward}
                            disabled={loading}
                        >
                            <Plus size={18} />
                            New reward
                        </button>
                    )}
                </header>

                {rewardContent}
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

                {redemptionContent}
            </section>

            {showForm && (
                <RewardForm
                    reward={editing}
                    onClose={closeForm}
                    onSaved={handleSaved}
                />
            )}
        </AppShell>
    );
}