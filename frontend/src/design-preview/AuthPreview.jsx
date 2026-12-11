/*
 * Signed-out screen previews (static): login, register, create or join a
 * household. Field names match the API (username, password, first_name,
 * email; household name; invite code). Forms do nothing when submitted --
 * the visual structure is the point. Build the real pages in src/pages/.
 */
import { House, KeyRound, LogIn, UserPlus } from 'lucide-react'

import AuthLayout from '../layouts/AuthLayout.jsx'

const COLORS = ['blue', 'green', 'teal', 'orange', 'red', 'pink', 'purple', 'yellow']

export function LoginPreview() {
  return (
    <AuthLayout>
      <h1 className="auth-title">Welcome back</h1>
      <p className="auth-sub">Sign in to see today&apos;s missions and plans.</p>

      <form className="form" onSubmit={(e) => e.preventDefault()}>
        <div className="field">
          <label className="field-label" htmlFor="login-username">Username</label>
          <input className="input" id="login-username" autoComplete="username" defaultValue="maya" />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="login-password">Password</label>
          <input className="input" id="login-password" type="password" autoComplete="current-password" />
          <p className="field-hint">Forgot it? A parent can reset it for you.</p>
        </div>
        <button className="btn btn-primary btn-lg btn-block" type="submit">
          <LogIn /> Sign in
        </button>
      </form>

      <p className="auth-switch">
        New here? <a className="link" href="/preview/register.html">Create an account</a>
      </p>
    </AuthLayout>
  )
}

export function RegisterPreview() {
  return (
    <AuthLayout>
      <ol className="steps">
        <li aria-current="step">Your account</li>
        <li>Your household</li>
      </ol>
      <h1 className="auth-title">Create your account</h1>
      <p className="auth-sub">Parents usually start here. Kids&apos; accounts can be added later.</p>

      <form className="form" onSubmit={(e) => e.preventDefault()}>
        <div className="form-row">
          <div className="field">
            <label className="field-label" htmlFor="reg-first">First name</label>
            <input className="input" id="reg-first" autoComplete="given-name" defaultValue="Dana" />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="reg-last">
              Last name <span className="optional">optional</span>
            </label>
            <input className="input" id="reg-last" autoComplete="family-name" defaultValue="Rivera" />
          </div>
        </div>
        <div className="field">
          <label className="field-label" htmlFor="reg-username">Username</label>
          <input
            className="input"
            id="reg-username"
            autoComplete="username"
            defaultValue="dana"
            aria-invalid="true"
            aria-describedby="reg-username-error"
          />
          <p className="field-error" id="reg-username-error">That username is taken. Try another.</p>
        </div>
        <div className="field">
          <label className="field-label" htmlFor="reg-email">
            Email <span className="optional">optional</span>
          </label>
          <input className="input" id="reg-email" type="email" autoComplete="email" />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="reg-password">Password</label>
          <input className="input" id="reg-password" type="password" autoComplete="new-password" aria-describedby="reg-password-hint" />
          <p className="field-hint" id="reg-password-hint">At least 8 characters, not just numbers.</p>
        </div>
        <button className="btn btn-primary btn-lg btn-block" type="submit">
          <UserPlus /> Create account
        </button>
      </form>

      <p className="auth-switch">
        Already have an account? <a className="link" href="/preview/login.html">Sign in</a>
      </p>
    </AuthLayout>
  )
}

export function OnboardingPreview() {
  return (
    <AuthLayout>
      <ol className="steps">
        <li data-state="done">Your account</li>
        <li aria-current="step">Your household</li>
      </ol>
      <h1 className="auth-title">Set up your household</h1>
      <p className="auth-sub">Start a new one, or join your family&apos;s with the code a parent shares.</p>

      <form className="form" onSubmit={(e) => e.preventDefault()}>
        <fieldset className="choices">
          <legend className="sr-only">How do you want to start?</legend>
          <label className="choice">
            <input type="radio" name="start" value="create" />
            <span className="icon-tile tone-missions"><House /></span>
            <span className="choice-text">
              <span className="choice-title">Create a household</span>
              <span className="choice-desc">You&apos;ll be its first parent and can add everyone else.</span>
            </span>
          </label>
          <label className="choice">
            <input type="radio" name="start" value="join" defaultChecked />
            <span className="icon-tile tone-rewards"><KeyRound /></span>
            <span className="choice-text">
              <span className="choice-title">Join with an invite code</span>
              <span className="choice-desc">Find it in a parent&apos;s household settings.</span>
            </span>
          </label>
        </fieldset>

        <div className="field">
          <label className="field-label" htmlFor="join-code">Invite code</label>
          <input
            className="input code-input"
            id="join-code"
            placeholder="FCC-XXXX"
            defaultValue="FCC-7K2P"
            autoComplete="off"
            spellCheck="false"
          />
        </div>

        <fieldset className="color-picker">
          <legend className="field-label">Pick your color</legend>
          {COLORS.map((c) => (
            <label key={c}>
              <input type="radio" name="color" value={c} className="sr-only" defaultChecked={c === 'blue'} />
              <span className="avatar" data-color={c} aria-hidden="true">DR</span>
              <span className="sr-only">{c}</span>
            </label>
          ))}
        </fieldset>

        <button className="btn btn-primary btn-lg btn-block" type="submit">
          Join household
        </button>
      </form>
    </AuthLayout>
  )
}
