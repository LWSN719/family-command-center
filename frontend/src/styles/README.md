# Family Command Center — design system

The visual foundation for the frontend: tokens, layout, components and
feature styles. It is plain CSS on top of **Tailwind CSS v4**, so you can use
the named classes below, Tailwind utilities, or both on the same element.

**See it running:** start the dev server (`npm run dev`) and open

| URL | What it shows |
| --- | --- |
| `http://localhost:5173/preview/` | Style guide: every token and component |
| `http://localhost:5173/preview/dashboard.html` | A parent's dashboard, composed from the system |
| `http://localhost:5173/preview/display.html` | The wall-mounted display, evening theme |
| `http://localhost:5173/preview/child.html` | A child's dashboard (Maya, 11) |
| `http://localhost:5173/preview/login.html` | Sign in (also `register.html`, `onboarding.html`) |

The previews live in `src/design-preview/` and `preview/*.html`. They are
development-only (`npm run build` builds just `index.html`), contain only
static sample content, and can be deleted once you no longer need them.

---

## The idea

A premium household hub: calm, modular and legible across the room, in a
light theme and a dark one. A few deliberate choices carry that:

- **Gray paper, colored widgets.** Light is a soft gray page with clean
  white cards; dark is neutral charcoal with graphite cards — gray all the
  way down, never navy. Every bit of color in the app comes from a widget,
  never from the paper behind it.
- **One hue per area of family life**, used consistently, so the household
  learns where things live by color before reading a word:

  | Area | Color | Why |
  | --- | --- | --- |
  | Missions, XP, rewards | **amber** | One economy: earning and spending |
  | Meals, shopping lists | **sage** | Food and household supplies |
  | Calendar, achievements | **lilac** | Time and what it added up to |
  | Notice board | **clay** terracotta | The red pin on a corkboard |
  | Weather | **sky** | Light through a window |
  | Brand, primary actions | **pine** green | Steady, the app's own color |

- **Tiles.** One container for "a region of a page", filled with its
  feature's tone: a dashboard widget, the month grid, the grocery list.
  See `.tile` in `features/dashboard.css`; the bento grid arranges several
  on the dashboard, and a feature page just stacks them full width.
- **Recognizable objects instead of generic cards.** Missions have check
  circles and status rails, rewards have price tags, badges are medals, notes
  are tinted paper slips, and the agenda is a timeline. They sit ON a tile
  and keep their own surface, so they still read as objects.
- **Restraint.** Rounded but not soft, borders instead of heavy shadows, no
  gradients, no blur, and motion limited to hover and focus feedback.
- **Type with a voice.** *Bricolage Grotesque* for headings and big numbers,
  *Figtree* for the interface. Both stay readable for children.

### Light and dark

`data-theme` on `<html>` sets `color-scheme`, and every semantic token is a
`light-dark()` pair that resolves from it, so one attribute repaints the
app. `ThemeProvider` (`src/context/ThemeContext.jsx`) owns it: three states,
`system` (the default, and stored as the *absence* of a value), `light` and
`dark`. A small inline script in `index.html` applies the stored choice
before first paint so there is no flash. `ThemeToggle` is in the app header
and on the signed-out screens.

**Do not write a raw color in a component.** Both themes come from the
tokens; a hex in a feature file is a bug in one of them.

---

## Files

```
src/index.css              Entry point: imports everything below, in order
src/styles/
  tokens.css               Colors, fonts, radii, shadows, tones   <- start here
  base.css                 Element defaults: body, headings, links, focus
  layout.css               Sidebar, top bar, mobile tab bar, page, grids
  auth.css                 Signed-out screens, choice cards, invite codes
  display.css              Wall-mounted display mode
  components/
    buttons.css            .btn and variants, .segmented
    tabs.css               .tabs (in-page view switching)
    forms.css              .field, .input, .check, .fieldset, .color-picker
    surfaces.css           .section, .panel, .icon-tile
    indicators.css         .chip, .status, .avatar, .xp, .level, .meter
    collections.css        .row-list, .data-table, .details
    feedback.css           .notice, .empty, .dialog, .placeholder
  features/
    missions.css           .mission-list, .mission, .mission-board
    rewards.css            .wallet, .reward, .price-tag
    achievements.css       .badge-grid, .achievement, .medal
    calendar.css           .agenda, .week, .month, .event
    board.css              .note-board, .note, .announcement
    meals.css              .meal-plan, .meal, .meal-tonight
    lists.css              .checklist, .check-item
    activity.css           .activity timeline
    weather.css            .weather, .forecast, .holiday-next
src/layouts/AppShell.jsx   The signed-in app frame (presentational)
src/layouts/AuthLayout.jsx The signed-out frame (presentational)
src/components/BrandMark.jsx  The logo
```

Every file opens with a comment showing the exact markup it expects. Copy
from there.

---

## How to style a new component

### 1. Reach for a named class first

```jsx
<button className="btn btn-primary">Approve</button>
<section className="panel">…</section>
<span className="status" data-status={mission.status}>Waiting for review</span>
```

