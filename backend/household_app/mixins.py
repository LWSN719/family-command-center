"""Base viewset that enforces household isolation in one place."""

from rest_framework import viewsets

from .permissions import IsHouseholdMember


class HouseholdScopedViewSet(viewsets.ModelViewSet):
    """Every queryset is filtered to the caller's household; every create is
    bound to it.

    Subclasses set `queryset` (or override `get_base_queryset`) and may add
    permissions on top of IsHouseholdMember. They should not re-implement
    scoping -- a record outside the caller's household falls out of the
    queryset, so it 404s rather than 403s.
    """

    permission_classes = [IsHouseholdMember]
    household_field = "household"

    def get_base_queryset(self):
        return super().get_queryset()

    def get_queryset(self):
        household_id = getattr(self.request.user, "household_id", None)
        queryset = self.get_base_queryset()
        if household_id is None:
            return queryset.none()
        return queryset.filter(**{f"{self.household_field}_id": household_id})

    @property
    def applying_list_only_filters(self):
        """True only for the list route, where query parameters apply.

        **Never put this above a filter that decides WHO may see a row.**
        It belongs above presentation filters only -- the ones that
        answer "which records does this screen want". The contrast to
        keep in mind is `MissionViewSet.get_queryset`, where a child is
        narrowed to their own missions: that filter is a security rule
        and must run on EVERY route, detail included, so this property
        must never be placed above it. The name says list-only filters
        because that is the whole precondition for using it.

        A query parameter narrows WHICH RECORDS TO SHOW: a week of meals,
        a month of events, a board without its expired notices. Applying
        that same narrowing on a detail route is a different thing
        entirely, because get_object() reads this queryset too -- a
        record outside the current view then 404s on retrieve, update and
        destroy. A parent editing next month's dentist appointment, or
        taking down a notice that has just expired, hit exactly that.

        Household scoping is NOT conditional and never passes through
        here: it is applied in get_queryset above, before any subclass
        sees the queryset, so a record in another household still 404s on
        every route. This governs presentation filters only.

        `action` is None outside a router (schema generation), which
        falls through to "do not narrow" -- the safe side, since the
        household filter has already been applied.
        """
        return getattr(self, "action", None) == "list"

    def perform_create(self, serializer):
        """Bind the new record to the caller's household.

        A `household` in the request body is ignored, never trusted.
        """
        serializer.save(**{self.household_field: self.request.user.household})


class ParentWritesViewSet(HouseholdScopedViewSet):
    """Household-scoped, with every write restricted to parents.

    Shared household surfaces -- the calendar, lists, the meal plan, the note
    board -- are readable by every member and changed only by a parent. The
    rule lives here so each app does not re-implement it.
    """

    parent_required_message = "Only a parent can change that."

    def deny_non_parent(self):
        from rest_framework import status as s
        from rest_framework.response import Response

        from .permissions import is_parent

        if is_parent(self.request.user):
            return None
        return Response(
            {
                "detail": self.parent_required_message,
                "code": "parent_role_required",
            },
            status=s.HTTP_403_FORBIDDEN,
        )

    def create(self, request, *args, **kwargs):
        return self.deny_non_parent() or super().create(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        return self.deny_non_parent() or super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        return self.deny_non_parent() or super().partial_update(
            request, *args, **kwargs
        )

    def destroy(self, request, *args, **kwargs):
        return self.deny_non_parent() or super().destroy(request, *args, **kwargs)

    def perform_create(self, serializer):
        """Bind to the caller's household and record who created it."""
        extra = {self.household_field: self.request.user.household}
        if any(f.name == "created_by" for f in serializer.Meta.model._meta.get_fields()):
            extra["created_by"] = self.request.user
        serializer.save(**extra)
