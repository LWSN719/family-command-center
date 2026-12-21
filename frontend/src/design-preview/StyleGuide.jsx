/*
 * Style guide -- every token and component class on one page (static).
 *
 * Open http://localhost:5173/preview/ while the dev server runs. Copy the
 * markup you need into your own components; the class names are the API.
 * Layout of this page itself mixes component classes with Tailwind
 * utilities, which is exactly how you can work in your own pages.
 */
import {
  CalendarDays,
  Check,
  Clock,
  Flag,
  Gift,
  Info,
  ListChecks,
  MessageSquare,
  Megaphone,
  Pencil,
  Pin,
  Plus,
  Search,
  Trash2,
  TriangleAlert,
  Trophy,
  X,
  CookingPot,
  Copy,
  Inbox,
  PanelTop,
  Palette,
  Type,
} from 'lucide-react'

import { ICONS } from './icons.js'
import { achievements, ledger, meals, members, notes, rewards, week } from './sampleData.js'

const PALETTES = ['ash', 'pine', 'amber', 'clay', 'sky', 'sage', 'lilac']
const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900]
const SEMANTIC = ['canvas', 'surface', 'sunken', 'raised', 'line', 'line-strong', 'ink', 'ink-muted', 'ink-subtle', 'primary', 'focus', 'danger', 'sidebar']
const FEATURES = [
  ['missions', 'Missions', 'amber'],
  ['rewards', 'Rewards and XP', 'amber'],
  ['achievements', 'Achievements', 'lilac'],
  ['calendar', 'Calendar', 'lilac'],
  ['board', 'Notice board', 'clay'],
  ['meals', 'Meals', 'sage'],
  ['lists', 'Shopping lists', 'sage'],
  ['weather', 'Weather', 'sky'],
]
const MISSION_STATES = [
  ['assigned', 'To do', 'Water the plants'],
  ['pending_approval', 'Waiting for review', 'Take out the recycling'],
  ['approved', 'Approved', 'Unload the dishwasher'],
  ['rejected', 'Try again', 'Fold the laundry'],
  ['expired', 'Expired', 'Rake the leaves'],
]
const SLOTS = ['breakfast', 'lunch', 'dinner', 'snack']

function Block({ id, title, icon: Icon, tone = 'tone-neutral', children, note }) {
  return (
    <section className={`section ${tone}`} id={id}>
      <header className="section-head">
        <h2 className="section-title">
          <Icon /> {title}
        </h2>
        {note ? <span className="section-meta">{note}</span> : null}
      </header>
      {children}
    </section>
  )
}

function Label({ children }) {
  return <p className="mb-2 text-xs font-semibold tracking-wide text-ink-muted uppercase">{children}</p>
}

