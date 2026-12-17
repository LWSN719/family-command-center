# API Endpoints

Planning document for the Family Command Center REST API.

> **Status:** **the Core MVP is complete.** Every Part 1 endpoint is
> implemented and tested (340 tests). Part 2 remains future work. Sections
> are marked ✅ where they ship; notes marked "Shipped change" record where
> the implementation differs from the original proposal. Shipped sections are marked ✅ and describe
> what the code actually does. This file records the shape of the API so the
> frontend and backend can be built against the same contract.

The API is split into two tiers so work can be prioritized:

- **[Core MVP](#part-1--core-mvp)** — everything required for a demo-able,
  submittable product. Build this first, in the order listed.
- **[Future features](#part-2--future-features)** — deliberately deferred.
  Nothing in Part 2 blocks the MVP.

---

## Conventions

- Base URL: `/api` (local: `http://localhost:8000/api`)
- All requests and responses are JSON (`Content-Type: application/json`).
- Authentication: DRF `TokenAuthentication`, sent as
  `Authorization: Token <token>`. That token is the **active profile**.
  Getting one takes two steps — a household login, then a profile PIN; see
  [Authentication](#authentication-).
- Collection routes are plural and trailing-slashed, per Django defaults.
- List endpoints are paginated: `?page=`, `?page_size=`.
- Timestamps are ISO 8601 in UTC. Calendar-facing dates are plain `YYYY-MM-DD`
  rendered in the household's timezone.
- Every write is scoped to the caller's household; see
  [Permissions and scoping](#permissions-and-scoping).

### Standard status codes

| Code | Meaning |
| --- | --- |
| 200 | OK |
| 201 | Created |
| 204 | Deleted, no body |
| 400 | Validation error |
| 401 | Missing or invalid token |
| 403 | Authenticated but not permitted (wrong role, or wrong household) |
| 404 | Not found, or outside the caller's household |
| 409 | Conflict (e.g. already in a household, mission already approved) |
| 429 | Rate limited |
| 503 | Upstream provider unavailable and no cached copy to serve |

### Error body

```json
{
  "detail": "Only a parent can approve a mission.",
  "code": "parent_role_required"
}
```

Field-level validation errors use DRF's default shape:

```json
{ "xp_value": ["Ensure this value is less than or equal to 500."] }
```

---

# Part 1 — Core MVP

## Authentication ✅

Signing in has **two steps**, Netflix-style: unlock the household, then
pick a profile.

```
POST /api/auth/login/          household username + password
   -> household_session  (opens the picker, and nothing else)
GET  /api/auth/profiles/       X-Household-Session: <session>
   -> the household's profiles
POST /api/auth/profiles/7/select/   X-Household-Session + {"pin": "1379"}
   -> token             (the ACTIVE PROFILE; every other endpoint uses it)
```

### Two credentials, two headers

| Header | What it proves | What it opens |
| --- | --- | --- |
| `Authorization: Token <token>` | **who is using the app** — the active profile | everything; `request.user` is this profile and every permission is decided from it |
| `X-Household-Session: <key>` | only that the household's password was entered | the three picker routes below, and nothing else |

The split is the point of the design. The household session is **not** a
user credential: no view outside the picker looks at that header, so
holding one gives no access to missions, XP or any other data. While a
child is using the app the browser holds a child's token and nothing more —
there is no parent token sitting in `localStorage` for anyone to pick up.

A household session is dropped after 30 days idle, or when the household
signs out.

| Method | Path | Purpose | Auth |
| --- | --- | --- | --- |
| POST | `/api/auth/register/` | Create the household's first account | public |
| POST | `/api/auth/login/` | Unlock the household | public |
| GET | `/api/auth/profiles/` | The profile picker | household session |
| POST | `/api/auth/profiles/{id}/select/` | PIN in, profile token out | household session |
| POST | `/api/auth/profiles/{id}/set-pin/` | Give a profile its first PIN | household session |
| POST | `/api/auth/switch-profile/` | Back to the picker, household intact | profile token |
| POST | `/api/auth/logout/` | Sign out of the household completely | either, or neither |
| GET, PATCH | `/api/auth/me/` | Read or update the active profile | profile token |
| POST | `/api/members/{id}/pin/` | Set or reset a PIN from inside the app | profile token |

### `POST /api/auth/login/`

```json
{ "username": "dad", "password": "..." }
```

```json
{
  "household_session": "6f1c...",
  "household": { "id": 1, "name": "The Lawsons" },
  "profiles": [
    {
      "id": 1,
      "display_name": "Steve Lawson",
      "first_name": "Steve",
      "last_name": "Lawson",
      "role": "parent",
      "avatar_color": "blue",
      "has_pin": true,
      "locked_for_seconds": 0
    },
    { "id": 4, "display_name": "Maya Lawson", "role": "child", "...": "..." }
  ]
}
```

No `token` and no `user`: **nobody is signed in as anybody** until a PIN is
accepted. A profile tile carries only what is needed to draw it — no XP, no
email, not even the internal username — because it is rendered before
anyone has proved who they are.

A failed login returns **401** with
`{"detail": "Invalid username or password.", "code": "invalid_credentials"}`.
The same body comes back for an unknown username, a wrong password, **and a
child account**, so the endpoint can neither enumerate accounts nor reveal
which members are children.

**Children cannot use this endpoint at all.** Profiles created from inside
the app have no usable password, and the role check refuses any child
account even if it still carries one from before this design.

### `POST /api/auth/profiles/{id}/select/`

```json
{ "pin": "1379" }
```

```json
{ "token": "9944b091...", "user": { "id": 1, "username": "dad", "...": "..." } }
```

`user` is exactly what `GET /api/auth/me/` returns, so the client can seed
its store without a follow-up request.

| Status | Code | Meaning |
| --- | --- | --- |
| 400 | — | the PIN is not four digits |
| 401 | `invalid_pin` | wrong; the body carries `attempts_remaining` |
| 401 | `household_session_required` | missing, unknown or expired session |
| 404 | `profile_not_found` | not a profile of this household |
| 409 | `pin_not_set` | set one first (below) |
| 429 | `pin_locked` | too many wrong PINs; `retry_after` in seconds |

**Rate limiting.** Four digits is 10,000 possibilities, so online guessing
is the attack that matters. A profile locks for **5 minutes after 5 wrong
PINs**, and the household session as a whole locks for **15 minutes after
15**, so guessing cannot be spread thinly across profiles. A locked profile
refuses the *correct* PIN too, otherwise the lockout would only slow the
guessing down. State lives in the cache, keyed per profile and per session.

### `POST /api/auth/profiles/{id}/set-pin/`

The carry-over path for accounts that existed before PINs, and for a parent
who signed up without choosing one. It only ever *adds* a PIN — 409
`pin_already_set` otherwise.

```json
{ "pin": "5150", "password": "..." }
```

`password` is that profile's own account password, and it is **always
required**: a profile is claimed here only by proving it is yours.

That makes this route **parent-only**, because a child profile has no
password to prove itself with — a child target returns 409
`parent_setup_required`. A child's first PIN is set *for* them by a
signed-in parent at `POST /api/members/{id}/pin/`.

The asymmetry is deliberate. Holding a household session only means someone
typed the household password at some point; the device may have been
unattended since. Letting that alone claim a PIN-less child profile would
hand the first person to walk past a profile of their own, so PIN setup for
children stays something a parent does on purpose, signed in.

### `POST /api/members/{id}/pin/`

Changing a PIN from inside the app, signed in.

```json
{ "pin": "8080", "current_pin": "2468" }
```

* **Yourself** — allowed, and `current_pin` is required if you have one.
* **A parent resetting a child's** — allowed, no current PIN needed; that
  is what a forgotten PIN needs. The lockout is cleared too.
* **A parent resetting another parent's** — **403**. Two adults are peers;
  letting one take over the other's profile would make the PIN meaningless
  between them.

### `POST /api/auth/switch-profile/`

Revokes the active profile's token and returns `{household, profiles}`. The
household session is deliberately left alive — that is the whole difference
between switching and signing out. `POST /api/auth/logout/` destroys both,
and accepts a request with no token so the picker's own sign-out works.

### `POST /api/auth/register/`

Creates the household's first parent: the one account that holds a username
and password. Takes an optional four-digit `pin`, and returns
`{token, household_session, user}` — signed straight in, because there is
nothing yet for a picker to show. Everyone added afterwards is a
PIN-protected profile under this login.

### `GET /api/auth/me/` returns the active profile

```json
{
  "id": 1,
  "username": "dad",
  "email": "dad@example.com",
  "first_name": "Steve",
  "role": "parent",
  "household": { "id": 1, "name": "The Lawsons" },
  "avatar_color": "#4F46E5",
  "xp_total": 0,
  "level": 1,
  "has_pin": true
}
```

`household` is `null` until the user creates or joins one. `level` is
derived from `xp_total`: level 1 starts at 0 XP, level 2 at 100, and every
level after that is 150 XP wide (`user_app/leveling.py`).

**`PATCH /api/auth/me/`** accepts `first_name`, `last_name`, `email`, and
`avatar_color` only. `role`, `household`, `xp_total`, `has_pin` and `level`
are read-only here — role and household are changed through the household
member routes, XP only moves through approved missions and redemptions, and
the PIN has its own route.

Password change is **not** part of `PATCH /api/auth/me/` — it needs the
current password and a dedicated route. Deferred to
[Future features](#authentication-and-accounts); MVP users reset passwords
through the Django admin.

### Migrating an existing database

`user_app/migrations/0004_retire_legacy_credentials` carries an old database
over. No account, household, mission, XP event, reward or achievement is
deleted, and every user id is preserved. What it retires is **credentials**,
because each one is a way in that skips the new front door:

* **Every auth token is revoked** — a parent's as much as a child's. A
  token issued under the old design signs its holder straight into a
  profile with no household password and no PIN, and tokens never expire on
  a timer. Leaving even one alive means a browser that never meets the new
  flow. Everyone signs in once more; nothing else changes.
* **Child passwords become unusable.** Children have no login of their own
  now; the login endpoint already refuses them, and this closes the second
  door.

Parents keep their usernames and passwords — those *become* the household's
login. Nobody has a PIN until they set one, so every profile starts at
`has_pin: false`:

* a **parent** chooses their own at the picker, proving it with their
  account password;
* a **child's** is set for them by a signed-in parent at
  `POST /api/members/{id}/pin/`.

Reversing it is a no-op — a hash cannot be un-hashed and a revoked token
cannot be un-revoked — so **take a database backup first**.

## Permissions and scoping ✅

Two roles: **`parent`** and **`child`**.

> Shipped change: `role` and `household` live **on the `User` model**, not on
> a separate `Membership` record. The MVP rule is one household per user, so
> a join table bought nothing but an extra hop. Read
> `request.user.household` and `request.user.role`. The membership model is
> still the right design for [multi-household support](#multi-household-support);
> moving to it later is a data migration, not an API change.

### Household isolation

Every household-owned model carries a `household` foreign key. Two rules are
enforced in a shared base `ViewSet`, not per-view:

1. **Queryset filtering.** `get_queryset()` always filters to
   `self.request.user.household`. A record in another household is
   invisible, so it returns **404**, never 403 — the API must not leak the
   existence of other households' data. Implemented once in
   `HouseholdScopedViewSet` (`household_app/mixins.py`) and covered by tests.
2. **Write binding.** `perform_create()` sets `household` from the request
   user. A `household` field in the request body is ignored, never trusted.

Object-level checks (`has_object_permission`) back this up so a stray
`get_object_or_404` on the full table can't bypass it.

### Role matrix

| Capability | Parent | Child |
| --- | --- | --- |
| Read household, members, calendar, lists, meals, announcements | ✅ | ✅ |
| Create / edit / delete calendar events, meals, announcements | ✅ | ❌ (read-only) |
| Create / edit shopping list items | ✅ | ✅ |
| Delete a shopping list | ✅ | ❌ |
| Create / edit / delete missions | ✅ | ❌ |
| Claim and complete an assigned mission | ✅ | ✅ (own only) |
| Approve or reject a mission completion | ✅ | ❌ |
| Create / edit / delete rewards | ✅ | ❌ |
| Redeem a reward | ✅ | ✅ (own XP only) |
| Approve, deny, or fulfill a redemption | ✅ | ❌ |
| Invite or remove household members | ✅ | ❌ |
| Change another member's role | ✅ | ❌ |
| Reset a child's profile PIN | ✅ | ❌ |
| Change their own PIN (with the current one) | ✅ | ✅ |
| Adjust XP manually | ✅ | ❌ |
| View another member's XP, missions, achievements | ✅ | ❌ (own only) |

> **Shipped change — children see only their own progress.** The row above
> originally allowed a child to view a sibling's XP, missions and
> achievements read-only. That was reversed by an explicit product decision:
> a child now sees only their own missions, XP ledger and badges, while a
> parent sees the whole household. Concretely:
>
> - `GET /api/missions/` returns a child's own missions plus **unassigned**
>   ones (the claimable pool, which is nobody's private data).
> - `GET /api/xp-events/` is filtered to the caller for a child.
> - `GET /api/members/{id}/xp/` and `/achievements/` return **403**
>   (`own_progress_only`) when a child asks about anyone but themselves.
> - `GET /api/achievements/?member=` ignores another member's id for a child.
> - Member lists still show every member's **name and avatar** — a family
>   needs those — but `xp_total`, `xp_balance` and `level` come back `null`
>   for anyone but the caller.
>
> **Shared** household surfaces are unaffected: the calendar, lists, meal
> plan, note board, weather and holidays are readable by every member, since
> a shared calendar a child cannot see would be pointless.

A child **cannot** approve their own work — this is the integrity rule the
whole XP economy rests on. `POST /api/missions/{id}/approve/` rejects the
approver if they are the completer, even when that user is a parent.

### Planned DRF permission classes

Implemented in `household_app/permissions.py`:

| Class | Rule |
| --- | --- |
| `IsHouseholdMember` | Caller has a household; queryset is scoped to it |
| `IsParent` | Caller's membership role is `parent` |
| `IsParentOrReadOnly` | Safe methods for all members, writes for parents |
| `IsSelfOrParent` | Caller is the target member, or a parent in the same household |

## Households and members ✅

A user belongs to **exactly one household** in the MVP. Creating a second one
while already a member returns **409**. The multi-household model is designed
for but not built — see [Future features](#multi-household-support).

| Method | Path | Purpose | Role |
| --- | --- | --- | --- |
| GET, POST | `/api/households/` | List (0 or 1 result) or create a household | any / any |
| GET, PATCH, DELETE | `/api/households/{id}/` | Retrieve, update, or delete a household | any / parent |
| GET, POST | `/api/households/{id}/members/` | List members, or add a profile | any / parent |
| GET, PATCH, DELETE | `/api/members/{id}/` | Manage a single member | `IsSelfOrParent` |
| POST | `/api/households/join/` | Join an existing household with an invite code | any |

| POST | `/api/households/{id}/rotate-invite/` | Issue a fresh invite code | parent |

The creator of a household is automatically its first `parent`.
`GET /api/households/` returns a one-element list (or empty) rather than a
detail object, so the frontend can keep a single list-shaped data hook and
the route survives the multi-household change later.

The household record also carries the settings the weather and holiday
endpoints read:

```json
{
  "id": 1,
  "name": "The Lawsons",
  "invite_code": "FCC-7K2P",
  "timezone": "America/Denver",
  "country_code": "US",
  "latitude": 39.7392,
  "longitude": -104.9847,
  "location_label": "Denver, Colorado",
  "member_count": 4
}
```

`invite_code` is server-generated and read-only — a code in the request body
is ignored. Codes look like `FCC-7K2P`; the alphabet omits `I`, `O`, `0` and
`1` so a code read aloud isn't ambiguous. Submitting one is case-insensitive.
`country_code` is normalized to uppercase, and latitude/longitude are range
checked.

**Shipped behaviour worth knowing:**

- `POST /api/households/{id}/members/` creates a **PIN-protected profile**,
  not an account with credentials:

  ```json
  { "first_name": "Leo", "last_name": "Lawson", "pin": "4821",
    "avatar_color": "orange", "role": "child" }
  ```

  `first_name` and `pin` are required. The backend generates an internal
  username (`leo-lawson-3`: readable, for the admin and logs, never
  something to type) and gives the account an **unusable password**, so the
  profile exists only behind its PIN. Sending `username` or `password` for
  a child is a **400** (`child_credentials_not_allowed`) rather than a
  silently ignored field.

  The one exception is a second parent who should also be able to open the
  household's front door: pass `username` *and* `password` with
  `role: "parent"` and they get real credentials as well as a PIN.
- `POST /api/households/join/` sets the joiner's role to `child`; a parent can
  promote them afterwards via `PATCH /api/members/{id}/`. Note that a child
  cannot use the household login, so an account that joins this way reaches
  the app through the household's own login and its profile PIN from then
  on.
- Nobody can change **their own** role, parent included — that's what stops a
  child promoting themselves.
- `DELETE /api/members/{id}/` **detaches** the member (sets `household` to
  null) rather than deleting the account, so their XP ledger and mission
  history survive. A parent cannot remove themselves (**400**,
  `cannot_remove_self`).
- `DELETE /api/households/{id}/` likewise detaches every member instead of
  cascading.

## Calendar and events ✅

| Method | Path | Purpose | Role |
| --- | --- | --- | --- |
| GET, POST | `/api/events/` | List or create events (filter: `?start=`, `?end=`, `?member=`) | any / parent |
| GET, PATCH, DELETE | `/api/events/{id}/` | Manage a single event | any / parent |

`?start=` and `?end=` are inclusive `YYYY-MM-DD` bounds, interpreted in the
household's timezone — so a 23:30 local event on the 3rd is found by a query
for the 3rd, even though it is 05:30 UTC on the 4th. Omitting both defaults
to the current week; **weeks run Monday to Sunday (ISO 8601)**. Passing only
one of the two returns that single day, a reversed range is tolerated, and an
unparseable date falls back to the default week rather than erroring.

`?member=` accepts an id or `me` and matches on attendees.

**Event object**

```json
{
  "id": 12,
  "title": "Soccer practice",
  "description": "Bring the blue kit.",
  "location": "Civic Field",
  "starts_at": "2026-12-11T23:00:00Z",
  "ends_at": "2026-12-12T00:30:00Z",
  "all_day": false,
  "attendees": [3],
  "attendee_names": ["Maya"],
  "color": "#4F46E5",
  "created_by": 1
}
```

Attendees must belong to the caller's household. An event may have none,
which means it is for the whole household. `ends_at` before `starts_at` is a
**400**.

## Missions ✅

Renamed from tasks/chores. "Mission" is the single term across the API, the
database, and the UI — there are no `/api/tasks/` or `/api/chores/` routes.

| Method | Path | Purpose | Role |
| --- | --- | --- | --- |
| GET, POST | `/api/missions/` | List or create missions (filter: `?status=`, `?assignee=`, `?due_before=`) | any / parent |
| GET, PATCH, DELETE | `/api/missions/{id}/` | Manage a single mission | any / parent |
| POST | `/api/missions/{id}/complete/` | Assignee marks the mission done | assignee |
| POST | `/api/missions/{id}/approve/` | Parent approves and awards XP | parent |
| POST | `/api/missions/{id}/reject/` | Parent sends it back with a note | parent |

### Mission lifecycle

```
assigned ──POST /complete/──► pending_approval ──POST /approve/──► approved  (XP awarded)
   ▲                                   │
   └───────── POST /reject/ ───────────┘        (back to assigned, with a note)
```

`status` is one of `assigned`, `pending_approval`, `approved`, `rejected`,
`expired`. Status is **read-only** through `PATCH` — it only moves via the
three action endpoints, so XP can never be awarded by a direct field write.
There is a test named for that rule.

> `expired` is defined on the model but nothing sets it yet — it needs a
> scheduled sweep over `due_at`, which is not built.

Filters as shipped: `?status=` accepts a comma-separated list, and both
`?assignee=` and the ledger's `?member=` accept the literal `me` as well as
an id, so the client doesn't need its own id to ask for its own rows.

**Mission object**

```json
{
  "id": 42,
  "title": "Take out the recycling",
  "description": "Blue bin to the curb before 7am Thursday.",
  "assignee": 3,
  "assignee_name": "Maya",
  "xp_value": 25,
  "status": "pending_approval",
  "due_at": "2026-12-11T07:00:00Z",
  "completed_at": "2026-12-10T19:42:11Z",
  "approved_at": null,
  "approved_by": null,
  "rejection_note": null,
  "created_by": 1
}
```

**`POST /api/missions/{id}/approve/`** → `200` with the updated mission plus
the XP that moved:

```json
{
  "mission": { "id": 42, "status": "approved", "approved_by": 1, "...": "..." },
  "xp_awarded": 25,
  "member_xp_total": 480,
  "member_xp_balance": 230,
  "level": 4,
  "achievements_unlocked": [
    { "id": 7, "slug": "recycling-champion", "name": "Recycling Champion" }
  ]
}
```

> Shipped change: `member_xp_balance` was added alongside `member_xp_total`,
> so the UI can update both the level bar and the spendable total from one
> response. `achievements_unlocked` is always `[]` for now — the achievements
> engine is not built, but the key ships so the contract doesn't change when
> it lands.

Approving an already-approved mission returns **409**, so a double-tap on a
slow connection can't award XP twice. The approval reads the mission under
`SELECT FOR UPDATE`, so two genuinely concurrent requests can't both pass the
status check.

Approval also rejects the approver when they are the completer
(**403**, `self_approval_forbidden`) — a parent cannot approve their own
work, though a second parent can. Approving a mission with no assignee is a
**409**; there is nobody to award the XP to.

**`POST /api/missions/{id}/reject/`** takes `{ "note": "The bin's still full." }`
and returns the mission at `assigned` with `rejection_note` set.

## XP and progress ✅

XP is an append-only ledger. A member's balance is derived from it rather
than stored as a mutable counter, so every point is traceable to a mission,
a redemption, or a named parent adjustment.

| Method | Path | Purpose | Role |
| --- | --- | --- | --- |
| GET | `/api/members/{id}/xp/` | Current balance, lifetime earned, level, progress to next level | any member |
| GET | `/api/xp-events/` | The XP ledger (filter: `?member=`, `?since=`) | any member |
| POST | `/api/xp-events/` | Manual adjustment (bonus or penalty) | parent |

**`GET /api/members/3/xp/`**

```json
{
  "member": 3,
  "member_name": "Maya",
  "xp_balance": 230,
  "xp_lifetime": 480,
  "level": 4,
  "xp_into_level": 80,
  "xp_for_next_level": 150
}
```

`xp_balance` is spendable (lifetime earned minus redeemed). `xp_lifetime`
only ever grows and is what drives level and achievements — so spending
XP on a reward never costs a child a level they already earned.

**`POST /api/xp-events/`** (parent only) requires a reason, which keeps
manual grants auditable:

```json
{ "member": 3, "delta": 50, "reason": "Helped a neighbor shovel snow" }
```

A negative `delta` is a penalty. A single adjustment is capped at ±1000, a
zero delta is rejected, and a blank reason is rejected.

**Append-only, as shipped.** `/api/xp-events/` serves `GET` and `POST` only;
`PUT`, `PATCH` and `DELETE` all return **405**, in the Django admin too. A
correction is a new row with the opposite delta, so history is never
rewritten.

**How the two totals are derived.** `xp_lifetime` is the sum of *positive*
deltas; `xp_balance` is the sum of *all* deltas. That is what makes spending
XP cost a member their balance but never their level.

> Shipped note: `User.xp_total` and `User.xp_balance` are **caches** of this
> derivation, written in the same transaction as the ledger row so the two
> can't disagree (`xp_app/services.record_xp`). The ledger is the source of
> truth; a test asserts the caches match a re-derivation after every write.
> `xp_total` holds lifetime, which is what drives `level`.

## Rewards ✅

Full CRUD, parent-managed. Children can read the catalog and redeem.

| Method | Path | Purpose | Role |
| --- | --- | --- | --- |
| GET | `/api/rewards/` | List rewards (filter: `?available=true`, `?affordable=true`) | any member |
| POST | `/api/rewards/` | Create a reward | parent |
| GET | `/api/rewards/{id}/` | Retrieve a reward | any member |
| PUT, PATCH | `/api/rewards/{id}/` | Update a reward | parent |
| DELETE | `/api/rewards/{id}/` | Delete a reward | parent |
| POST | `/api/rewards/{id}/redeem/` | Spend XP on this reward | any member (own XP) |

**Reward object**

```json
{
  "id": 5,
  "name": "Friday movie pick",
  "description": "You choose what the family watches.",
  "xp_cost": 150,
  "icon": "popcorn",
  "stock": null,
  "is_active": true,
  "requires_approval": true,
  "affordable_for_me": true
}
```

`stock: null` means unlimited. `affordable_for_me` is computed per-caller so
the UI can grey out what a child can't afford without a second request.

Deleting a reward that has past redemptions **soft-deletes** it
(`is_active: false`) rather than cascading, so redemption history and the XP
ledger stay intact. That `DELETE` returns **200** with the updated reward;
deleting one with no history is a true delete and returns **204**.

The object also carries `is_available` (active *and* in stock), so the UI
doesn't have to combine the two flags itself.

## Reward redemptions ✅

| Method | Path | Purpose | Role |
| --- | --- | --- | --- |
| GET | `/api/redemptions/` | List redemptions (filter: `?member=`, `?status=`) | any member |
| GET | `/api/redemptions/{id}/` | Retrieve a redemption | `IsSelfOrParent` |
| POST | `/api/redemptions/{id}/approve/` | Parent approves the redemption | parent |
| POST | `/api/redemptions/{id}/deny/` | Parent denies it and refunds the XP | parent |
| POST | `/api/redemptions/{id}/fulfill/` | Mark it as delivered | parent |

Redemptions are created through `POST /api/rewards/{id}/redeem/`, never by
`POST /api/redemptions/`, so the XP debit and the record are written in one
atomic transaction.

### Redemption lifecycle

```
POST /rewards/{id}/redeem/  ──►  pending  ──approve──►  approved  ──fulfill──►  fulfilled
      (XP debited here)              │
                                     └──deny──►  denied   (XP refunded)
```

If the reward has `requires_approval: false`, redeeming lands straight in
`approved`. XP is debited at redemption time either way, and refunded in full
on `deny`, so a child can't spend the same points twice while a request sits
pending.

`POST /api/rewards/{id}/redeem/` returns **400** with
`code: "insufficient_xp"` if the balance is short, and **409** if the reward
is out of stock (`out_of_stock`) or inactive (`reward_inactive`). On success
it returns **201** with the redemption and the member's updated totals:

```json
{
  "redemption": { "id": 1, "status": "pending", "xp_spent": 150, "...": "..." },
  "xp_spent": 150,
  "member_xp_balance": 50,
  "member_xp_total": 200,
  "level": 2
}
```

**Atomicity.** Redeeming locks the reward row *and* the member row with
`SELECT FOR UPDATE` inside one transaction, so two concurrent redemptions
cannot both read the same balance and both succeed. This is covered by
threaded tests against real PostgreSQL
(`reward_app/test_concurrency.py`) which were confirmed to fail when the
locks are removed — without them, two threads each spend 100 XP from a 150
balance, and three threads all claim the last unit of stock.

**Denying refunds in full and restocks.** `deny` returns the refunded amount
and the member's updated totals, and puts the unit back on the shelf. A
fulfilled redemption cannot be refunded (**409**, `already_fulfilled`), and a
second `deny` is a **409** that refunds nothing.

> Shipped change, and an economy fix worth recording: **refunds do not count
> toward lifetime XP.** `xp_lifetime` sums positive deltas *excluding*
> `source: "refund"`. Counting them would let a redeem-then-deny loop mint
> lifetime XP from nothing and farm levels and badges indefinitely; a test
> runs that loop six times and asserts lifetime, level and balance are all
> unchanged.

> Shipped change: a **child sees only their own redemptions** in
> `GET /api/redemptions/`, while a parent sees the whole household. That is
> the list-level reading of the `IsSelfOrParent` rule the detail route
> already specified.

## Achievements ✅

Badges unlocked by milestones — mission counts, streaks, lifetime XP, levels.
Evaluated server-side on every mission approval; the MVP ships a fixed
catalog defined in code, so there are no write routes yet.

The catalog lives in `achievement_app/catalog.py` and is seeded into the
database by a re-runnable data migration keyed on `slug`, so each badge has a
stable id for `/api/achievements/{id}/` while the criteria stay reviewable in
version control. Editing the catalog and re-running the migration updates the
definitions without disturbing who has earned what.

Criteria types the engine understands:

| `type` | Measures | Extra keys |
| --- | --- | --- |
| `mission_count` | Approved missions assigned to the member | `tag` narrows it to one category |
| `lifetime_xp` | Lifetime XP earned | — |
| `level` | Level reached | — |
| `streak` | Longest run of consecutive days with an approved mission | — |

`mission_count` with a `tag` needed a **`tag` field on missions**, which was
added for this. It is a free-form category (`"recycling"`, `"kitchen"`),
writable by a parent on create or update, and matched case-insensitively.

Because badges key off **lifetime** XP, spending never revokes one.

| Method | Path | Purpose | Role |
| --- | --- | --- | --- |
| GET | `/api/achievements/` | The full badge catalog (filter: `?member=` for earned state) | any member |
| GET | `/api/achievements/{id}/` | A single badge and its criteria | any member |
| GET | `/api/members/{id}/achievements/` | Badges a member has earned | any member |

**Achievement object**

```json
{
  "id": 7,
  "slug": "recycling-champion",
  "name": "Recycling Champion",
  "description": "Complete 10 recycling missions.",
  "icon": "recycle",
  "tier": "silver",
  "criteria": { "type": "mission_count", "tag": "recycling", "threshold": 10 },
  "earned": true,
  "earned_at": "2026-12-10T19:42:11Z",
  "progress": { "current": 10, "target": 10 }
}
```

`progress` is included for unearned badges too, which is what makes the
"3 more to go" UI possible without client-side math.

Newly unlocked badges are also returned inline on the mission approval
response, so the UI can fire a celebration without polling for it. They are
returned in the compact `{id, slug, name}` form, and only on the call that
actually unlocked them — a later approval does not repeat them.

`?member=` accepts an id or the literal `me`, and only reaches members of the
caller's household; an id outside it yields `earned: false` and
`progress: null` rather than leaking anything.

## Shopping and lists ✅

| Method | Path | Purpose | Role |
| --- | --- | --- | --- |
| GET, POST | `/api/lists/` | List or create lists | any / parent |
| GET, PATCH, DELETE | `/api/lists/{id}/` | Manage a single list | any / parent |
| GET, POST | `/api/lists/{id}/items/` | List or add items | any member |
| PATCH, DELETE | `/api/list-items/{id}/` | Update or remove an item | any member |

Children can add and check off items but cannot create or delete a whole
list — that is the one place a child writes to a shared surface.

Checking an item off stamps `done_at` and `done_by`; unchecking clears both.
A list reports `item_count` and `done_count` so the UI can show progress
without fetching the items. Items are created only through
`/api/lists/{id}/items/`, so the parent list and household are always set
together; `POST /api/list-items/` is a **405**. Deleting a list cascades to
its items.

> **Note:** this section was "shopping, groceries, to-do" before the rename.
> Personal to-dos are now [missions](#missions); lists are for things you
> buy, not things you do.

## Meal planning ✅

| Method | Path | Purpose | Role |
| --- | --- | --- | --- |
| GET, POST | `/api/meals/` | List or create planned meals (filter: `?week=`, `?start=`, `?end=`, `?all=`) | any / parent |
| GET, PATCH, DELETE | `/api/meals/{id}/` | Manage a single meal | any / parent |

`slot` is one of `breakfast`, `lunch`, `dinner`, `snack`, and a household may
plan **one meal per slot per day** — a clash is a **400** on `slot`, not a
database error. Editing a meal does not clash with itself, and two households
may of course plan the same slot on the same day.

`?week=` accepts **any** date in the wanted week and returns that Monday to
Sunday, so a client can simply send today. Omitting every filter returns the
current week; `?all=true` returns the whole plan.

## Notes and announcements ✅

| Method | Path | Purpose | Role |
| --- | --- | --- | --- |
| GET, POST | `/api/notes/` | List or create household notes (filter: `?pinned=`, `?include_expired=`) | any / parent |
| GET, PATCH, DELETE | `/api/notes/{id}/` | Manage a single note | any / parent |

Pinned notes sort to the top. A note may carry `expires_at`; expired notes
drop off the board by default and are still retrievable with
`?include_expired=true`, which is what makes a time-limited announcement
possible without a cleanup job. Each note reports `is_expired` and
`created_by_name`.

## Weather ✅

Backed by [Open-Meteo](https://open-meteo.com/en/docs) — free, no API key, no
attribution requirement for non-commercial use. The browser never calls
Open-Meteo directly; the Django layer proxies it so responses can be cached,
normalized, and kept consistent across every family member's screen.

| Method | Path | Purpose | Role |
| --- | --- | --- | --- |
| GET | `/api/weather/current/` | Current conditions for the household location | any member |
| GET | `/api/weather/forecast/` | Multi-day forecast (`?days=` 1–16, default 7) | any member |
| GET | `/api/weather/locations/?q=` | Search for a location when setting up the household | parent |

Location comes from the household's `latitude`, `longitude`, and `timezone`.
Both weather routes accept `?latitude=` and `?longitude=` to override, which
is what the setup screen uses to preview before saving.

**Upstream call**

```
GET https://api.open-meteo.com/v1/forecast
      ?latitude=39.7392&longitude=-104.9847
      &current=temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m
      &daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset
      &forecast_days=7
      &temperature_unit=fahrenheit
      &timezone=America/Denver
```

**`GET /api/weather/current/`** — we flatten Open-Meteo's parallel-array
format and resolve the WMO `weather_code` to text and an icon server-side, so
the frontend never ships a code lookup table:

```json
{
  "location": { "label": "Denver, Colorado", "timezone": "America/Denver" },
  "observed_at": "2026-12-08T09:30:00-07:00",
  "temperature": 24.1,
  "apparent_temperature": 18.0,
  "unit": "F",
  "is_day": true,
  "weather_code": 0,
  "condition": "Clear sky",
  "icon": "sun",
  "cached": true,
  "fetched_at": "2026-12-08T16:28:04Z"
}
```

**`GET /api/weather/forecast/?days=7`**

```json
{
  "location": { "label": "Denver, Colorado", "timezone": "America/Denver" },
  "days": [
    {
      "date": "2026-12-08",
      "high": 36.1,
      "low": 15.7,
      "weather_code": 0,
      "condition": "Clear sky",
      "icon": "sun",
      "precipitation_probability": 0,
      "sunrise": "2026-12-08T07:11:00-07:00",
      "sunset": "2026-12-08T16:36:00-07:00"
    }
  ],
  "unit": "F",
  "cached": false,
  "fetched_at": "2026-12-08T16:28:04Z"
}
```

**`GET /api/weather/locations/?q=Denver`** proxies
`https://geocoding-api.open-meteo.com/v1/search?name=Denver&count=5` and
returns trimmed results (`name`, `admin1`, `country_code`, `latitude`,
`longitude`, `timezone`) for the household setup picker. `?q=` needs at
least two characters (**400**, `query_too_short`).

**Shipped notes:**

- Both weather responses carry `stale` alongside `cached`, so the UI can
  distinguish "from cache" from "the provider is down and this is the last
  good copy".
- A household with no `latitude`/`longitude` gets **400**
  (`location_not_set`) rather than a confusing upstream error. Out-of-range
  coordinates are **400** (`invalid_coordinates`).
- `?days=` outside 1–16 is **400** (`invalid_days`); a non-numeric value
  falls back to the default 7.
- Location search is parent-only, matching the setup flow it exists for.

## Holidays ✅

Backed by [Nager.Date](https://date.nager.at/API) — free, no API key.

> ⚠️ **Use API v4, not v3.** Nager.Date v3 is announced end-of-life on
> **2027-01-31**. v3's shape is `/api/v3/PublicHolidays/{year}/{countryCode}`;
> v4's is `/api/v4/Holidays/{countryCode}/{year}` — note the **reversed path
> order** and the renamed response fields (`nationalHoliday` replaces
> `global`, `subdivisionCodes` replaces `counties`, `holidayTypes` replaces
> `types`, and `localName` is gone). Building against v3 would mean a
> rewrite within weeks of submission.

| Method | Path | Purpose | Role |
| --- | --- | --- | --- |
| GET | `/api/holidays/` | Holidays for a year (`?year=`, `?country=`) | any member |
| GET | `/api/holidays/upcoming/` | The next N holidays (`?limit=`, default 5) | any member |

`?country=` defaults to the household's `country_code`; `?year=` defaults to
the current year in the household timezone.

**Upstream call**

```
GET https://date.nager.at/api/v4/Holidays/US/2026
```

v4 field names are normalized on the way out, so the client never sees the
v3/v4 split: `nationalHoliday` becomes `national`, `subdivisionCodes` becomes
`subdivision_codes`, `holidayTypes` becomes `types`, `countryCode` becomes
`country_code`.

`/api/holidays/upcoming/` adds `days_away` to each entry and **looks into
next year** when the current one is exhausted, so a query in late December
still returns five holidays rather than an empty list. `?country=` must be a
two-letter code (**400**, `invalid_country`) and `?year=` must be a sensible
number (**400**, `invalid_year`).

**`GET /api/holidays/upcoming/?limit=3`** — we filter to public holidays,
drop observances the family doesn't get a day off for, and resolve
`days_until` server-side against the household timezone:

```json
{
  "country_code": "US",
  "holidays": [
    {
      "date": "2026-12-25",
      "name": "Christmas Day",
      "national": true,
      "types": ["Public", "Bank"],
      "days_until": 17
    },
    {
      "date": "2027-01-01",
      "name": "New Year's Day",
      "national": true,
      "types": ["Public", "Bank"],
      "days_until": 24
    }
  ],
  "cached": true,
  "fetched_at": "2026-12-08T03:00:00Z"
}
```

Because v4's `Holidays/{country}/{year}` is year-scoped, `upcoming/` near
year-end fetches both the current and next year and merges them — the example
above crosses from 2026 into 2027.

## Caching external API responses ✅

Redis sits in front of both providers. Neither Open-Meteo nor Nager.Date
requires a key, but both rate-limit by IP — and a wall-mounted family
dashboard polling every minute from four devices would hit those limits
fast. Caching is what makes polling viable.

| Cache key | TTL | Why |
| --- | --- | --- |
| `weather:current:{lat}:{lon}` | 10 min | Open-Meteo updates every 15 min; refreshing faster buys nothing |
| `weather:forecast:{lat}:{lon}:{days}` | 60 min | Daily highs/lows barely move within an hour |
| `weather:geocode:{query}` | 7 days | Place coordinates are effectively static |
| `holidays:{country}:{year}` | 24 h | A fixed annual list; a day-long TTL is generous |

Coordinates are rounded to 2 decimals (~1 km) in the key so that
near-identical locations share a cache entry.

### Rules

- **Cache on read, keyed by upstream request, not by user.** Four family
  members looking at the dashboard produce one upstream call, not four.
- **Serve stale on failure.** If the provider errors or times out, return the
  last good value with `"cached": true` and a `stale: true` flag rather than
  failing the dashboard. Only return **503** when nothing is cached at all.
- **Short timeouts.** 5s connect/read to the provider. A slow third party must
  never hold a Django worker hostage.
- **Never cache household data in Redis for the MVP.** Only external provider
  responses. Keeps the invalidation story trivial: nothing we own goes in.
- **Cache misses are invisible to the client.** Both response shapes carry
  `cached` and `fetched_at` so the UI can show "updated 4 minutes ago", but
  the contract is identical either way.

**Shipped:** Django's built-in `django.core.cache.backends.redis.RedisCache`
is the `CACHES` backend (Django 4.0+ ships Redis support, so the extra
`django-redis` dependency was not needed), pointed at `REDIS_URL`, with a
`redis` service in `docker-compose.yml`.

A degraded Redis does not take the API down: every cache read and write is
wrapped, and a failure falls through to a live upstream call rather than
erroring. Two tests assert this by making `cache.get` and `cache.set` raise.

All of the rules above are covered by tests with the provider mocked —
nothing in the suite touches the network. Stale-on-failure is implemented
with a second `:last-good` key held for 12× the fresh TTL.

## Real-time updates (polling)

No WebSockets in the MVP. No Django Channels, no ASGI server, no Redis
pub/sub layer — plain WSGI, which is also simpler to deploy on EC2. The
frontend polls.

| View | Interval | Notes |
| --- | --- | --- |
| Mission board | 30 s | The liveliest surface — approvals land here |
| Dashboard (XP, announcements) | 60 s | |
| Calendar, meals, lists | 120 s | |
| Weather | 10 min | Matches the cache TTL; polling faster only re-serves cache |
| Holidays | on mount | Effectively static |

Polling discipline:

- **Pause when the tab is hidden** (`document.visibilityState`) and refetch
  immediately on focus. A background tab should cost nothing.
- **Support `ETag` / `If-None-Match`** on list endpoints so an unchanged
  mission board is a **304** with no body.
- **Back off on failure** — double the interval on each consecutive error, up
  to 5 minutes, and reset on success.
- **Refetch after every mutation** rather than waiting for the next tick, so
  the actor sees their own change instantly and the delay only ever applies
  to other people's changes.

The jump to WebSockets is in [Future features](#websockets-and-push); the
polling intervals above are deliberately chosen so the product feels live
enough without it.

## MVP build order

1. ✅ Auth, households, members, role permissions, household scoping
2. ✅ Missions + completion/approval + XP ledger
3. ✅ Rewards + redemptions
4. ✅ Achievements
5. ✅ Calendar, lists, meals, announcements
6. ✅ Weather + holidays + Redis caching
7. ⬜ Polling and ETags — **not built.** Clients can poll at the intervals
   above today; what is missing is `ETag`/`If-None-Match` support, so an
   unchanged list is a full 200 rather than a 304. This is a bandwidth
   optimization, not a correctness gap.

Steps 1–3 are the differentiator and the demo. Step 5 is familiar CRUD and
can be parallelized. Step 6 is self-contained and safe to cut under time
pressure — every other feature works without it.

---

# Part 2 — Future features

Nothing here is required to ship. Listed roughly in the order we'd pick it up.

## Recurring missions

The biggest known gap. Real chores repeat, and the MVP makes a parent
re-create "take out the trash" weekly.

| Method | Path | Purpose |
| --- | --- | --- |
| GET, POST | `/api/mission-templates/` | Recurring mission definitions |
| GET, PATCH, DELETE | `/api/mission-templates/{id}/` | Manage a template |
| POST | `/api/mission-templates/{id}/skip/` | Skip the next occurrence |

Templates spawn concrete missions on a schedule (`daily`, `weekly`,
`school_days`, custom). Needs Celery Beat or a management command on cron.

## Streaks and leaderboards

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/members/{id}/streak/` | Current and longest completion streak |
| GET | `/api/leaderboard/` | Household ranking (`?period=week\|month\|all`) |

Deferred because streaks need a daily job to break them, and a leaderboard
across siblings of different ages is a design problem before it's a code one.

## Mission marketplace

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/missions/open/` | Unassigned missions any child can claim |
| POST | `/api/missions/{id}/claim/` | Claim an open mission |
| POST | `/api/missions/{id}/release/` | Give it back |

## Custom achievements

CRUD on `/api/achievements/` for parent-defined badges, plus a rules engine
for criteria. The MVP's code-defined catalog is the stepping stone.

## Multi-household support

Drop the one-household limit: blended families, grandparents, shared custody.
Requires `?household=` on every list route, an active-household switcher on
`/api/auth/me/`, and per-household roles (parent in one, guest in another).
The schema already carries a `household` FK on every model, so this is a
permissions and routing change, not a migration of user data.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/auth/me/active-household/` | Switch the active household |
| DELETE | `/api/members/{id}/leave/` | Leave a household |

## Authentication and accounts

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/auth/password/change/` | Change password with the current one |
| POST | `/api/auth/password/reset/` | Request a reset email |
| POST | `/api/auth/password/reset/confirm/` | Complete the reset |
| POST | `/api/auth/kid-login/` | PIN or avatar login for young children |

Kid-friendly login matters for the wall tablet — a 7-year-old shouldn't type
a password. A short household-scoped PIN exchanged for a normal DRF token
keeps the auth model unchanged.

If sessions ever need to expire or run across native apps, that is the point
to revisit JWT. `TokenAuthentication` is the right call for the MVP; it is not
necessarily right forever.

## Calendar enhancements

| Method | Path | Purpose |
| --- | --- | --- |
| GET, POST | `/api/events/{id}/recurrence/` | RFC 5545 `RRULE` support |
| GET | `/api/calendar/feed/` | Unified feed: events + holidays + mission due dates |
| GET | `/api/calendar/export.ics/` | iCalendar export |
| POST | `/api/calendar/import/` | Import from Google Calendar / `.ics` |

The unified feed is where holidays stop being a separate widget and become
calendar entries.

## Holiday enhancements

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/holidays/long-weekends/` | Nager.Date long-weekend data for trip planning |
| GET | `/api/holidays/countries/` | Supported-country picker for non-US households |

Also: subdivision filtering (`US-CO`) so Colorado households don't see
holidays observed only in Connecticut.

## Notifications

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/notifications/` | In-app notification feed |
| POST | `/api/notifications/{id}/read/` | Mark read |
| GET, PATCH | `/api/notifications/preferences/` | Per-member delivery settings |
| POST | `/api/devices/` | Register a device for push |

## WebSockets and push

Replace polling with Django Channels over Redis: live mission approvals, XP
animations the whole family sees at once, a dashboard that never goes stale.

| Channel | Events |
| --- | --- |
| `household.{id}.missions` | created, completed, approved, rejected |
| `household.{id}.xp` | awarded, redeemed, level up |
| `household.{id}.announcements` | created |

Polling stays as the fallback for clients that can't hold a socket, which is
why the MVP's `ETag` support is worth building now rather than throwing away.

## Media and personalization

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/members/{id}/avatar/` | Upload an avatar image |
| POST | `/api/missions/{id}/proof/` | Photo proof of a completed mission |
| POST | `/api/rewards/{id}/image/` | Reward artwork |

Needs S3 and a media pipeline; photo proof of chores is the most-requested
feature in comparable apps and a strong Phase 2 lead.

## Analytics

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/reports/missions/` | Completion rates by member and period |
| GET | `/api/reports/xp/` | XP earned vs. redeemed over time |
| GET | `/api/reports/household/` | Dashboard summary |

---

## Resolved decisions

| Question | Decision |
| --- | --- |
| Token strategy | DRF `TokenAuthentication` with `Authorization: Token <token>`. No JWT, no refresh endpoint. |
| Multi-household membership | One household per user in the MVP; 409 on a second. Schema is multi-household-ready. |
| Real-time push | Polling with `ETag`/304 for the MVP. WebSockets deferred to Phase 2. |
| Event recurrence (`RRULE`) | Not in the MVP. Recurring *missions* come first — they matter more to this product than recurring events. |
| Terminology | "Mission" everywhere. No `tasks` or `chores` routes. |
| XP storage | Append-only ledger; balance derived. No mutable counter. |

## Open questions

- **Level curve.** Flat (100 XP/level), linear (`100 × level`), or
  escalating? Affects whether a 6-year-old ever catches a 12-year-old.
- **Who sets `xp_value`?** Parent-chosen per mission, or suggested defaults
  by category so pricing stays consistent between siblings?
- **Can a child see a sibling's XP balance?** The matrix currently says yes.
  Worth checking — it may create friction we don't want to design in.
- **Mission deletion after approval.** Blocked, or allowed with the XP event
  retained? Leaning blocked, to keep the ledger honest.
- **Expiry.** Do overdue missions auto-expire, and does expiring cost XP?
  Needs a scheduled job either way.
- **Timezone source of truth.** Household-level only, or per-member override
  for split-custody families?
- **Rate limiting.** Do we need DRF throttling in the MVP, or is Redis
  caching enough to protect the upstream providers?
