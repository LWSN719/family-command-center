import { Link } from "react-router-dom";
import {
    ChevronRight,
    CookingPot,
    Gift,
    LayoutDashboard,
    ListChecks,
    Megaphone,
    Monitor,
    ShoppingCart,
    Trophy,
    CalendarDays,
} from "lucide-react";

import PageShell from "../components/PageShell";

/*
 * The phone's fifth tab.
 *
 * The tab bar has room for four destinations and the app has nine, so
 * this is where the rest live. It is a real page with real links, not a
 * menu of things that are coming: every entry below is routed in App.jsx
 * and renders.
 *
 * Each row wears its area's color -- the same one its tile wears on the
 * dashboard -- so this list doubles as the key to the color code.
 */
const DESTINATIONS = [
    {
        to: "/dashboard",
        tone: "tone-neutral",
        label: "Dashboard",
        hint: "Today at a glance",
        icon: LayoutDashboard,
    },
    {
        to: "/missions",
        tone: "tone-missions",
        label: "Missions",
        hint: "Jobs, approvals, and XP",
        icon: ListChecks,
    },
    {
        to: "/rewards",
        tone: "tone-rewards",
        label: "Rewards",
        hint: "Spend XP on rewards",
        icon: Gift,
    },
    {
        to: "/achievements",
        tone: "tone-achievements",
        label: "Achievements",
        hint: "Badges earned and still to come",
        icon: Trophy,
    },
    {
        to: "/calendar",
        tone: "tone-calendar",
        label: "Calendar",
        hint: "Events and holidays",
        icon: CalendarDays,
    },
    {
        to: "/board",
        tone: "tone-board",
        label: "Notice board",
        hint: "Announcements and notes",
        icon: Megaphone,
    },
    {
        to: "/meals",
        tone: "tone-meals",
        label: "Meals",
        hint: "What's on the menu this week",
        icon: CookingPot,
    },
    {
        to: "/lists",
        tone: "tone-lists",
        label: "Shopping lists",
        hint: "What the household needs",
        icon: ShoppingCart,
    },
    {
        to: "/display",
        tone: "tone-neutral",
        label: "Wall display",
        hint: "Full-screen view for a kitchen tablet",
        icon: Monitor,
    },
];

export default function More() {
    return (
        <PageShell eyebrow="Everything else" title="More">
            <section className="panel">
                <div className="row-list">
                    {DESTINATIONS.map((destination) => {
                        const Icon = destination.icon;

                        return (
                            <Link
                                className="row"
                                to={destination.to}
                                key={destination.to}
                            >
                                <span
                                    className={`icon-tile ${destination.tone}`}
                                >
                                    <Icon aria-hidden="true" />
                                </span>

                                <div className="row-main">
                                    <p className="row-title">
                                        {destination.label}
                                    </p>
                                    <p className="row-meta">
                                        <span>{destination.hint}</span>
                                    </p>
                                </div>

                                <span className="row-end">
                                    <ChevronRight aria-hidden="true" />
                                </span>
                            </Link>
                        );
                    })}
                </div>
            </section>
        </PageShell>
    );
}
