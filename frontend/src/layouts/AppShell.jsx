import {
    CalendarDays,
    CookingPot,
    Gift,
    LayoutDashboard,
    ListChecks,
    Megaphone,
    Monitor,
    ShoppingCart,
    Trophy,
    Ellipsis,
    CalendarClock,
    Repeat2,
    UserCog,
} from "lucide-react";

import { useState } from "react";
import { NavLink } from "react-router-dom";
import BrandMark from "../components/BrandMark.jsx";
import AccountForm from "../components/account/AccountForm.jsx";
import ThemeToggle from "../components/ThemeToggle.jsx";

/*
 * The destinations that have a route (see App.jsx).
 *
 * This set used to be smaller than the nav, and anything outside it
 * rendered as a dead item marked "Soon" -- because App.jsx sends an
 * unknown path to "*", which redirects home, and a link that silently
 * bounced the reader back to the dashboard reads as a bug.
 *
 * Every destination the nav lists is now routed and renders, so the set
 * covers all of them and no item is dead. The guard is kept rather than
 * deleted: it is what keeps a future nav entry from shipping as a link to
 * nowhere, and it costs one line to re-arm.
 */
const BUILT = new Set([
    "dashboard",
    "missions",
    "rewards",
    "achievements",
    "calendar",
    "board",
    "meals",
    "lists",
    "display",
    "more",
]);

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
    /* The account form lives here rather than on each page: the shell is
       on every signed-in route already, so one copy serves all of them
       and no page has to thread a handler through. */
    const [showAccount, setShowAccount] = useState(false);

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
                    {/* The kitchen-tablet view. A route like any other,
                        and gated the same way -- it just drops this
                        chrome for a full screen read at a distance. */}
                    <NavLink
                        to="/display"
                        className="nav-link"
                        title="Wall display"
                        end
                    >
                        <Monitor aria-hidden="true" />

                        <span className="nav-label">Wall display</span>
                    </NavLink>

                    {/* The profile editing its own details. Named for
                        what it does rather than "Settings", which would
                        promise a surface the app does not have. */}
                    <button
                        className="nav-link"
                        type="button"
                        onClick={() => setShowAccount(true)}
                        title="Your account"
                    >
                        <UserCog aria-hidden="true" />

                        <span className="nav-label">Your account</span>
                    </button>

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
                        <span className="xp-ring-wrap">
                            <span
                                className="xp-ring xp-ring-sm"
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
                                <span className="xp-ring-level">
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
                        {/* Light or dark. First in the group and on
                            every page, because it is the one control
                            here that someone reaches for without having
                            come looking for it. */}
                        <ThemeToggle />

                        {/* The sidebar is hidden below 48rem, so this
                            is the only route to the account form on a
                            phone. */}
                        <button
                            className="btn btn-ghost btn-icon"
                            type="button"
                            onClick={() => setShowAccount(true)}
                            aria-label="Your account"
                            title="Your account"
                        >
                            <UserCog />
                        </button>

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

            {showAccount && (
                <AccountForm onClose={() => setShowAccount(false)} />
            )}
        </div>
    );
}