export default function StyleGuide() {
  return (
    <main className="page" style={{ paddingBottom: '4rem' }}>
      <header className="page-header">
        <div>
          <p className="page-eyebrow">Family Command Center</p>
          <h1 className="page-title">Design system</h1>
          <p className="page-subtitle">
            Tokens in <code>src/styles/tokens.css</code>, guide in <code>src/styles/README.md</code>.
          </p>
        </div>
        <div className="page-actions">
          <a className="btn btn-secondary" href="/preview/dashboard.html">Dashboard preview</a>
          <a className="btn btn-secondary" href="/preview/child.html">Child dashboard</a>
          <a className="btn btn-secondary" href="/preview/login.html">Sign-in screens</a>
          <a className="btn btn-secondary" href="/preview/display.html">Wall display preview</a>
        </div>
      </header>

      <div className="stack" style={{ gap: '2.5rem' }}>
        {/* ------------------------------------------------ Color */}
        <Block id="color" title="Color" icon={Palette}>
          <div className="stack" style={{ gap: '1rem' }}>
            {PALETTES.map((p) => (
              <div key={p}>
                <Label>{p}</Label>
                <div className="grid grid-cols-5 gap-1 sm:grid-cols-10">
                  {STEPS.map((s) => (
                    <div key={s}>
                      <div
                        className="h-10 rounded-sm border border-line"
                        style={{ background: `var(--color-${p}-${s})` }}
                      />
                      <p className="mt-1 text-xs text-ink-muted num">{s}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            <div>
              <Label>Semantic (switch in dark mode)</Label>
              <div className="layout-columns" style={{ '--col-min': '9rem', gap: '0.5rem' }}>
                {SEMANTIC.map((n) => (
                  <div key={n} className="flex items-center gap-2">
                    <span
                      className="size-8 shrink-0 rounded-sm border border-line-strong"
                      style={{ background: `var(--color-${n})` }}
                    />
                    <code className="text-xs">{n}</code>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <Label>Feature tones</Label>
              <div className="flex flex-wrap gap-2">
                {FEATURES.map(([id, label, palette]) => (
                  <span className={`chip tone-${id}`} key={id}>
                    tone-{id} · {label} ({palette})
                  </span>
                ))}
              </div>
            </div>
          </div>
        </Block>

        {/* ------------------------------------------------ Type */}
        <Block id="type" title="Typography" icon={Type} note="Bricolage Grotesque + Figtree">
          <div className="stack" style={{ gap: '0.75rem' }}>
            <h1>Page title, h1 · 24px</h1>
            <h2>Section title, h2 · 18px</h2>
            <h3>Item title, h3 · 16px</h3>
            <p>
              Body text is Figtree at 16px with a 1.5 line height, chosen to stay readable for a
              seven-year-old and a parent glancing at a phone. <a href="#type">Links in text</a> are
              underlined.
            </p>
            <p className="text-sm text-ink-muted">Secondary text uses ink-muted at 14px.</p>
            <p className="num font-display text-3xl font-semibold">3:42 · 230 · 1,024</p>
          </div>
        </Block>

        {/* ------------------------------------------------ Buttons */}
        <Block id="buttons" title="Buttons" icon={Plus}>
          <div className="stack" style={{ gap: '1rem' }}>
            <div className="btn-row">
              <button className="btn btn-primary"><Plus /> New mission</button>
              <button className="btn btn-secondary">Secondary</button>
              <button className="btn btn-ghost">Ghost</button>
              <button className="btn btn-accent"><Gift /> Redeem</button>
              <button className="btn btn-danger"><Trash2 /> Delete</button>
              <button className="btn btn-primary" disabled>Disabled</button>
            </div>
            <div className="btn-row items-center">
              <button className="btn btn-primary btn-sm">Small</button>
              <button className="btn btn-primary">Default</button>
              <button className="btn btn-primary btn-lg">Large</button>
              <button className="btn btn-secondary btn-icon" aria-label="Edit"><Pencil /></button>
              <button className="btn btn-ghost btn-icon btn-sm" aria-label="Close"><X /></button>
            </div>
            <div className="segmented" role="group" aria-label="Range">
              <button aria-pressed="true">Today</button>
              <button aria-pressed="false">Week</button>
              <button aria-pressed="false">Month</button>
            </div>
          </div>
        </Block>

        {/* ------------------------------------------------ Tabs */}
        <Block id="tabs" title="Tabs, invite codes, color picker" icon={PanelTop}>
          <div className="stack" style={{ gap: '1.25rem' }}>
            <nav className="tabs tone-missions max-w-2xl" aria-label="Missions">
              <a href="#tabs" aria-current="page">Today <span className="tab-count">4</span></a>
              <a href="#tabs">This week</a>
              <a href="#tabs">Up for grabs <span className="tab-count">2</span></a>
              <a href="#tabs">Needs review</a>
            </nav>
            <div>
              <Label>Invite code (household settings)</Label>
              <div className="code-display">
                <code>FCC-7K2P</code>
                <button className="btn btn-ghost btn-icon btn-sm" type="button" aria-label="Copy code"><Copy /></button>
              </div>
            </div>
            <fieldset className="color-picker">
              <legend className="field-label">Your color</legend>
              {['blue', 'green', 'teal', 'orange', 'red', 'pink', 'purple', 'yellow'].map((c) => (
                <label key={c}>
                  <input type="radio" name="sg-color" value={c} className="sr-only" defaultChecked={c === 'green'} />
                  <span className="avatar" data-color={c} aria-hidden="true">MR</span>
                  <span className="sr-only">{c}</span>
                </label>
              ))}
            </fieldset>
          </div>
        </Block>

        {/* ------------------------------------------------ Forms */}
        <Block id="forms" title="Forms" icon={Pencil}>
          <form className="form max-w-2xl" onSubmit={(e) => e.preventDefault()}>
            <div className="form-row">
              <div className="field">
                <label className="field-label" htmlFor="sg-title">Mission title</label>
                <input className="input" id="sg-title" defaultValue="Take out the recycling" />
                <p className="field-hint">Short and specific works best.</p>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="sg-who">Assign to</label>
                <select className="input" id="sg-who" defaultValue="maya">
                  <option value="maya">Maya</option>
                  <option value="leo">Leo</option>
                  <option value="">Anyone (claimable)</option>
                </select>
              </div>
            </div>
            <div className="form-row">
              <div className="field">
                <label className="field-label" htmlFor="sg-xp">XP value</label>
                <input className="input" id="sg-xp" defaultValue="-5" aria-invalid="true" aria-describedby="sg-xp-err" />
                <p className="field-error" id="sg-xp-err"><TriangleAlert /> XP must be a positive number.</p>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="sg-search">Search <span className="optional">optional</span></label>
                <label className="input-icon">
                  <Search />
                  <input className="input" id="sg-search" placeholder="Search missions" />
                </label>
              </div>
            </div>
            <div className="field">
              <label className="field-label" htmlFor="sg-desc">Description</label>
              <textarea className="input" id="sg-desc" defaultValue="Blue bin to the curb before 7am Thursday." />
            </div>
            <fieldset className="fieldset">
              <legend>Options</legend>
              <label className="check"><input type="checkbox" defaultChecked /> Requires a parent&apos;s approval</label>
              <label className="check"><input type="checkbox" /> Repeat every week</label>
            </fieldset>
          </form>
        </Block>

        {/* ------------------------------------------------ Indicators */}
        <Block id="indicators" title="Status, avatars and XP" icon={Check}>
          <div className="stack" style={{ gap: '1.25rem' }}>
            <div>
              <Label>Status · data-status = API value</Label>
              <div className="flex flex-wrap gap-2">
                {['assigned', 'pending_approval', 'approved', 'rejected', 'expired', 'pending', 'fulfilled', 'denied'].map((s) => (
                  <span className="status" data-status={s} key={s}>{s}</span>
                ))}
              </div>
            </div>
            <div>
              <Label>Chips · tone class</Label>
              <div className="flex flex-wrap gap-2">
                <span className="chip">kitchen</span>
                <span className="chip tone-calendar"><CalendarDays /> Thu 4:00 PM</span>
                <span className="chip tone-board"><Pin /> Pinned</span>
                <span className="chip chip-outline tone-missions">outline</span>
              </div>
            </div>
            <div>
              <Label>Avatars · data-color = avatar_color</Label>
              <div className="flex flex-wrap items-center gap-2">
                {['blue', 'green', 'teal', 'orange', 'red', 'pink', 'purple', 'brown', 'gray', 'yellow'].map((c) => (
                  <span className="avatar" data-color={c} key={c} title={c}>{c.slice(0, 2)}</span>
                ))}
                <span className="avatar avatar-xl" data-color="green">MR</span>
                <span className="avatar-stack">
                  {Object.values(members).map((m) => (
                    <span className="avatar avatar-sm" data-color={m.color} key={m.name}>{m.initials}</span>
                  ))}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-6">
              <data className="xp" value="25">25</data>
              <data className="xp xp-lg" value="230">230</data>
              <span className="level">Lv 4</span>
              <data className="xp-delta" data-sign="positive">+25</data>
              <data className="xp-delta" data-sign="negative">-150</data>
              <span className="price-tag"><data className="xp">150</data></span>
            </div>
            <div className="max-w-sm">
              <div className="meter-label"><strong>Level 4</strong><span>80 / 150 XP</span></div>
              <progress className="meter meter-xp" value="80" max="150">80 of 150</progress>
            </div>
          </div>
        </Block>

        {/* ------------------------------------------------ Missions */}
        <Block id="missions" title="Missions" icon={ListChecks} tone="tone-missions" note="data-status drives the rail and check">
          <div className="stack">
            <ul className="mission-list max-w-3xl">
              {MISSION_STATES.map(([s, label, title], i) => (
                <li className="mission" data-status={s} data-overdue={i === 0 ? 'true' : undefined} key={s}>
                  <span className="mission-check" aria-hidden="true"><Check /></span>
                  <div className="mission-main">
                    <p className="mission-title">{title}</p>
                    <div className="mission-meta">
                      <span className="member">
                        <span className="avatar avatar-xs" data-color="green" aria-hidden="true">MR</span>Maya
                      </span>
                      <span className="mission-due"><Clock /> {i === 0 ? 'Overdue, 3:00 PM' : 'Today, 5:00 PM'}</span>
                      <span className="status" data-status={s}>{label}</span>
                    </div>
                    {s === 'rejected' ? (
                      <p className="mission-note"><MessageSquare /> The towels are still in the basket.</p>
                    ) : null}
                  </div>
                  <div className="mission-end"><data className="xp" value="20">20</data></div>
                </li>
              ))}
            </ul>

            <div>
              <Label>Board (parent view)</Label>
              <div className="mission-board">
                {[
                  ['assigned', 'To do', ['Water the plants', 'Practice piano']],
                  ['pending_approval', 'Needs review', ['Take out the recycling']],
                  ['approved', 'Done', ['Unload the dishwasher', 'Make your bed']],
                ].map(([s, title, items]) => (
                  <section className="board-column" data-status={s} key={s}>
                    <header className="board-column-head">
                      <h3>{title}</h3>
                      <span className="board-count">{items.length}</span>
                    </header>
                    <ul className="board-column-body">
                      {items.map((t) => (
                        <li className="mission mission-card" data-status={s} key={t}>
                          <span className="mission-check" aria-hidden="true"><Check /></span>
                          <div className="mission-main">
                            <p className="mission-title">{t}</p>
                            <div className="mission-meta" style={{ marginTop: '0.25rem' }}>
                              <span className="member">
                                <span className="avatar avatar-xs" data-color="orange" aria-hidden="true">LR</span>Leo
                              </span>
                            </div>
                          </div>
                          <div className="mission-end"><data className="xp" value="10">10</data></div>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            </div>
          </div>
        </Block>

        {/* ------------------------------------------------ Rewards */}
        <Block id="rewards" title="Rewards" icon={Gift} tone="tone-rewards" note="data-affordable, data-available">
          <div className="stack">
            <section className="wallet max-w-3xl">
              <div>
                <p className="wallet-label">Maya can spend</p>
                <data className="xp xp-lg" value="230">230</data>
                <p className="wallet-sub">480 earned all time</p>
              </div>
              <div>
                <div className="meter-label"><span className="level">Lv 4</span><span>80 / 150 to level 5</span></div>
                <progress className="meter meter-lg meter-xp" value="80" max="150">80 of 150</progress>
              </div>
            </section>
            <div className="reward-grid">
              {rewards.map((r) => {
                const Icon = ICONS[r.icon]
                return (
                  <article className="reward" data-affordable={r.affordable} data-available={r.available} key={r.id}>
                    <div className="reward-top">
                      <span className="icon-tile icon-tile-lg"><Icon /></span>
                      <span className="reward-stock">
                        {r.stock === null ? 'Unlimited' : r.stock === 0 ? 'Out of stock' : `${r.stock} left`}
                      </span>
                    </div>
                    <h3 className="reward-name">{r.name}</h3>
                    <p className="reward-desc">{r.description}</p>
                    <div className="reward-foot">
                      <span className="price-tag"><data className="xp" value={r.xp}>{r.xp}</data></span>
                      <button className="btn btn-accent btn-sm" disabled={!r.affordable || !r.available}>
                        Redeem
                      </button>
                    </div>
                    {r.shortfall ? <p className="reward-shortfall">{r.shortfall} more XP to go</p> : null}
                  </article>
                )
              })}
            </div>
          </div>
        </Block>

        {/* ------------------------------------------------ Achievements */}
        <Block id="achievements" title="Achievements" icon={Trophy} tone="tone-achievements" note="data-tier, data-earned">
          <ul className="badge-grid">
            {achievements.map((a) => {
              const Icon = ICONS[a.icon]
              return (
                <li className="achievement" data-tier={a.tier} data-earned={a.earned} key={a.name}>
                  <span className="medal"><Icon /></span>
                  <span className="tier" data-tier={a.tier}>{a.tier}</span>
                  <p className="achievement-name">{a.name}</p>
                  <p className="achievement-desc">{a.description}</p>
                  {a.earned ? (
                    <p className="achievement-date">Earned {a.date}</p>
                  ) : (
                    <>
                      <progress className="meter meter-sm" value={a.current} max={a.target}>
                        {a.current} of {a.target}
                      </progress>
                      <p className="achievement-progress">{a.current} of {a.target}</p>
                    </>
                  )}
                </li>
              )
            })}
          </ul>
        </Block>

        {/* ------------------------------------------------ Calendar */}
        <Block id="calendar" title="Calendar" icon={CalendarDays} tone="tone-calendar" note="--event-color from event.color">
          <div className="stack">
            <div className="week">
              {week.map((d) => (
                <section
                  className="week-day"
                  data-today={d.today ? 'true' : undefined}
                  data-weekend={d.weekend ? 'true' : undefined}
                  key={d.name}
                >
                  <header className="week-day-head">
                    <span className="week-day-name">{d.name}</span>
                    <span className="week-day-num">{d.num}</span>
                  </header>
                  <ul className="week-day-events">
                    {d.num === 13 ? <li className="holiday"><Flag /> Grandma&apos;s birthday</li> : null}
                    {d.events.map((e) => (
                      <li key={e.title}>
                        <a
                          className="event"
                          href="#calendar"
                          data-all-day={e.allDay ? 'true' : undefined}
                          style={{ '--event-color': e.color }}
                        >
                          <time>{e.allDay ? 'All day' : e.time}</time>
                          <span className="event-title">{e.title}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>

            <div className="month max-w-3xl">
              <div className="month-weekdays">
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <span key={d}>{d}</span>)}
              </div>
              <div className="month-grid">
                {Array.from({ length: 14 }, (_, i) => {
                  const date = i < 1 ? 30 : i
                  return (
                    <div
                      className="month-cell"
                      data-outside={i < 1 ? 'true' : undefined}
                      data-today={date === 11 ? 'true' : undefined}
                      key={i}
                    >
                      <span className="month-date">{date}</span>
                      {date === 11 ? (
                        <>
                          <span className="month-event" style={{ '--event-color': '#c9582f' }}>Dentist: Leo</span>
                          <span className="month-event" style={{ '--event-color': '#367593' }}>Soccer</span>
                        </>
                      ) : null}
                      {date === 8 ? <span className="month-event">Swim lessons</span> : null}
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </Block>

        {/* ------------------------------------------------ Board */}
        <Block id="board" title="Notice board" icon={Megaphone} tone="tone-board" note="data-color, data-pinned">
          <div className="note-board">
            {notes.map((n) => (
              <article className="note" data-color={n.color} data-pinned={n.pinned ? 'true' : undefined} key={n.title}>
                <header className="note-head">
                  <h3 className="note-title">{n.title}</h3>
                  {n.pinned ? <Pin className="note-pin" aria-label="Pinned" /> : null}
                </header>
                <p className="note-body">{n.body}</p>
                <footer className="note-foot">
                  <span className="member">
                    <span className="avatar avatar-xs" data-color={n.by.color} aria-hidden="true">{n.by.initials}</span>
                    {n.by.name}
                  </span>
                  <time>{n.when}</time>
                  {n.until ? <span className="note-expiry"><Clock /> {n.until}</span> : null}
                </footer>
              </article>
            ))}
          </div>
        </Block>

        {/* ------------------------------------------------ Meals */}
        <Block id="meals" title="Meal plan" icon={CookingPot} tone="tone-meals" note="data-slot">
          <div className="meal-plan">
            <div className="meal-plan-head" aria-hidden="true">
              <span />
              {SLOTS.map((s) => <span key={s}>{s}</span>)}
            </div>
            {meals.map((d) => (
              <section className="meal-day" data-today={d.today ? 'true' : undefined} key={d.name}>
                <h3 className="meal-day-label"><span>{d.name}</span> {d.num}</h3>
                {d.slots.map((name, i) => (
                  <div className="meal" data-slot={SLOTS[i]} data-empty={name ? undefined : 'true'} key={SLOTS[i]}>
                    <span className="meal-slot">{SLOTS[i]}</span>
                    <p className="meal-name">{name || 'Not planned'}</p>
                  </div>
                ))}
              </section>
            ))}
          </div>
        </Block>

        {/* ------------------------------------------------ Table */}
        <Block id="ledger" title="XP ledger (data table)" icon={ListChecks}>
          <div className="panel max-w-3xl">
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr><th>Date</th><th>What</th><th>Source</th><th className="num">XP</th></tr>
                </thead>
                <tbody>
                  {ledger.map((row, i) => (
                    <tr key={i}>
                      <td className="tabular-nums whitespace-nowrap">{row.date}</td>
                      <td>{row.what}</td>
                      <td className="text-ink-muted">{row.source}</td>
                      <td className="num">
                        <data className="xp-delta" data-sign={row.delta > 0 ? 'positive' : 'negative'}>
                          {row.delta > 0 ? `+${row.delta}` : row.delta}
                        </data>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Block>

        {/* ------------------------------------------------ Feedback */}
        <Block id="feedback" title="Notices, empty states, dialogs" icon={Info}>
          <div className="layout-columns" style={{ '--col-min': '20rem' }}>
            <div className="stack" style={{ gap: '0.75rem' }}>
              <div className="notice tone-info" role="status"><Info /><div><p className="notice-title">Heads up</p><p>Missions reset every morning at 6.</p></div></div>
              <div className="notice tone-success" role="status"><Check /><div><p className="notice-title">Mission approved</p><p>Maya earned 25 XP.</p></div></div>
              <div className="notice tone-warning" role="status"><TriangleAlert /><div><p className="notice-title">Not enough XP</p><p>70 more XP to redeem this.</p></div></div>
              <div className="notice tone-danger" role="alert"><X /><div><p className="notice-title">Couldn&apos;t save</p><p>Check your connection and try again.</p></div></div>
            </div>
            <div className="empty">
              <Inbox />
              <p className="empty-title">No reward requests</p>
              <p className="empty-text">When someone redeems a reward, it shows up here for you to approve.</p>
              <button className="btn btn-secondary btn-sm"><Plus /> Add a reward</button>
            </div>
            {/* Shown inline here; in the app use <dialog className="dialog"> with showModal(). */}
            <div className="dialog" style={{ position: 'static', margin: 0, width: '100%' }}>
              <header className="dialog-head">
                <h2>Send back this mission?</h2>
                <button className="btn btn-ghost btn-icon btn-sm" aria-label="Close"><X /></button>
              </header>
              <div className="dialog-body">
                <div className="field">
                  <label className="field-label" htmlFor="sg-note">Note for Maya</label>
                  <textarea className="input" id="sg-note" defaultValue="The towels are still in the basket." />
                </div>
              </div>
              <footer className="dialog-foot">
                <button className="btn btn-secondary">Cancel</button>
                <button className="btn btn-danger">Send back</button>
              </footer>
            </div>
          </div>
        </Block>

        {/* ------------------------------------------------ Dark */}
        <Block id="dark" title="Dark mode" icon={Palette} note='data-theme="dark" on any container'>
          <div data-theme="dark" className="rounded-lg bg-canvas p-5">
            <div className="layout-columns" style={{ '--col-min': '18rem' }}>
              <ul className="mission-list">
                {MISSION_STATES.slice(0, 3).map(([s, label, title]) => (
                  <li className="mission" data-status={s} key={s}>
                    <span className="mission-check" aria-hidden="true"><Check /></span>
                    <div className="mission-main">
                      <p className="mission-title">{title}</p>
                      <div className="mission-meta"><span className="status" data-status={s}>{label}</span></div>
                    </div>
                    <div className="mission-end"><data className="xp" value="20">20</data></div>
                  </li>
                ))}
              </ul>
              <div className="stack" style={{ gap: '0.75rem' }}>
                <div className="btn-row">
                  <button className="btn btn-primary">Primary</button>
                  <button className="btn btn-secondary">Secondary</button>
                  <button className="btn btn-accent">Redeem</button>
                </div>
                <div className="notice tone-warning"><TriangleAlert /><p>Two missions are waiting for review.</p></div>
                <article className="note" data-color="yellow" data-pinned="true">
                  <h3 className="note-title">Grandma visits Saturday</h3>
                  <p className="note-body">Please tidy the guest room by Friday.</p>
                </article>
              </div>
            </div>
          </div>
        </Block>
      </div>
    </main>
  )
}
