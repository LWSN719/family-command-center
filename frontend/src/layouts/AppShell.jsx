/*
 * AppShell -- the signed-in application frame (presentational only).
 *
 * Renders the sidebar (desktop and tablet), the top bar, and the bottom tab
 * bar (mobile), with your page inside. Styles: src/styles/layout.css.
 *
 * Everything it shows comes in through props. It holds no state and makes
 * no requests, so you decide where the data comes from.
 *
 *   <AppShell current="missions" household="The Rivera Household" member={...}>
 *     <YourPage />
 *   </AppShell>
 *
 * When you add React Router:
 *   - replace each <a href> below with <NavLink to>. NavLink sets
 *     aria-current="page" and the .active class itself, and the CSS styles
 *     both, so you can drop the `current` prop entirely.
 *   - render <Outlet /> in place of {children}.
 */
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
} from 'lucide-react'

import BrandMark from '../components/BrandMark.jsx'

// Grouped navigation. `id` is what the `current` prop matches against.
const NAV_GROUPS = [
  {
    label: 'Home',
    items: [{ id: 'dashboard', label: 'Dashboard', href: '/', icon: LayoutDashboard }],
  },
  {
    label: 'Missions & rewards',
    items: [
      { id: 'missions', label: 'Missions', href: '/missions', icon: ListChecks },
      { id: 'rewards', label: 'Rewards', href: '/rewards', icon: Gift },
      { id: 'achievements', label: 'Achievements', href: '/achievements', icon: Trophy },
    ],
  },
  {
    label: 'Household',
    items: [
      { id: 'calendar', label: 'Calendar', href: '/calendar', icon: CalendarDays },
      { id: 'board', label: 'Notice board', href: '/board', icon: Megaphone },
      { id: 'meals', label: 'Meals', href: '/meals', icon: CookingPot },
      { id: 'lists', label: 'Shopping lists', href: '/lists', icon: ShoppingCart },
    ],
  },
]

// The mobile tab bar has room for five; the rest live behind "More".
const TAB_ITEMS = [
  { id: 'dashboard', label: 'Home', href: '/', icon: LayoutDashboard },
  { id: 'missions', label: 'Missions', href: '/missions', icon: ListChecks },
  { id: 'calendar', label: 'Calendar', href: '/calendar', icon: CalendarDays },
  { id: 'rewards', label: 'Rewards', href: '/rewards', icon: Gift },
  { id: 'more', label: 'More', href: '/more', icon: Ellipsis },
]

export default function AppShell({
  children,
  current = 'dashboard',
  household = 'Our Household',
  member = { name: 'Member', initials: 'M', color: 'blue', meta: '' },
  counts = {},
  today = '',
  topbarActions = null,
}) {
  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Main navigation">
        <div className="sidebar-brand">
          <span className="brand-mark">
            <BrandMark />
          </span>
          <span className="brand-text">
            <span className="brand-name">{household}</span>
            <span className="brand-sub">Family Command Center</span>
          </span>
        </div>

        <nav className="sidebar-nav">
          {NAV_GROUPS.map((group) => (
            <div className="nav-group" key={group.label}>
              <p className="nav-group-label">{group.label}</p>
              {group.items.map((item) => {
                const Icon = item.icon
                return (
                  <a
                    key={item.id}
                    href={item.href}
                    className="nav-link"
                    aria-current={item.id === current ? 'page' : undefined}
                    title={item.label}
                  >
                    <Icon aria-hidden="true" />
                    <span className="nav-label">{item.label}</span>
                    {counts[item.id] ? (
                      <span className="nav-count" aria-label={`${counts[item.id]} waiting`}>
                        {counts[item.id]}
                      </span>
                    ) : null}
                  </a>
                )
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <a href="/display" className="nav-link" title="Wall display">
            <Monitor aria-hidden="true" />
            <span className="nav-label">Wall display</span>
          </a>
          <a href="/settings" className="nav-link" title="Settings">
            <Settings aria-hidden="true" />
            <span className="nav-label">Settings</span>
          </a>
          <a href="/profile" className="sidebar-member" title={member.name}>
            <span className="avatar" data-color={member.color} aria-hidden="true">
              {member.initials}
            </span>
            <span className="sidebar-member-text">
              <span className="sidebar-member-name">{member.name}</span>
              <span className="sidebar-member-meta">{member.meta}</span>
            </span>
          </a>
        </div>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <span className="topbar-brand">
            <span className="brand-mark">
              <BrandMark />
            </span>
            <span className="topbar-brand-name">{household}</span>
          </span>
          {today ? (
            <span className="topbar-context">
              <CalendarClock aria-hidden="true" />
              {today}
            </span>
          ) : null}
          <div className="topbar-actions">{topbarActions}</div>
        </header>

        <main className="page" id="main">
          {children}
        </main>
      </div>

      <nav className="tabbar" aria-label="Main navigation">
        {TAB_ITEMS.map((item) => {
          const Icon = item.icon
          return (
            <a
              key={item.id}
              href={item.href}
              className="tab-link"
              aria-current={item.id === current ? 'page' : undefined}
            >
              <Icon aria-hidden="true" />
              {item.label}
            </a>
          )
        })}
      </nav>
    </div>
  )
}
