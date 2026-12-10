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
