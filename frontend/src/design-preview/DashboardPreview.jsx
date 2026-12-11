/*
 * Dashboard preview -- a static picture of the parent's home screen.
 *
 * Shows how the shell, sections, panels and feature styles compose into a
 * real page. Every value is hard-coded sample content; buttons do nothing.
 * Use it as a visual reference while you build the real Dashboard page.
 */
import {
  Check,
  Clock,
  CloudRain,
  CloudSnow,
  CloudSun,
  CookingPot,
  Flag,
  History,
  ListChecks,
  MapPin,
  Megaphone,
  MessageSquare,
  Plus,
  ShoppingCart,
  Sun,
  Users,
  X,
  CalendarDays,
  Gift,
  Bell,
} from 'lucide-react'

import AppShell from '../layouts/AppShell.jsx'
import { ICONS } from './icons.js'
import {
  activity,
  agenda,
  household,
  members,
  pendingReview,
  redemptions,
  shopping,
  todayByMember,
} from './sampleData.js'

const STATUS_LABEL = {
  assigned: 'To do',
  pending_approval: 'Waiting for review',
  approved: 'Approved',
  rejected: 'Try again',
  expired: 'Expired',
  pending: 'Pending',
  fulfilled: 'Fulfilled',
  denied: 'Denied',
}

function Avatar({ member, size = '' }) {
  return (
    <span className={`avatar ${size}`} data-color={member.color} aria-hidden="true">
      {member.initials}
    </span>
  )
}

