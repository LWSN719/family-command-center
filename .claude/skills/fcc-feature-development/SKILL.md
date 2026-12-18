---
name: fcc-feature-development
description: Conventions for building a feature in the Family Command Center codebase — Django app layout, household-scoped viewsets, parent/child permissions, serializer rules, the React service layer, and how to run the tests. Use this before adding or changing a Django app, model, serializer, viewset, URL route, React page, or service module in this repository, and before writing tests for any of them. Also use it when a change touches XP, missions, rewards, redemptions, profile PINs, or the two-stage authentication flow, because those carry rules that are easy to break silently.
---

# Building a feature in Family Command Center

FCC is a household coordination app: one household signs in, then each
member picks their own profile and enters a four-digit PIN. Members earn
XP for completing missions and spend it on rewards.

The rules below are not general Django advice. They are the specific
invariants this codebase already relies on, and most of them fail quietly
rather than loudly when broken — a cross-household leak returns data
instead of raising, and a serializer that forgets a field makes a button
appear that the API will then refuse.

**Read the neighbouring implementation before writing a new one.**
`mission_app` and `reward_app` are the reference apps; both are complete
and both are covered by tests.

---

## 1. Architecture at a glance

```
backend/
  config/          settings, settings_prod, settings_test, urls, pagination
  household_app/   Household, Member routes, permissions.py, mixins.py  <- shared
  user_app/        custom User, PINs, household sessions, auth views
  mission_app/     Mission
  reward_app/      Reward, Redemption
  xp_app/          XPEvent, the XP ledger and services
  achievement_app/ Achievement, MemberAchievement
  calendar_app/ list_app/ meal_app/ note_app/    household surfaces
  integration_app/ Open-Meteo + Nager.Date proxies, Redis caching
frontend/src/
  services/        the ONLY place that talks to the API
  context/         AuthContext, authStage
  pages/ components/ layouts/ styles/
```

One Django app per domain concept. A new concept gets a new app, with
`models.py`, `serializers.py`, `views.py`, `urls.py`, `tests.py`, and
`services.py` when it has business logic worth isolating.

Register the app in `INSTALLED_APPS` and mount it in `config/urls.py`
under the `/api/` prefix, following the existing lines.

---

## 2. Household isolation — the rule that matters most

**Every household-owned model carries a `household` FK, and every
queryset is filtered by it.** Do not re-implement this per app. Inherit:

```python
from household_app.mixins import HouseholdScopedViewSet

class ThingViewSet(HouseholdScopedViewSet):
    queryset = Thing.objects.all()
    serializer_class = ThingSerializer
    permission_classes = [IsHouseholdMember]
```

`HouseholdScopedViewSet` (in `household_app/mixins.py`) does two things:

- filters `get_queryset()` to `household_id=request.user.household_id`
- binds `perform_create()` to the caller's household, **ignoring any
  `household` in the request body**

Consequences you must preserve:

- A record in another household **404s, it does not 403.** That is
  deliberate: a 403 would confirm the record exists. Never add an object
  permission that turns one into the other.
- Never trust `household` from request data. Never filter on a
  household id taken from a query parameter.
- If a viewset needs extra filtering (status, assignee), call
  `super().get_queryset()` first and narrow it, as `MissionViewSet` does.

For surfaces that everyone reads and only parents change — the calendar,
lists, meals, notes — use `ParentWritesViewSet` instead. It adds the
parent check to create/update/partial_update/destroy in one place.

---

## 3. Roles and permissions

Two roles: `parent` and `child`. They live on the user, not on a group.

Use the helpers in `household_app/permissions.py` rather than comparing
strings inline:

| Need | Use |
| --- | --- |
| Caller is in a household | `IsHouseholdMember` |
| Caller is a parent | `IsParent`, or `is_parent(user)` |
| Everyone reads, parents write | `IsParentOrReadOnly` |
| The member themselves, or a parent | `IsSelfOrParent` |

When a check has to happen inside a method, return a structured error
rather than raising:

