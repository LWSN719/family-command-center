/*
 * Wall display preview -- the kitchen-tablet / TV view (static).
 *
 * Shows the .display layout from src/styles/display.css in its dark
 * evening theme (data-theme="dark"). Remove that attribute to see the
 * daytime version. Every value is sample content.
 */
import {
  CalendarDays,
  Check,
  CloudRain,
  CloudSnow,
  CloudSun,
  CookingPot,
  Flag,
  MapPin,
  Megaphone,
  PartyPopper,
  Sun,
} from 'lucide-react'

import BrandMark from '../components/BrandMark.jsx'
import { agenda, household, members, todayByMember } from './sampleData.js'

export default function DisplayPreview() {
  return (
    <div className="display" data-theme="dark">
      <header className="display-header">
        <div className="display-clock">
          <time className="display-time">
            3:42<span>PM</span>
          </time>
          <p className="display-date">Thursday, December 11</p>
        </div>

        <div className="display-weather">
          <div className="weather">
            <CloudSun className="weather-icon" aria-hidden="true" />
            <div>
              <p className="weather-temp">41°</p>
              <p className="weather-label">Partly cloudy · H 47° L 29°</p>
            </div>
          </div>
          <ol className="forecast">
            <li className="forecast-day"><span>Fri</span><CloudRain /><span>44° <small>31°</small></span></li>
            <li className="forecast-day"><span>Sat</span><CloudSnow /><span>35° <small>22°</small></span></li>
            <li className="forecast-day"><span>Sun</span><Sun /><span>40° <small>24°</small></span></li>
          </ol>
        </div>

        <div className="display-brand">
          <span className="brand-mark">
            <BrandMark />
          </span>
          {household}
        </div>
      </header>

      <div className="display-grid">
        {/* Today's schedule */}
        <section className="display-panel tone-calendar">
          <header className="section-head">
            <h2 className="section-title">
              <CalendarDays /> Today
            </h2>
          </header>
          <ol className="agenda">
            {agenda.map((e, i) =>
              e.now ? (
                <li className="agenda-now" key={i} aria-label={`Now, ${e.now}`}>
                  <span>Now</span>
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
                    </p>
                  </div>
                </li>
              ),
            )}
          </ol>
        </section>

        {/* One column per child */}
        <section className="display-panel display-members" aria-label="Missions">
          {todayByMember.map((group) => {
            const left = group.missions.filter((m) => m.status !== 'approved')
            return (
              <div className="display-member" key={group.member.name}>
                <div className="display-member-head">
                  <span className="avatar avatar-lg" data-color={group.member.color} aria-hidden="true">
                    {group.member.initials}
                  </span>
                  <div className="member-text">
                    <span className="member-name">{group.member.name}</span>
                    <span className="member-meta">
                      <span className="level">Lv {group.member.level}</span> · {left.length} left today
                    </span>
                  </div>
                  <data className="xp" value={group.member.xp}>
                    {group.member.xp}
                  </data>
                </div>
                <progress className="meter meter-xp" value={group.member.into} max={group.member.next}>
                  {group.member.into} of {group.member.next}
                </progress>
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
                            {m.overdue ? `Overdue, ${m.due}` : m.due}
                          </span>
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
              </div>
            )
          })}
          <div className="display-member">
            <div className="display-member-head">
              <span className="avatar avatar-lg" data-color={members.dana.color} aria-hidden="true">
                {members.dana.initials}
              </span>
              <div className="member-text">
                <span className="member-name">Parents</span>
                <span className="member-meta">Dana and Chris</span>
              </div>
            </div>
            <div className="display-done">
              <PartyPopper aria-hidden="true" /> All caught up for today
            </div>
          </div>
        </section>

        {/* Household at a glance */}
        <aside className="display-side">
          <section className="display-panel panel-tinted tone-meals">
            <div className="meal-tonight">
              <span className="icon-tile icon-tile-lg tone-meals">
                <CookingPot />
              </span>
              <div>
                <p className="meal-tonight-label">Dinner tonight · 6:15</p>
                <p className="meal-tonight-name" style={{ fontSize: '1.375rem' }}>
                  Sheet-pan chicken fajitas
                </p>
                <p className="meal-cook">
                  <span className="avatar avatar-xs" data-color={members.chris.color} aria-hidden="true">
                    {members.chris.initials}
                  </span>
                  Chris is cooking
                </p>
              </div>
            </div>
          </section>

          <section className="display-panel tone-board">
            <header className="section-head">
              <h2 className="section-title">
                <Megaphone /> Notice board
              </h2>
            </header>
            <article className="note" data-color="yellow" data-pinned="true">
              <h3 className="note-title" style={{ fontSize: '1.125rem' }}>Grandma visits Saturday</h3>
              <p className="note-body">She lands at 11. Please tidy the guest room by Friday night.</p>
            </article>
          </section>

          <section className="display-panel">
            <p className="holiday-next" style={{ fontSize: '1rem' }}>
              <Flag /> <strong>Christmas Day</strong> in 14 days
            </p>
          </section>
        </aside>
      </div>
    </div>
  )
}
