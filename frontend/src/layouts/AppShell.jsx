import {
    CalendarDays,
    CookingPot,
    Gift,
    LayoutDashboard,
    ListChecks,
    Megaphone,
    Monitor,
    Settings,
    ShoppingCart,
    Trophy,
    Ellipsis,
    CalendarClock,
    Repeat2,
} from "lucide-react";

import { NavLink } from "react-router-dom";
import BrandMark from "../components/BrandMark.jsx";

/*
 * The destinations that have a route today (see App.jsx).
 *
 * The nav deliberately lists the whole app, including the parts still
 * being built -- it is the product's map. But App.jsx sends an unknown
 * path to "*", which redirects home, so a link to an unbuilt page used to
 * bounce the reader back to the dashboard with no explanation. That reads
 * as a bug rather than as "not yet".
 *
 * So anything not in this set renders as a non-interactive item marked
 * "Soon". Ship a page, add its id here, and it becomes a link again --
 * no other change. Routing itself is untouched.
 */
const BUILT = new Set(["dashboard", "missions", "rewards"]);

const NAV_GROUPS = [
    {
        label: "Home",
        items: [
            {
                id: "dashboard",
                label: "Dashboard",
                href: "/dashboard",
                icon: LayoutDashboard,
            },
        ],
    },
    {
        label: "Missions & rewards",
        items: [
            {
                id: "missions",
                label: "Missions",
                href: "/missions",
                icon: ListChecks,
            },
            {
                id: "rewards",
                label: "Rewards",
                href: "/rewards",
                icon: Gift,
            },
            {
                id: "achievements",
                label: "Achievements",
                href: "/achievements",
                icon: Trophy,
            },
        ],
    },
    {
        label: "Household",
        items: [
            {
                id: "calendar",
                label: "Calendar",
                href: "/calendar",
                icon: CalendarDays,
            },
            {
                id: "board",
                label: "Notice board",
                href: "/board",
                icon: Megaphone,
            },
            {
                id: "meals",
                label: "Meals",
                href: "/meals",
                icon: CookingPot,
            },
            {
                id: "lists",
                label: "Shopping lists",
                href: "/lists",
                icon: ShoppingCart,
            },
        ],
    },
];

const TAB_ITEMS = [
    {
        id: "dashboard",
        label: "Home",
        href: "/dashboard",
        icon: LayoutDashboard,
    },
    {
        id: "missions",
        label: "Missions",
        href: "/missions",
        icon: ListChecks,
    },
    {
        id: "calendar",
        label: "Calendar",
        href: "/calendar",
        icon: CalendarDays,
    },
    {
        id: "rewards",
        label: "Rewards",
        href: "/rewards",
        icon: Gift,
    },
    {
        id: "more",
        label: "More",
        href: "/more",
        icon: Ellipsis,
    },
];

