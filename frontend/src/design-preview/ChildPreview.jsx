/*
 * Child dashboard preview -- what Maya (11) sees when she signs in (static).
 *
 * Same system as the parent view, tuned for a child: her own wallet up
 * front, missions she can check off herself, rewards she is close to, and
 * the next badge to aim for. Encouraging copy, no cartoon styling. Children
 * only see their own progress (see "Permissions and scoping" in
 * docs/api-endpoints.md), so there is no family XP list here.
 */
import {
  CalendarDays,
  Check,
  Clock,
  CookingPot,
  Gift,
  Hand,
  ListChecks,
  MapPin,
  Megaphone,
  MessageSquare,
  Pin,
  Recycle,
  Trophy,
} from 'lucide-react'

import AppShell from '../layouts/AppShell.jsx'
import { ICONS } from './icons.js'
import { household, members, rewards } from './sampleData.js'

const maya = members.maya

const MY_MISSIONS = [
  { id: 2, title: 'Practice piano, 20 minutes', xp: 20, status: 'assigned', due: 'Today, 6:00 PM' },
  {
    id: 3,
    title: 'Fold and put away laundry',
    xp: 30,
    status: 'rejected',
    due: 'Today, 4:00 PM',
    note: 'Dad: The towels are still in the basket. Almost there!',
  },
  { id: 42, title: 'Take out the recycling', xp: 25, status: 'pending_approval', due: 'Done at 3:12 PM' },
  { id: 1, title: 'Unload the dishwasher', xp: 15, status: 'approved', due: 'Approved by Mom' },
]

const UP_FOR_GRABS = [
  { id: 50, title: 'Wash the car with Dad', xp: 40, due: 'Saturday' },
  { id: 51, title: 'Sweep the back porch', xp: 15, due: 'This week' },
]

const STATUS_LABEL = {
  pending_approval: 'Waiting for a parent',
  approved: 'Approved',
  rejected: 'Try again',
}

