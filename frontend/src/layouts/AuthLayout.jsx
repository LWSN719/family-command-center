/*
 * AuthLayout -- the frame for signed-out screens (presentational only).
 *
 * Login, register, and "create or join a household" render inside it.
 * Styles: src/styles/auth.css. It holds no state and does nothing on
 * submit; your pages own the forms and what happens when they are sent.
 *
 *   <AuthLayout>
 *     <h1 className="auth-title">Welcome back</h1>
 *     ...your form...
 *   </AuthLayout>
 *
 * With React Router, render <Outlet /> in place of {children} and use this
 * as the layout route for /login, /register and /onboarding.
 */
import { CalendarDays, Gift, ListChecks, Megaphone } from 'lucide-react'

import BrandMark from '../components/BrandMark.jsx'
import ThemeToggle from '../components/ThemeToggle.jsx'

// What the app holds, stated plainly. Shown on large screens only.
const FEATURES = [
  { icon: ListChecks, text: 'Missions kids check off and parents approve' },
  { icon: Gift, text: 'XP to spend on rewards you agree on together' },
  { icon: CalendarDays, text: 'One calendar, meal plan, and shopping list' },
  { icon: Megaphone, text: 'A notice board the whole house can see' },
]

export default function AuthLayout({ children }) {
  return (
    <div className="auth">
      <aside className="auth-aside">
        <div className="auth-brand">
          <span className="brand-mark">
            <BrandMark />
          </span>
          Family Command Center
        </div>

        <div className="auth-pitch">
          <h2>The household, organized in one place.</h2>
          <p>Missions, rewards, the family calendar, and dinner plans, shared by everyone at home.</p>
          <ul className="auth-features">
            {FEATURES.map(({ icon: Icon, text }) => (
              <li key={text}>
                <Icon aria-hidden="true" />
                {text}
              </li>
            ))}
          </ul>
        </div>

        <p className="auth-aside-foot">
          Kids don&apos;t need an email: a parent creates their account, or they join with the
          household&apos;s invite code.
        </p>
      </aside>

      <main className="auth-main">
        {/* Before anyone has an account there is no header to put this
            in, and a sign-in screen is the first thing a new household
            sees -- so the choice is available from the very first
            screen rather than only after the first PIN. */}
        <div className="auth-corner">
          <ThemeToggle />
        </div>

        <div className="auth-form-wrap">{children}</div>
      </main>
    </div>
  )
}
