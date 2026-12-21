import datetime as dt

from household_app.mixins import ParentWritesViewSet
from household_app.permissions import IsHouseholdMember
from household_app.timeutils import current_week, household_zone, parse_date, week_start

from .models import Meal
from .serializers import MealSerializer


class MealViewSet(ParentWritesViewSet):
    """/api/meals/ -- the shared meal plan, parent-managed."""

    queryset = Meal.objects.select_related("cook", "created_by")
    serializer_class = MealSerializer
    permission_classes = [IsHouseholdMember]
    parent_required_message = "Only a parent can change the meal plan."

    def get_queryset(self):
        queryset = super().get_queryset()

        # ?week= chooses which seven days to SHOW. A detail route must not
        # be narrowed by it, or editing a meal planned for next week
        # 404s. Household scoping is already applied above.
        if not self.applying_list_only_filters:
            return queryset

        params = self.request.query_params
        zone = household_zone(self.request.user.household)

        # ?week=YYYY-MM-DD returns the Monday-to-Sunday week containing that
        # date. Any day in the week works, so the client can send "today".
        week = parse_date(params.get("week"))
        if week is not None:
            monday = week_start(week)
            return queryset.filter(
                date__gte=monday, date__lte=monday + dt.timedelta(days=6)
            )

        start = parse_date(params.get("start"))
        end = parse_date(params.get("end"))
        if start is not None or end is not None:
            start = start or end
            end = end or start
            if end < start:
                start, end = end, start
            return queryset.filter(date__gte=start, date__lte=end)

        if params.get("all") == "true":
            return queryset

        monday, sunday = current_week(zone)
        return queryset.filter(date__gte=monday, date__lte=sunday)