export default function DashboardPreview() {
  return (
    <AppShell
      current="dashboard"
      household={household}
      member={{ ...members.dana, meta: 'Parent' }}
      counts={{ missions: 2, rewards: 1 }}
      today="Thursday, December 11"
      topbarActions={
        <>
          <button className="btn btn-ghost btn-icon" aria-label="Notifications">
            <Bell />
          </button>
          <button className="btn btn-primary btn-sm">
            <Plus /> New mission
          </button>
        </>
      }
    >
      <header className="page-header">
        <div>
          <h1 className="page-title">Good afternoon, Dana</h1>
          <p className="page-subtitle">Two missions are waiting for your review.</p>
        </div>
        <div className="page-actions">
          <button className="btn btn-secondary">
            <Megaphone /> Post a note
          </button>
        </div>
      </header>

      <div className="stack">
        <div className="announcement">
          <span className="icon-tile tone-board">
            <Megaphone />
          </span>
          <div className="announcement-main">
            <p className="announcement-title">Grandma visits Saturday</p>
            <p className="announcement-text">
              She lands at 11. Please tidy the guest room by Friday night.
            </p>
          </div>
          <span className="announcement-meta">Dana · 2h ago</span>
        </div>

        <div className="layout-split">
          {/* ---------------- Main column ---------------- */}
          <div className="stack">
            <section className="section tone-missions">
              <header className="section-head">
                <h2 className="section-title">
                  <ListChecks /> Needs your review
                </h2>
                <span className="section-meta">2 waiting</span>
              </header>
              <ul className="mission-list">
                {pendingReview.map((m) => (
                  <li className="mission" data-status={m.status} key={m.id}>
                    <span className="mission-check" aria-hidden="true">
                      <Check />
                    </span>
                    <div className="mission-main">
                      <p className="mission-title">{m.title}</p>
                      <p className="mission-desc">{m.description}</p>
                      <div className="mission-meta">
                        <span className="member">
                          <Avatar member={m.member} size="avatar-xs" />
                          {m.member.name}
                        </span>
                        <span className="mission-due">
                          <Clock /> {m.completed}
                        </span>
                        <span className="chip">{m.tag}</span>
                      </div>
                      <div className="mission-actions">
                        <button className="btn btn-primary btn-sm">
                          <Check /> Approve
                        </button>
                        <button className="btn btn-danger btn-sm">
                          <X /> Send back
                        </button>
                      </div>
                    </div>
                    <div className="mission-end">
                      <data className="xp" value={m.xp}>
                        {m.xp}
                      </data>
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section className="section tone-missions">
              <header className="section-head">
                <h2 className="section-title">
                  <ListChecks /> Today&apos;s missions
                </h2>
                <span className="section-meta">3 of 7 done</span>
                <div className="section-actions">
                  <a className="btn btn-ghost btn-sm" href="/missions">
                    View all
                  </a>
                </div>
              </header>
              <div className="layout-columns" style={{ '--col-min': '20rem' }}>
                {todayByMember.map((group) => (
                  <div className="mission-group" key={group.member.name}>
                    <div className="mission-group-head">
                      <span className="member">
                        <Avatar member={group.member} size="avatar-sm" />
                        <span className="member-name">{group.member.name}</span>
                      </span>
                      <span className="section-meta" style={{ padding: 0, marginLeft: 'auto' }}>
                        {group.done} of {group.total}
                      </span>
                      <progress
                        className="meter meter-sm tone-missions"
                        value={group.done}
                        max={group.total}
                        style={{ marginLeft: 0 }}
                      >
                        {group.done} of {group.total}
                      </progress>
                    </div>
                    <ul className="mission-list">
                      {group.missions.map((m) => (
                        <li
                          className="mission"
                          data-status={m.status}
                          data-overdue={m.overdue ? 'true' : undefined}
                          key={m.id}
                        >
                          <span className="mission-check" aria-hidden="true">
                            <Check />
                          </span>
                          <div className="mission-main">
                            <p className="mission-title">{m.title}</p>
                            <div className="mission-meta" style={{ marginTop: '0.25rem' }}>
                              <span className="mission-due">
                                <Clock /> {m.overdue ? `Overdue, ${m.due}` : m.due}
                              </span>
                              {m.status !== 'assigned' ? (
                                <span className="status" data-status={m.status}>
                                  {STATUS_LABEL[m.status]}
                                </span>
                              ) : null}
                            </div>
                            {m.note ? (
                              <p className="mission-note">
                                <MessageSquare /> {m.note}
                              </p>
                            ) : null}
                          </div>
                          <div className="mission-end">
                            <data className="xp" value={m.xp}>
                              {m.xp}
                            </data>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>

            <div className="layout-columns" style={{ '--col-min': '20rem' }}>
              <section className="panel tone-rewards">
                <header className="section-head">
                  <h2 className="section-title">
                    <Gift /> Reward requests
                  </h2>
                </header>
                <ul className="row-list">
                  {redemptions.map((r) => {
                    const Icon = ICONS[r.icon]
                    return (
                      <li className="row" key={r.id}>
                        <span className="icon-tile icon-tile-sm tone-rewards">
                          <Icon />
                        </span>
                        <div className="row-main">
                          <p className="row-title">{r.reward}</p>
                          <p className="row-meta">
                            {r.member.name} · <data className="xp" value={r.xp}>{r.xp}</data> · {r.when}
                          </p>
                        </div>
                        <div className="row-end">
                          {r.status === 'pending' ? (
                            <button className="btn btn-secondary btn-sm">Review</button>
                          ) : (
                            <span className="status" data-status={r.status}>
                              {STATUS_LABEL[r.status]}
                            </span>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </section>

              <section className="panel tone-activity">
                <header className="section-head">
                  <h2 className="section-title">
                    <History /> Recent activity
                  </h2>
                </header>
                <div className="panel-body" style={{ paddingBlock: '0.5rem' }}>
                  <ol className="activity">
                    {activity.map((a, i) => {
                      const Icon = ICONS[a.icon]
                      return (
                        <li className="activity-item" data-kind={a.kind} key={i}>
                          <span className="activity-icon">
                            <Icon />
                          </span>
                          <p className="activity-text">
                            <strong>{a.who}</strong> {a.text} <strong>{a.what}</strong>
                          </p>
                          {a.delta ? (
                            <data className="xp-delta" data-sign={a.sign}>
                              {a.delta}
                            </data>
                          ) : null}
                          <time className="activity-time">{a.time}</time>
                        </li>
                      )
                    })}
                  </ol>
                </div>
              </section>
            </div>
          </div>

          {/* ---------------- Side column ---------------- */}
          <div className="stack">
            <section className="panel">
              <div className="panel-body">
                <div className="weather">
                  <CloudSun className="weather-icon" aria-hidden="true" />
                  <div>
                    <p className="weather-temp">41°</p>
                    <p className="weather-label">Partly cloudy · Denver</p>
                  </div>
                  <p className="weather-range">
                    H 47°
                    <br />L 29°
                  </p>
                </div>
                <hr style={{ marginBlock: '0.875rem' }} />
                <ol className="forecast">
                  <li className="forecast-day"><span>Fri</span><CloudRain /><span>44° <small>31°</small></span></li>
                  <li className="forecast-day"><span>Sat</span><CloudSnow /><span>35° <small>22°</small></span></li>
                  <li className="forecast-day"><span>Sun</span><Sun /><span>40° <small>24°</small></span></li>
                  <li className="forecast-day"><span>Mon</span><CloudSun /><span>46° <small>28°</small></span></li>
                </ol>
              </div>
              <div className="panel-footer">
                <p className="holiday-next">
                  <Flag /> <strong>Christmas Day</strong> in 14 days
                </p>
              </div>
            </section>

            <section className="section tone-calendar">
              <header className="section-head">
                <h2 className="section-title">
                  <CalendarDays /> Today
                </h2>
                <div className="section-actions">
                  <a className="btn btn-ghost btn-sm" href="/calendar">
                    Week
                  </a>
                </div>
              </header>
              <ol className="agenda">
                {agenda.map((e, i) =>
                  e.now ? (
                    <li className="agenda-now" key={i} aria-label={`Now, ${e.now}`}>
                      <span>{e.now}</span>
                    </li>
                  ) : (
                    <li
                      className="agenda-item"
                      data-past={e.past ? 'true' : undefined}
                      style={{ '--event-color': e.color }}
                      key={i}
                    >
                      <time className="agenda-time">
                        {e.time} <span>{e.ampm}</span>
                      </time>
                      <div className="agenda-body">
                        <p className="agenda-title">{e.title}</p>
                        <p className="agenda-meta">
                          <span>
                            <MapPin />
                            {e.meta}
                          </span>
                          {e.who ? (
                            <span className="avatar-stack">
                              {e.who.map((m) => (
                                <Avatar member={m} size="avatar-xs" key={m.name} />
                              ))}
                            </span>
                          ) : null}
                        </p>
                      </div>
                    </li>
                  ),
                )}
              </ol>
            </section>

            <section className="panel panel-tinted tone-meals">
              <div className="panel-body meal-tonight">
                <span className="icon-tile tone-meals" style={{ background: 'var(--color-surface)' }}>
                  <CookingPot />
                </span>
                <div>
                  <p className="meal-tonight-label">Dinner tonight</p>
                  <p className="meal-tonight-name">Sheet-pan chicken fajitas</p>
                  <p className="meal-cook">
                    <Avatar member={members.chris} size="avatar-xs" /> Chris is cooking
                  </p>
                </div>
              </div>
            </section>

            <section className="panel tone-lists">
              <header className="section-head">
                <h2 className="section-title">
                  <ShoppingCart /> Groceries
                </h2>
                <span className="section-meta">1 of 4</span>
              </header>
              <ul className="checklist">
                {shopping.map((item) => (
                  <li className="check-item" data-done={item.done} key={item.text}>
                    <label className="check-item-label">
                      <input type="checkbox" defaultChecked={item.done} />
                      <span className="check-item-text">{item.text}</span>
                    </label>
                    <span className="check-item-meta">{item.by}</span>
                  </li>
                ))}
              </ul>
              <div className="checklist-add">
                <Plus aria-hidden="true" />
                <input className="input" placeholder="Add an item" aria-label="Add an item" />
              </div>
            </section>

            <section className="panel tone-neutral">
              <header className="section-head">
                <h2 className="section-title">
                  <Users /> Family
                </h2>
              </header>
              <ul className="row-list">
                {[members.maya, members.leo].map((m) => (
                  <li className="row" key={m.name}>
                    <Avatar member={m} />
                    <div className="row-main">
                      <div className="meter-label" style={{ marginBottom: '0.3rem' }}>
                        <strong>
                          {m.name} <span className="level">Lv {m.level}</span>
                        </strong>
                        <data className="xp" value={m.xp}>{m.xp}</data>
                      </div>
                      <progress className="meter meter-sm meter-xp" value={m.into} max={m.next}>
                        {m.into} of {m.next}
                      </progress>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </div>
    </AppShell>
  )
}
