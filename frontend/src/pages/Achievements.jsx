import { useEffect, useState } from "react";
import { Lock, Sparkles, Trophy } from "lucide-react";

import PageShell from "../components/PageShell";
import SkeletonList from "../components/SkeletonList";
import { useAuth } from "../context/useAuth";

import { getAchievements } from "../services/achievementService";
import { getMemberXp, getMembers } from "../services/householdService";
import { listOf, readError } from "../utils/collections";
import { ACHIEVEMENT_ICONS } from "../utils/icons";
import { displayName } from "../utils/profile";
import { LOCALE } from "../utils/dates.js";

const TIER_LABEL = { bronze: "Bronze", silver: "Silver", gold: "Gold" };

/**
 * The trophy case: every badge in the catalog, earned or not.
 *
 * Everything shown here is the server's answer, not arithmetic done in the
 * browser. `/api/achievements/` folds one member's earned state and
 * progress into each badge, and the level curve comes from
 * `/api/members/{id}/xp/` -- the skill is explicit that the curve is
 * backend business logic and must not be reimplemented in JavaScript.
 *
 * Who may be looked at is the API's call too. A parent may pass ?member=,
 * a child may not: asking about someone else returns the catalog with
 * every badge unearned rather than an error, so the picker is simply not
 * offered to a child instead of being offered and refused.
 */
export default function Achievements() {
    const { user } = useAuth();
    const isParent = user.role === "parent";

    const [viewing, setViewing] = useState(user.id);
    const [members, setMembers] = useState([]);

    const [achievements, setAchievements] = useState([]);
    const [xp, setXp] = useState(null);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    // The roster only drives the parent's member picker, so it is fetched
    // once rather than alongside every change of who is being viewed.
    useEffect(() => {
        if (!isParent) return;

        let cancelled = false;

        getMembers()
            .then((data) => {
                if (!cancelled) setMembers(listOf(data));
            })
            .catch(() => {
                // Without the roster the picker just does not appear; the
                // page still shows the caller's own badges.
            });

        return () => {
            cancelled = true;
        };
    }, [isParent]);

    useEffect(() => {
        let cancelled = false;

        const load = async () => {
            setLoading(true);
            setError("");

            const [catalogResult, xpResult] = await Promise.allSettled([
                getAchievements(viewing),
                getMemberXp(viewing),
            ]);

            if (cancelled) return;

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

            setXp(xpResult.status === "fulfilled" ? xpResult.value : null);
            setLoading(false);
        };

        load();

        return () => {
            cancelled = true;
        };
    }, [viewing]);

    const earned = achievements.filter((badge) => badge.earned);
    const locked = achievements.filter((badge) => !badge.earned);

    const subject =
        viewing === user.id
            ? null
            : members.find((member) => member.id === viewing);

    const progressRatio =
        xp && xp.xp_for_next_level
            ? xp.xp_into_level / xp.xp_for_next_level
            : 0;

    return (
        <PageShell
            eyebrow="Trophy case"
            title="Achievements"
            level={viewing === user.id ? xp?.level : undefined}
            progress={viewing === user.id ? progressRatio : 0}
            actions={
                isParent && members.length > 1 ? (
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
                ) : null
            }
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
                        <span className="tile-figure-value" data-xp="true">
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
                        <span className="tile-count">{earned.length}</span>
                    )}

                    <span className="tile-rule" />
                </header>

                {loading ? (
                    <SkeletonList rows={4} grid label="Loading achievements" />
                ) : earned.length ? (
                    <ul className="badge-grid">
                        {earned.map((badge) => (
                            <Badge key={badge.id} badge={badge} />
                        ))}
                    </ul>
                ) : (
                    <div className="empty">
                        <Trophy />
                        <p className="empty-title">No badges yet</p>
                        <p className="empty-text">
                            {subject
                                ? `${displayName(subject)} has not unlocked a badge yet. They are awarded automatically when a mission is approved.`
                                : "Badges unlock on their own when a parent approves a mission. Your first one is one mission away."}
                        </p>
                    </div>
                )}
            </section>

            <section className="tile tone-neutral">
                <header className="tile-head">
                    <h2 className="tile-title">
                        <Lock aria-hidden="true" /> Still to unlock
                    </h2>

                    {locked.length > 0 && (
                        <span className="tile-count">{locked.length}</span>
                    )}

                    <span className="tile-rule" />
                </header>

                {loading ? (
                    <SkeletonList rows={4} grid label="Loading achievements" />
                ) : locked.length ? (
                    <ul className="badge-grid">
                        {locked.map((badge) => (
                            <Badge key={badge.id} badge={badge} />
                        ))}
                    </ul>
                ) : (
                    <div className="empty">
                        <Sparkles />
                        <p className="empty-title">Every badge unlocked</p>
                        <p className="empty-text">
                            There is nothing left in the catalog. That is the
                            whole set.
                        </p>
                    </div>
                )}
            </section>
        </PageShell>
    );
}

/**
 * One medal.
 *
 * `progress` is {current, target} straight from the engine, so the meter
 * and the "7 of 10" line agree with what the backend will award. A badge
 * whose criteria the engine does not understand comes back with target 0;
 * the meter is dropped rather than drawn full and wrong.
 */
function Badge({ badge }) {
    const Icon =
        ACHIEVEMENT_ICONS[badge.icon] ?? ACHIEVEMENT_ICONS.default;
    const progress = badge.progress;
    const showMeter =
        !badge.earned && progress && progress.target > 0;

    const earnedOn = badge.earned_at
        ? new Date(badge.earned_at).toLocaleDateString(LOCALE, {
              month: "short",
              day: "numeric",
              year: "numeric",
          })
        : null;

    return (
        <li
            className="achievement"
            data-tier={badge.tier}
            data-earned={badge.earned ? "true" : "false"}
        >
            <span className="medal">
                <Icon aria-hidden="true" />
            </span>

            <p className="achievement-name">{badge.name}</p>

            <span className="tier" data-tier={badge.tier}>
                {TIER_LABEL[badge.tier] ?? badge.tier}
            </span>

            <p className="achievement-desc">{badge.description}</p>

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
                <p className="achievement-date">Earned {earnedOn}</p>
            )}
        </li>
    );
}