### 2. Let API values drive styling through data attributes

This is the most important convention. Pass the value from the API straight
into a `data-` attribute, so your component needs no `if`/`switch` to choose a
class:

| Attribute | Where | Values (from the API) |
| --- | --- | --- |
| `data-status` | `.mission`, `.status`, `.board-column` | `assigned` `pending_approval` `approved` `rejected` `expired` / `pending` `fulfilled` `denied` |
| `data-color` | `.avatar` | `User.avatar_color`: `blue` `green` `teal` `orange` `red` `pink` `purple` `brown` `gray` `yellow` (hex values: see below) |
| `data-color` | `.note` | `Note.color`: `yellow` `green` `blue` `pink` `orange` `gray` (blank = plain) |
| `data-tier` | `.achievement`, `.tier` | `bronze` `silver` `gold` |
| `data-earned` | `.achievement` | `achievement.earned` |
| `data-affordable` | `.reward` | `reward.affordable_for_me` |
| `data-available` | `.reward` | `reward.is_available` |
| `data-slot` | `.meal` | `breakfast` `lunch` `dinner` `snack` |
| `data-pinned` | `.note` | `note.is_pinned` |
| `data-done` | `.check-item` | whether the item is checked off |

React writes booleans in `data-` attributes as `"true"`/`"false"`, which is
exactly what the CSS matches, so `data-earned={a.earned}` just works.

Some states are worked out by your code, not sent by the API:
`data-overdue="true"` on a mission, `data-today="true"` on a calendar day,
`data-past` / `data-now` on agenda items, `data-all-day` on events.

**Avatar colors may be hex.** The model defaults to names like `"blue"`, but
the API docs also show `"#4F46E5"`. A data attribute can't carry a color, so
for a hex value set the variable directly:
`<span className="avatar" style={{ '--avatar-bg': member.avatar_color }}>`.
Deciding which form to use is a two-line check in your component (or
settle on named colors in the backend).

**Event colors** come from the API as hex values. Pass them as a CSS variable
and the tint, bar and hover are derived from it:

```jsx
<li className="agenda-item" style={{ '--event-color': event.color }}>
```

### 3. Color a block with a tone

Generic pieces (tiles, chips, icon tiles, notices, meters) take
their color from the nearest **tone class**:

```jsx
<section className="tile tone-rewards">     {/* amber tile */}
<span className="chip tone-calendar">Thu 4 PM</span>
<div className="notice tone-warning">…</div>
<progress className="meter tone-missions" value={3} max={5} />
```

Tones: `tone-neutral` (default), `tone-missions`, `tone-rewards`, `tone-xp`,
`tone-achievements`, `tone-calendar`, `tone-lists`, `tone-board`, `tone-meals`,
`tone-weather`, `tone-activity`, plus `tone-info`, `tone-success`,
`tone-warning`, `tone-danger`. Palette names work too: `tone-pine`,
`tone-amber`, `tone-clay`, `tone-sky`, `tone-sage`, `tone-lilac`.
(`tone-marigold`, `tone-lake` and `tone-olive` still resolve, to amber, sky
and sage, so older markup keeps working. Do not reach for them in new code.)

### 4. Use Tailwind utilities for one-off layout

Tokens are also Tailwind utilities, so spacing and small adjustments need no
new CSS:

```jsx
<div className="flex items-center gap-3">
<p className="text-sm text-ink-muted">
<div className="bg-surface border border-line rounded-lg p-4">
<span className="text-pine-700">
```

Utilities always win over component classes (components live in
`@layer components`), so `className="panel p-6"` changes the padding.

**Prefer semantic colors** (`bg-surface`, `text-ink-muted`, `border-line`)
over palette steps (`bg-ash-100`). Semantic colors switch in dark mode;
palette steps do not.

**Check the name is not Tailwind's.** A component class that collides with a
utility loses, because utilities are layered after `@layer components`, and
the failure is silent. This has bitten the codebase twice: `.ring` (Tailwind's
1px box-shadow) drew a square behind every avatar, and `.block` (Tailwind's
`display: block`) put a tinted, padded box around three spans that only wanted
to be block-level. They are `.xp-ring` and `.tile` now.

### 5. When you need new CSS

Add it to the feature file it belongs to (or create one in `features/` and
import it in `src/index.css`). Follow the pattern used throughout:

```css
@layer components {
  .chore-chart {
    border: 1px solid var(--color-line);
    border-radius: var(--radius-lg);
    background-color: var(--color-surface);
  }
  .chore-chart[data-status="approved"] { … }
}
```

Use only token variables (`var(--color-…)`, `var(--radius-…)`,
`var(--shadow-…)`), never raw hex values, so the theme and dark mode keep
working.

---

## Choosing a container

Use the lightest container that works. Too many nested boxes are what make
an interface feel generic.