export default function ChildPreview() {
  return (
    <AppShell
      current="dashboard"
      household={household}
      member={{ ...maya, meta: `Level ${maya.level} · ${maya.xp} XP` }}
      today="Thursday, December 11"
    >
      <header className="page-header">
        <div>
          <h1 className="page-title">Hi Maya</h1>
          <p className="page-subtitle">Two missions left today. Finish them both and you&apos;ll reach Level 5.</p>
        </div>
      </header>

      <div className="stack">
        <section className="wallet">
          <div>
            <p className="wallet-label">You can spend</p>
            <data className="xp xp-lg" value={maya.xp}>{maya.xp}</data>
            <p className="wallet-sub">480 earned all time</p>
          </div>
          <div>
            <div className="meter-label">
              <span className="level">Lv {maya.level}</span>
              <span>{maya.next - maya.into} XP to Level {maya.level + 1}</span>
            </div>
            <progress className="meter meter-lg meter-xp" value={maya.into} max={maya.next}>
              {maya.into} of {maya.next}
            </progress>
          </div>
        </section>

        <div className="layout-split">
          {/* ---------------- Main column ---------------- */}
          <div className="stack">
            <section className="section tone-missions">
              <nav className="tabs tone-missions" aria-label="My missions">
                <a href="#today" aria-current="page">
                  <ListChecks /> Today <span className="tab-count">4</span>
                </a>
                <a href="#week">This week</a>
                <a href="#grabs">
                  Up for grabs <span className="tab-count">2</span>
                </a>
              </nav>
              <ul className="mission-list">
                {MY_MISSIONS.map((m) => (
                  <li className="mission" data-status={m.status} key={m.id}>
                    {m.status === 'assigned' || m.status === 'rejected' ? (
                      <button className="mission-check" type="button" aria-label={`Mark "${m.title}" done`}>
                        <Check />
                      </button>
                    ) : (
                      <span className="mission-check" aria-hidden="true"><Check /></span>
                    )}
                    <div className="mission-main">
                      <p className="mission-title">{m.title}</p>
                      <div className="mission-meta" style={{ marginTop: '0.25rem' }}>
                        <span className="mission-due"><Clock /> {m.due}</span>
                        {STATUS_LABEL[m.status] ? (
                          <span className="status" data-status={m.status}>{STATUS_LABEL[m.status]}</span>
                        ) : null}
                      </div>
                      {m.note ? (
                        <p className="mission-note"><MessageSquare /> {m.note}</p>
                      ) : null}
                    </div>
                    <div className="mission-end">
                      <data className="xp" value={m.xp}>{m.xp}</data>
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section className="section tone-missions" id="grabs">
              <header className="section-head">
                <h2 className="section-title"><Hand /> Up for grabs</h2>
                <span className="section-meta">Anyone can take these</span>
              </header>
              <ul className="mission-list">
                {UP_FOR_GRABS.map((m) => (
                  <li className="mission" data-status="assigned" key={m.id}>
                    <span className="mission-check" aria-hidden="true" style={{ borderStyle: 'dotted' }} />
                    <div className="mission-main">
                      <p className="mission-title">{m.title}</p>
                      <div className="mission-meta" style={{ marginTop: '0.25rem' }}>
                        <span className="mission-due"><Clock /> {m.due}</span>
                      </div>
                    </div>
                    <div className="mission-end" style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <data className="xp" value={m.xp}>{m.xp}</data>
                      <button className="btn btn-secondary btn-sm" type="button">Take it</button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section className="section tone-rewards">
              <header className="section-head">
                <h2 className="section-title"><Gift /> Rewards you can get</h2>
                <div className="section-actions">
                  <a className="btn btn-ghost btn-sm" href="/rewards">All rewards</a>
                </div>
              </header>
              <div className="reward-grid">
                {rewards.slice(0, 3).map((r) => {
                  const Icon = ICONS[r.icon]
                  return (
                    <article className="reward" data-affordable={r.affordable} data-available={r.available} key={r.id}>
                      <div className="reward-top">
                        <span className="icon-tile icon-tile-lg"><Icon /></span>
                        {r.stock ? <span className="reward-stock">{r.stock} left</span> : null}
                      </div>
                      <h3 className="reward-name">{r.name}</h3>
                      <p className="reward-desc">{r.description}</p>
                      <div className="reward-foot">
                        <span className="price-tag"><data className="xp" value={r.xp}>{r.xp}</data></span>
                        <button className="btn btn-accent btn-sm" type="button" disabled={!r.affordable}>
                          Redeem
                        </button>
                      </div>
                      {r.shortfall ? <p className="reward-shortfall">{r.shortfall} more XP to go</p> : null}
                    </article>
                  )
                })}
              </div>
            </section>
          </div>

          {/* ---------------- Side column ---------------- */}
          <div className="stack">
            <section className="panel tone-achievements">
              <header className="section-head">
                <h2 className="section-title"><Trophy /> Next badge</h2>
              </header>
              <div className="panel-body">
                <div className="achievement" data-tier="silver" data-earned="false">
                  <span className="medal"><Recycle /></span>
                  <span className="tier" data-tier="silver">Silver</span>
                  <p className="achievement-name">Recycling Champion</p>
                  <p className="achievement-desc">3 more recycling missions to earn it.</p>
                  <progress className="meter meter-sm" value="7" max="10">7 of 10</progress>
                  <p className="achievement-progress">7 of 10</p>
                </div>
              </div>
            </section>

            <section className="section tone-calendar">
              <header className="section-head">
                <h2 className="section-title"><CalendarDays /> Your day</h2>
              </header>
              <ol className="agenda">
                <li className="agenda-item" data-past="true" style={{ '--event-color': '#5e9a83' }}>
                  <time className="agenda-time">7:30 <span>AM</span></time>
                  <div className="agenda-body"><p className="agenda-title">School</p></div>
                </li>
                <li className="agenda-now" aria-label="Now, 3:42 PM"><span>3:42 PM</span></li>
                <li className="agenda-item" style={{ '--event-color': '#367593' }}>
                  <time className="agenda-time">4:00 <span>PM</span></time>
                  <div className="agenda-body">
                    <p className="agenda-title">Soccer practice</p>
                    <p className="agenda-meta"><span><MapPin />Civic Field · bring the blue kit</span></p>
                  </div>
                </li>
                <li className="agenda-item" style={{ '--event-color': '#76892f' }}>
                  <time className="agenda-time">6:15 <span>PM</span></time>
                  <div className="agenda-body"><p className="agenda-title">Family dinner</p></div>
                </li>
              </ol>
            </section>

            <section className="panel panel-tinted tone-meals">
              <div className="panel-body meal-tonight">
                <span className="icon-tile tone-meals" style={{ background: 'var(--color-surface)' }}><CookingPot /></span>
                <div>
                  <p className="meal-tonight-label">Dinner tonight</p>
                  <p className="meal-tonight-name">Sheet-pan chicken fajitas</p>
                </div>
              </div>
            </section>

            <section className="section tone-board">
              <header className="section-head">
                <h2 className="section-title"><Megaphone /> Notice board</h2>
              </header>
              <article className="note" data-color="yellow" data-pinned="true">
                <header className="note-head">
                  <h3 className="note-title">Grandma visits Saturday</h3>
                  <Pin className="note-pin" aria-label="Pinned" />
                </header>
                <p className="note-body">Please tidy your room by Friday night.</p>
                <footer className="note-foot">
                  <span className="member">
                    <span className="avatar avatar-xs" data-color={members.dana.color} aria-hidden="true">
                      {members.dana.initials}
                    </span>
                    Mom
                  </span>
                  <time>2h ago</time>
                </footer>
              </article>
            </section>
          </div>
        </div>
      </div>
    </AppShell>
  )
}
