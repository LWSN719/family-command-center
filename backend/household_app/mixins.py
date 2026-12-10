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

    def perform_create(self, serializer):
        """Bind the new record to the caller's household.

        A `household` in the request body is ignored, never trusted.
        """
        serializer.save(**{self.household_field: self.request.user.household})