```python
def _require_parent(self):
    if not is_parent(self.request.user):
        return Response(
            {"detail": "Only a parent can do that.",
             "code": "parent_role_required"},
            status=status.HTTP_403_FORBIDDEN,
        )
    return None

def create(self, request, *args, **kwargs):
    return self._require_parent() or super().create(request, *args, **kwargs)
```

Rules already enforced that a new feature must not undermine:

- **Nobody approves their own work.** `MissionViewSet.approve` refuses
  when `(completed_by or assignee) == request.user`, even for a parent.
- **Nobody promotes themselves.** Role changes are parent-only and never
  self-applied (`MemberViewSet.perform_update`).
- **A parent may not reset another parent's PIN.** Two adults are peers.
- **A child sees only their own progress.** `MemberSerializer` returns
  `None` for `level`, `xp_total` and `xp_balance` when a child looks at
  anyone else.

---

## 4. Authentication: two stages, two credentials

This is not a standard DRF token setup. Do not add JWT, sessions for the
API, or a second token scheme.

```
POST /api/auth/login/            username + password
  -> household_session  (lists profiles, lets someone try a PIN. Nothing else.)

POST /api/auth/profiles/<id>/select/   household session + 4-digit PIN
  -> token              (the ACTIVE PROFILE. Every permission is decided from this.)
```

- `Authorization: Token <...>` — who is using the app right now.
- `X-Household-Session: <...>` — only that the household password was
  typed at some point.

Only `Login`, `Profiles`, `SelectProfile` and `SetProfilePin` accept the
household session, and they set `authentication_classes = []` because
there is no `request.user` at that point. **No other view may accept it.**
If a new endpoint needs to work before a profile is chosen, that is a
design question, not a header question — raise it rather than widening
the session's reach.

Switching profiles revokes the active token and keeps the household
session. Signing out destroys both.

---

## 5. Serializers

- Derive from `ModelSerializer` and list `fields` **explicitly**. Never
  use `__all__`: it leaks a column the moment someone adds one.
- Put server-controlled state in `read_only_fields`: `id`, `status`,
  lifecycle timestamps, `approved_by`, `completed_by`, XP totals.
- **A field the client must branch on has to be in `fields`.** The bug
  this rule exists for: `completed_by` was read-only in the model but
  absent from `MissionSerializer.fields`, so the UI could not tell which
  missions a given parent was allowed to approve and offered a button
  that came back 403. If the frontend needs to predict a permission
  decision, serialize the input to that decision.
- Keep validation that depends on the household in the view or a service,
  not in the serializer — the serializer does not reliably know the caller.

---

## 6. XP is a ledger, never a counter

`user.xp_total` and `user.xp_balance` are **derived**. Do not assign to
them, and do not `F()`-increment them.

Every change goes through `xp_app.services`:

| Function | Use |
| --- | --- |
| `record_xp(member, delta, reason, source, ...)` | write one ledger entry and re-derive totals |
| `computed_totals(member)` | `(lifetime, balance)` from the ledger |
| `member_xp_summary(member)` | balance, lifetime, level, progress into level |
| `recalculate_member_xp(member)` | re-derive after a manual correction |
| `progress_for_xp(xp)` | the level curve |

There is no `grant_xp`. Spending goes through `reward_app.services.redeem`
and refunds through `refund`; there is no separate refund endpoint
because `deny` already refunds.

Anything that moves XP must be inside `transaction.atomic()` with
`select_for_update()` on the row being changed. Two taps on a slow
connection are a real case, and `reward_app/test_concurrency.py` exists
because of it — those tests run real threads against real PostgreSQL and
were validated by removing the locks and watching them fail.

The level curve is backend business logic. **Do not reimplement it in
JavaScript.** If the frontend needs progress-into-level, call
`GET /api/members/{id}/xp/`.

---

## 7. REST conventions

- Resources are plural nouns registered on a `DefaultRouter`:
  `/api/missions/`, `/api/rewards/`, `/api/redemptions/`.
- State transitions are `@action(detail=True, methods=["post"])`
  sub-resources: `/api/missions/{id}/approve/`, not a `PATCH` with a
  magic status string.
- A fixed route that could be swallowed by a router pk must be declared
  **before** `include(router.urls)` — see `households/join/` and
  `holidays/upcoming/`.
