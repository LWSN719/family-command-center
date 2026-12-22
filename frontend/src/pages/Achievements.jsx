import { useEffect, useState } from "react";
import { Lock, Sparkles, Trophy } from "lucide-react";

import PageShell from "../components/PageShell";
import SkeletonList from "../components/SkeletonList";
import { useAuth } from "../context/useAuth";

import { getAchievements } from "../services/achievementService";
import {
    getMemberXp,
    getMembers,
} from "../services/householdService";

import { listOf, readError } from "../utils/collections";
import { ACHIEVEMENT_ICONS } from "../utils/icons";
import { displayName } from "../utils/profile";
import { LOCALE } from "../utils/dates.js";

const TIER_LABEL = {
    bronze: "Bronze",
    silver: "Silver",
    gold: "Gold",
};

export default function Achievements() {
    const { user } = useAuth();
    const isParent = user.role === "parent";

    const [viewing, setViewing] = useState(user.id);
    const [members, setMembers] = useState([]);

    const [achievements, setAchievements] = useState([]);
    const [xp, setXp] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        if (!isParent) {
            return;
        }

        let cancelled = false;

        async function loadMembers() {
            try {
                const data = await getMembers();

                if (!cancelled) {
                    setMembers(listOf(data));
                }
            } catch {
                // Achievements can still load without the member picker.
            }
        }

        loadMembers();

        return () => {
            cancelled = true;
        };
    }, [isParent]);

    useEffect(() => {
        let cancelled = false;

        async function loadAchievements() {
            setLoading(true);
            setError("");

            const results = await Promise.allSettled([
                getAchievements(viewing),
                getMemberXp(viewing),
            ]);

            if (cancelled) {
                return;
            }

            const catalogResult = results[0];
            const xpResult = results[1];

            if (catalogResult.status === "fulfilled") {
                setAchievements(listOf(catalogResult.value));
            } else {
                setError(
                    readError(
                        catalogResult.reason,
                        "Couldn't load achievements."
                    )
                );

                setAchievements([]);
            }

            if (xpResult.status === "fulfilled") {
                setXp(xpResult.value);
            } else {
                setXp(null);
            }

            setLoading(false);
        }

        loadAchievements();

        return () => {
            cancelled = true;
        };
    }, [viewing]);

    const earned = achievements.filter((badge) => badge.earned);
    const locked = achievements.filter((badge) => !badge.earned);

    let subject = null;

    if (viewing !== user.id) {
        subject = members.find(
            (member) => member.id === viewing
        );
    }

    let progressRatio = 0;

    if (xp && xp.xp_for_next_level) {
        progressRatio = xp.xp_into_level / xp.xp_for_next_level;
    }

    let memberPicker = null;

    if (isParent && members.length > 1) {
        memberPicker = (
            <div className="field">
                <label
                    className="field-label"
                    htmlFor="achievement-member"
                >
                    Showing
                </label>

                <select
                    className="input input-sm"
                    id="achievement-member"
                    value={viewing}
                    onChange={(event) =>
                        setViewing(Number(event.target.value))
                    }
                >
                    {members.map((member) => (
                        <option key={member.id} value={member.id}>
                            {member.id === user.id
                                ? "You"
                                : displayName(member)}
                        </option>
                    ))}
                </select>
            </div>
        );
    }

    let emptyMessage =
        "Badges unlock on their own when a parent approves a mission. " +
        "Your first one is one mission away.";

    if (subject) {
        emptyMessage =
            `${displayName(subject)} has not unlocked a badge yet. ` +
            "They are awarded automatically when a mission is approved.";
    }

    let earnedContent;

    if (loading) {
        earnedContent = (
            <SkeletonList
                rows={4}
                grid
                label="Loading achievements"
            />
        );
    } else if (earned.length > 0) {
        earnedContent = (
            <ul className="badge-grid">
                {earned.map((badge) => (
                    <Badge key={badge.id} badge={badge} />
                ))}
            </ul>
        );
    } else {
        earnedContent = (
            <div className="empty">
                <Trophy />

                <p className="empty-title">
                    No badges yet
                </p>

                <p className="empty-text">
                    {emptyMessage}
                </p>
            </div>
        );
    }

    let lockedContent;

    if (loading) {
        lockedContent = (
            <SkeletonList
                rows={4}
                grid
                label="Loading achievements"
            />
        );
    } else if (locked.length > 0) {
        lockedContent = (
            <ul className="badge-grid">
                {locked.map((badge) => (
                    <Badge key={badge.id} badge={badge} />
                ))}
            </ul>
        );
    } else {
        lockedContent = (
            <div className="empty">
                <Sparkles />

                <p className="empty-title">
                    Every badge unlocked
                </p>

                <p className="empty-text">
                    There is nothing left in the catalog. That is the
                    whole set.
                </p>
            </div>
        );
    }

    return (
        <PageShell
            eyebrow="Trophy case"
            title="Achievements"
            level={viewing === user.id ? xp?.level : undefined}
            progress={viewing === user.id ? progressRatio : 0}
            actions={memberPicker}
        >
            {error && (
                <div className="notice tone-danger" role="alert">
                    <p>{error}</p>
                </div>
            )}

            <section className="tile tone-achievements">
                <div className="tile-figures">
                    <div className="tile-figure">
                        <span className="tile-figure-value">
                            {loading ? "—" : earned.length}
                        </span>

                        <span className="tile-figure-label">
                            Badges earned
                        </span>
                    </div>

                    <div className="tile-figure">
                        <span className="tile-figure-value">
                            {loading ? "—" : achievements.length}
                        </span>

                        <span className="tile-figure-label">
                            In the catalog
                        </span>
                    </div>

                    <div className="tile-figure">
                        <span className="tile-figure-value">
                            {xp ? xp.level : "—"}
                        </span>

                        <span className="tile-figure-label">
                            {subject
                                ? `${displayName(subject)}'s level`
                                : "Your level"}
                        </span>
                    </div>

                    <div className="tile-figure">
                        <span
                            className="tile-figure-value"
                            data-xp="true"
                        >
                            {xp ? xp.xp_lifetime : "—"}
                        </span>

                        <span className="tile-figure-label">
                            XP earned all time
                        </span>
                    </div>
                </div>
            </section>

            <section className="tile tone-achievements">
                <header className="tile-head">
                    <h2 className="tile-title">
                        <Trophy aria-hidden="true" /> Earned
                    </h2>

                    {earned.length > 0 && (
                        <span className="tile-count">
                            {earned.length}
                        </span>
                    )}

                    <span className="tile-rule" />
                </header>

                {earnedContent}
            </section>

            <section className="tile tone-neutral">
                <header className="tile-head">
                    <h2 className="tile-title">
                        <Lock aria-hidden="true" /> Still to unlock
                    </h2>

                    {locked.length > 0 && (
                        <span className="tile-count">
                            {locked.length}
                        </span>
                    )}

                    <span className="tile-rule" />
                </header>

                {lockedContent}
            </section>
        </PageShell>
    );
}

