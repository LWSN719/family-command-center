from django.utils import timezone

from .models import HouseholdSession


HEADER = "X-Household-Session"


def open_session(user):
    return HouseholdSession.objects.create(
        household=user.household,
        opened_by=user
    )


def session_from_request(request):
    key = request.headers.get(HEADER, "").strip()

    if not key:
        return None

    sessions = HouseholdSession.objects.select_related(
        "household", "opened_by"
    )

    session = sessions.filter(key=key).first()

    if session is None:
        return None

    if session.is_expired:
        session.delete()
        return None

    if session.household_id is None:
        if session.opened_by.household_id:
            session.household_id = session.opened_by.household_id

            session.save(
                update_fields=["household", "last_used_at"]
            )

            return session

    HouseholdSession.objects.filter(pk=session.pk).update(
        last_used_at=timezone.now()
    )

    return session


def close_sessions_for_request(request):
    key = request.headers.get(HEADER, "").strip()

    if not key:
        return 0

    deleted, _ = HouseholdSession.objects.filter(key=key).delete()

    return deleted