export default function AppShell({
    children,
    household = "Our Household",
    member = {
        name: "Member",
        initials: "M",
        color: "blue",
        meta: "",
        level: undefined,
        progress: 0,
    },
    counts = {},
    today = "",
    topbarActions = null,
    onSwitchProfile = null,
}) {
    return (
        <div className="app-shell">
            <aside className="sidebar" aria-label="Main navigation">
                <div className="sidebar-brand">
                    <span className="brand-mark">
                        <BrandMark />
                    </span>

                    <span className="brand-text">
                        <span className="brand-name">
                            {household}
                        </span>

                        <span className="brand-sub">
                            Family Command Center
                        </span>
                    </span>
                </div>

                <nav className="sidebar-nav">
                    {NAV_GROUPS.map((group) => (
                        <div
                            className="nav-group"
                            key={group.label}
                        >
                            <p className="nav-group-label">
                                {group.label}
                            </p>

                            {group.items.map((item) => {
                                const Icon = item.icon;
                                const count = counts[item.id];

                                const inside = (
                                    <>
                                        <Icon aria-hidden="true" />

                                        <span className="nav-label">
                                            {item.label}
                                        </span>

                                        {count ? (
                                            <span
                                                className="nav-count"
                                                aria-label={`${count} waiting`}
                                            >
                                                {count}
                                            </span>
                                        ) : null}
                                    </>
                                );

                                if (!BUILT.has(item.id)) {
                                    return (
                                        <span
                                            className="nav-link"
                                            key={item.id}
                                            data-soon="true"
                                            title={`${item.label} — coming soon`}
                                        >
                                            {inside}
                                            <span className="nav-soon">
                                                Soon
                                            </span>
                                        </span>
                                    );
                                }

                                return (
                                    <NavLink
                                        key={item.id}
                                        to={item.href}
                                        className="nav-link"
                                        title={item.label}
                                        end
                                    >
                                        {inside}
                                    </NavLink>
                                );
                            })}
                        </div>
                    ))}
                </nav>

                <div className="sidebar-footer">
                    <span
                        className="nav-link"
                        data-soon="true"
                        title="Wall display — coming soon"
                    >
                        <Monitor aria-hidden="true" />

                        <span className="nav-label">Wall display</span>
                        <span className="nav-soon">Soon</span>
                    </span>

                    <span
                        className="nav-link"
                        data-soon="true"
                        title="Settings — coming soon"
                    >
                        <Settings aria-hidden="true" />

                        <span className="nav-label">Settings</span>
                        <span className="nav-soon">Soon</span>
                    </span>

                    {/* Switching profiles is not signing out: it drops
                        this profile's token and returns to the picker,
                        with the household still unlocked. Signing out
                        altogether is the button in the top bar. */}
                    {onSwitchProfile && (
                        <button
                            className="nav-link"
                            type="button"
                            onClick={onSwitchProfile}
                            title="Switch profile"
                        >
                            <Repeat2 aria-hidden="true" />

                            <span className="nav-label">
                                Switch profile
                            </span>
                        </button>
                    )}

                    {/* Who is signed in. A readout, not a destination:
                        the actions on a profile are "Switch profile"
                        above and "Sign out" in the top bar. */}
                    <div className="sidebar-member" title={member.name}>
                        <span className="ring-wrap">
                            <span
                                className="ring ring-sm"
                                style={{ "--p": member.progress ?? 0 }}
                            >
                                <span
                                    className="avatar"
                                    data-color={member.color}
                                    aria-hidden="true"
                                >
                                    {member.initials}
                                </span>
                            </span>

                            {member.level != null && (
                                <span className="ring-level">
                                    {member.level}
                                </span>
                            )}
                        </span>

                        <span className="sidebar-member-text">
                            <span className="sidebar-member-name">
                                {member.name}
                            </span>

                            <span className="sidebar-member-meta">
                                {member.meta}
                            </span>
                        </span>
                    </div>
                </div>
            </aside>

            <div className="app-main">
                <header className="topbar">
                    <span className="topbar-brand">
                        <span className="brand-mark">
                            <BrandMark />
                        </span>

                        <span className="topbar-brand-name">
                            {household}
                        </span>
                    </span>

                    {today ? (
                        <span className="topbar-context">
                            <CalendarClock aria-hidden="true" />
                            {today}
                        </span>
                    ) : null}

                    <div className="topbar-actions">
                        {onSwitchProfile && (
                            <button
                                className="btn btn-ghost btn-icon"
                                type="button"
                                onClick={onSwitchProfile}
                                aria-label="Switch profile"
                                title="Switch profile"
                            >
                                <Repeat2 />
                            </button>
                        )}

                        {topbarActions}
                    </div>
                </header>

                <main className="page" id="main">
                    {children}
                </main>
            </div>

            <nav
                className="tabbar"
                aria-label="Main navigation"
            >
                {TAB_ITEMS.map((item) => {
                    const Icon = item.icon;

                    if (!BUILT.has(item.id)) {
                        return (
                            <span
                                className="tab-link"
                                key={item.id}
                                data-soon="true"
                            >
                                <Icon aria-hidden="true" />
                                {item.label}
                            </span>
                        );
                    }

                    return (
                        <NavLink
                            key={item.id}
                            to={item.href}
                            className="tab-link"
                            end
                        >
                            <Icon aria-hidden="true" />
                            {item.label}
                        </NavLink>
                    );
                })}
            </nav>
        </div>
    );
}