function Badge({ badge }) {
    const Icon =
        ACHIEVEMENT_ICONS[badge.icon] ?? ACHIEVEMENT_ICONS.default;

    const progress = badge.progress;

    const showMeter =
        !badge.earned && progress && progress.target > 0;

    let earnedOn = null;

    if (badge.earned_at) {
        earnedOn = new Date(badge.earned_at).toLocaleDateString(
            LOCALE,
            {
                month: "short",
                day: "numeric",
                year: "numeric",
            }
        );
    }

    return (
        <li
            className="achievement"
            data-tier={badge.tier}
            data-earned={badge.earned ? "true" : "false"}
        >
            <span className="medal">
                <Icon aria-hidden="true" />
            </span>

            <p className="achievement-name">
                {badge.name}
            </p>

            <span className="tier" data-tier={badge.tier}>
                {TIER_LABEL[badge.tier] ?? badge.tier}
            </span>

            <p className="achievement-desc">
                {badge.description}
            </p>

            {showMeter && (
                <>
                    <progress
                        className="meter meter-sm"
                        value={Math.min(progress.current, progress.target)}
                        max={progress.target}
                    >
                        {progress.current} of {progress.target}
                    </progress>

                    <p className="achievement-progress">
                        {progress.current} of {progress.target}
                    </p>
                </>
            )}

            {badge.earned && earnedOn && (
                <p className="achievement-date">
                    Earned {earnedOn}
                </p>
            )}
        </li>
    );
}