1. **`.tile`** with a tone is the default for a region of a page. It brings
   `.tile-head`, `.tile-title`, `.tile-count`, `.tile-meta`, `.tile-rule`
   (the flex spacer before trailing controls) and `.tile-body` (a plain
   surface for content that is one list rather than cards). `data-plain`
   drops the tint when the content already brings a wide white object of
   its own.
2. **`.bento`** arranges tiles on the dashboard: twelve columns, `data-span`
   per tile, `.bento-col` to pack a column vertically. A feature page does
   not need it.
3. **`.section`** has no box, just a header with a rule. Use it inside
   something that is already a box — a dialog, a wall-display panel.
4. **`.panel`** is a bordered box. Use it when the content is one object (a
   form, a list with its own toolbar). Never put a panel inside a panel.
5. **`.panel.panel-tinted`** with a tone highlights one thing, such as
   tonight's dinner.
6. **`.wallet`** is the XP balance, amber, at most once per screen.

Lists of things go in **one** container with divided rows (`.row-list`,
`.mission-list`, `.checklist`), not one card per item. Use separate tiles
only when items are browsed visually (`.reward-grid`, `.badge-grid`) or move
between columns (`.mission-board`).

---

## Layout and responsiveness

`AppShell` provides three layouts from the same markup:

| Width | Navigation |
| --- | --- |
| under 768px (phones) | Top bar with the household name + bottom tab bar (5 items) |
| 768–1279px (tablets) | Icon-only sidebar "rail"; labels stay available to screen readers and as tooltips |
| 1280px and up | Full sidebar with grouped labels |

Page-level helpers: `.page` (container), `.page-header`, `.stack` (vertical
rhythm), `.layout-split` (main column + side column on large screens),
`.layout-columns` (wrapping equal columns; tune with
`style={{ '--col-min': '20rem' }}`).

On touch screens (`pointer: coarse`) buttons, inputs and mission checks grow
to about 44px automatically.

### Signed-out screens

`AuthLayout` wraps login, register and onboarding: a pine brand panel beside
the form on large screens, a slim brand strip above it on phones. Inside it
use the normal form classes plus `.auth-title`, `.auth-sub`, `.auth-switch`,
`.steps` (Account -> Household progress), `.choices` / `.choice` (Create or
Join as big radio cards) and `.code-input` for the `FCC-7K2P` invite code.
See `src/design-preview/AuthPreview.jsx`.

### Tabs inside a page

`.tabs` switches views within a page and underlines the active tab in the
tone's color. Use links with `aria-current="page"` (or React Router's
`NavLink`) when each view has a URL, or `role="tab"` buttons with
`aria-selected` when it does not. For small filters, `.segmented` is lighter.

### React Router

The shell uses plain `<a href>` links so it works before routing exists. When
you add React Router, swap them for `<NavLink to="…">`. NavLink adds
`aria-current="page"` and `.active`, and the CSS styles both, so the
`current` prop can go. Render `<Outlet />` where `{children}` is.

---

## Wall display

Wrap the screen in `<div className="display">`. While it is on the page, the
root font size scales with screen width (16px at 1280px, about 20px at 1080p,
capped at 28px on 4K), so every component grows together. On landscape screens
it becomes a fixed three-column board that does not scroll. Add
`data-theme="dark"` for the evening look. See
`src/design-preview/DisplayPreview.jsx`.

## Dark mode

Add `data-theme="dark"` to `<html>` for the whole app, or to any container
(the wall display does exactly this for its evening override). Colors are
defined with `light-dark()` in `tokens.css`, so each token has its light and
dark value side by side. Nothing else changes.

---

## Icons

`lucide-react` was chosen because the backend already speaks its language:
reward and achievement `icon` fields and the weather codes in
`integration_app/wmo.py` are Lucide names (`popcorn`, `medal`, `cloud-sun`).

```jsx
import { Gift } from 'lucide-react'
<button className="btn btn-accent"><Gift /> Redeem</button>
```

Size and color come from the surrounding class, so you rarely pass props.
For an icon named by the API, map names to components (see
`src/design-preview/icons.js`) or use `DynamicIcon` from
`lucide-react/dynamic`. Decorative icons next to text need
`aria-hidden="true"`; an icon-only button needs an `aria-label`.

## Accessibility checklist

- Status is always written as text as well as shown in color (`.status`
  includes a label; the mission rail is a second signal, not the only one).
- Use native elements: `<button>`, `<progress>` (meters), `<dialog>`,
  `<input type="checkbox">`. The styles are built around them.
- Keep the focus ring. `:focus-visible` is styled globally in `base.css`.
- For invalid fields, set `aria-invalid="true"` and show a `.field-error`.
- Reduced-motion preferences are respected globally.
- The previews pass an automated WCAG 2 AA audit (axe-core) in light and
  dark mode at desktop, mobile and wall-display sizes, including the
  signed-out screens and the child dashboard.

## Fonts

Loaded from Google Fonts in `index.html`. For a wall display that may run
offline, you can self-host them later (e.g. download the files into
`src/assets/fonts/` and add `@font-face` rules); the families are named once
in `tokens.css`.
