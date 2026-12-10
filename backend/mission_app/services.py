"""Mission housekeeping."""

from django.utils import timezone

from .models import Mission


def expire_overdue_missions(now=None, household=None):
    """Mark past-due missions expired.

    Only missions still open are swept: one waiting for approval has been
    done, and one already approved or rejected is settled. Returns the
    number of rows changed.
    """
    now = now or timezone.now()
    queryset = Mission.objects.filter(
        status__in=[Mission.ASSIGNED, Mission.REJECTED],
        due_at__isnull=False,
        due_at__lt=now,
    )
    if household is not None:
        queryset = queryset.filter(household=household)
    return queryset.update(status=Mission.EXPIRED, updated_at=now)
