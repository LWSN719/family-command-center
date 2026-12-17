"""Reading and writing the household session.

The session key travels in its own header, ``X-Household-Session``, not in
``Authorization``. That is the whole trick behind keeping household
authentication separate from profile authorization:

* ``Authorization: Token ...`` identifies the **active profile**. DRF turns
  it into ``request.user``, and every permission check in the app -- parent
  versus child, household scoping -- is decided from it.
* ``X-Household-Session: ...`` only proves the household's password was
  entered. Nothing reads it except the three picker views in
  ``user_app.views``, so it cannot stand in for a profile anywhere.

A request can carry both (inside the app, where "switch profile" needs the
session), one, or neither.
"""

from django.utils import timezone

from .models import HouseholdSession

HEADER = "X-Household-Session"


def open_session(user):
    """Start a household session for an account that just authenticated."""
    return HouseholdSession.objects.create(
        household=user.household, opened_by=user
    )


def session_from_request(request):
    """The live session this request carries, or None.

    An expired session is deleted as it is found, so a stale key behaves
    exactly like an unknown one.
    """
    key = request.headers.get(HEADER, "").strip()
    if not key:
        return None

    session = (
        HouseholdSession.objects.select_related("household", "opened_by")
        .filter(key=key)
        .first()
    )
    if session is None:
        return None

    if session.is_expired:
        session.delete()
        return None

    # A session opened before its account had a household -- straight after
    # registering -- adopts the household as soon as one is created or
    # joined. Without this the picker would still be showing one profile
    # after the household had been set up around it.
    if session.household_id is None and session.opened_by.household_id:
        session.household_id = session.opened_by.household_id
        session.save(update_fields=["household", "last_used_at"])
        return session

    # auto_now keeps the idle timeout honest; save only this field so two
    # tabs cannot clobber each other's rows.
    HouseholdSession.objects.filter(pk=session.pk).update(
        last_used_at=timezone.now()
    )
    return session


def close_sessions_for_request(request):
    """Delete the session this request carries, if any. Returns a count."""
    key = request.headers.get(HEADER, "").strip()
    if not key:
        return 0
    deleted, _ = HouseholdSession.objects.filter(key=key).delete()
    return deleted