- Status codes carry meaning here:

  | Code | Means |
  | --- | --- |
  | 201 | created |
  | 204 | deleted, no body |
  | 400 | malformed input |
  | 401 | not authenticated |
  | 403 | authenticated, not allowed |
  | 404 | not found **or not yours** |
  | 409 | valid request, wrong state (already approved, already completed) |
  | 429 | rate limited (PIN lockout) — send `Retry-After` |
  | 503 | upstream provider down |

- Every error body is `{"detail": "...", "code": "snake_case_code"}`.
  The frontend branches on `code`, never on the prose.

---

## 8. External APIs

Open-Meteo (weather, geocoding) and Nager.Date (holidays) are called
**server-side only**, from `integration_app/providers.py`, with
`requests` and a 5-second timeout. The browser never calls them directly.

Every upstream call goes through `cached_fetch`, which:

- caches in Redis keyed by **the upstream request, never by user** — four
  members on one dashboard produce one upstream call
- keeps a `:last-good` copy at 12× the TTL and serves it flagged `stale`
  when upstream fails
- raises `ProviderUnavailable` (→ 503) only when nothing is cached
- survives a degraded Redis by falling through to a live call

Rounding coordinates to 2 decimal places (`round_coord`) is what makes
nearby members share a cache entry. Keep it.

A new integration follows the same shape. Do not add an API that needs a
paid key or that would put a secret in the frontend bundle.

---

## 9. Frontend

**`services/` is the only place that talks to the API.** Pages and
components import service functions; they never import `axios` and never
build a URL.

```js
// services/thingService.js
import api from "./api";

export const getThings = async (filters = {}) => {
    const response = await api.get("things/", { params: filters });
    return response.data;
};
```

- `services/api.js` is the shared axios client. Its interceptor attaches
  both credentials. `baseURL` is the relative `/api/` — Vite proxies it in
  development and a reverse proxy serves it in production. Do not change
  it to an absolute URL.
- A service returns `response.data`, not the response.
- Where the API's status code carries meaning, decode it in the service
  rather than in the component — `deleteReward` returns
  `{deleted, reward}` so callers need not know that 204 is a hard delete
  and 200 is a soft one.
- Auth state lives in `context/AuthContext.jsx`; stages in
  `context/authStage.js`. Routes are gated in `App.jsx` by stage.
- Styling: every custom class lives in `@layer components` across
  `styles/`, so a Tailwind utility on the same element always wins.
  Extend the shared stylesheet; do not add repetitive inline styles.
  Tokens are in `styles/tokens.css`. Gold (`--color-xp`) means XP and
  nothing else.

**The backend enforces permissions; the frontend only mirrors them.**
Hiding a button is a courtesy, never a control. Every rule in §3 must
hold against a direct API call.

---

## 10. Testing

```bash
cd backend
.venv/bin/python manage.py test --settings=config.settings_test
```

`config.settings_test` swaps in MD5 hashing and a locmem cache. It needs
the PostgreSQL container up and the database user to have `CREATEDB`.

Run the whole suite, not just your app — the shared mixins mean a change
in `household_app` can break four others.

For a new household-scoped model, the test floor is:

1. a member of another household gets **404**, not 403
2. a child cannot perform the parent-only writes
3. the happy path returns the right status code
4. the wrong-state transition returns **409**
5. anything touching XP asserts the resulting balance **and** the ledger

Mock upstream HTTP in integration tests — never call Open-Meteo or
Nager.Date from a test.

Frontend:

```bash
cd frontend
npx eslint src      # must be clean
npm run build       # must succeed
```

---

## 11. Things not to do

- Do not introduce JWT, or a second auth scheme of any kind.
- Do not add a paid dependency, or a service that needs a key the
  frontend would have to hold.
- Do not read, print or commit `.env`. Configuration comes from
  `os.environ` with the template kept current in `.env.example`.
- Do not write migrations by hand; generate them, then read them before
  applying.
- Do not reset or drop the development database. Existing households,
  members, missions, XP history and achievements are real test data.
- Do not weaken a 404 into a 403 to make debugging easier.
