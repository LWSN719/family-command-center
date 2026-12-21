from household_app.mixins import ParentWritesViewSet
from household_app.permissions import IsHouseholdMember
from household_app.timeutils import (
    current_week,
    household_zone,
    parse_date,
    range_bounds,
)

from .models import Event
from .serializers import EventSerializer


class EventViewSet(ParentWritesViewSet):
    """/api/events/

    The calendar is shared: every member reads the whole household's events.
    Only parents create, change or delete them.
    """

    parent_required_message = "Only a parent can change the calendar."

    queryset = Event.objects.prefetch_related("attendees").select_related("created_by")
    serializer_class = EventSerializer
    permission_classes = [IsHouseholdMember]

    def get_queryset(self):
        queryset = super().get_queryset()

        # The date window is what the month grid asks to SEE. Narrowing a
        # detail route by it as well would 404 an edit of any event
        # outside the current view -- next month's dentist appointment,
        # for instance. Household scoping is already applied above and is
        # not affected by this.
        if not self.applying_list_only_filters:
            return queryset

        params = self.request.query_params
        zone = household_zone(self.request.user.household)

        start = parse_date(params.get("start"))
        end = parse_date(params.get("end"))

        if start is None and end is None:
            # Omitting both defaults to the current week in the household
            # timezone. Weeks run Monday to Sunday (ISO 8601).
            start, end = current_week(zone)
        elif start is None:
            start = end
        elif end is None:
            end = start

        if end < start:
            start, end = end, start

        start_utc, end_utc = range_bounds(start, end, zone)
        queryset = queryset.filter(starts_at__gte=start_utc, starts_at__lte=end_utc)

        member = params.get("member")
        if member:
            if member == "me":
                queryset = queryset.filter(attendees=self.request.user)
            elif member.isdigit():
                queryset = queryset.filter(attendees__id=int(member))
            else:
                queryset = queryset.none()

        return queryset.distinct()
