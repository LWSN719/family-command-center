from rest_framework import status, viewsets
from rest_framework.response import Response

from .permissions import IsHouseholdMember, is_parent


class HouseholdScopedViewSet(viewsets.ModelViewSet):
    permission_classes = [IsHouseholdMember]

    def get_queryset(self):
        queryset = super().get_queryset()
        household_id = getattr(self.request.user, "household_id", None)

        if household_id is None:
            return queryset.none()

        return queryset.filter(household_id=household_id)

    @property
    def applying_list_only_filters(self):
        # Use for display filters, not security filters.
        return getattr(self, "action", None) == "list"

    def perform_create(self, serializer):
        serializer.save(
            household=self.request.user.household
        )


class ParentWritesViewSet(HouseholdScopedViewSet):
    parent_required_message = "Only a parent can change that."

    def deny_non_parent(self):
        if is_parent(self.request.user):
            return None

        return Response(
            {
                "detail": self.parent_required_message,
                "code": "parent_role_required"
            },
            status=status.HTTP_403_FORBIDDEN
        )

    def create(self, request, *args, **kwargs):
        denied = self.deny_non_parent()

        if denied is not None:
            return denied

        return super().create(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        denied = self.deny_non_parent()

        if denied is not None:
            return denied

        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        denied = self.deny_non_parent()

        if denied is not None:
            return denied

        return super().partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        denied = self.deny_non_parent()

        if denied is not None:
            return denied

        return super().destroy(request, *args, **kwargs)

    def perform_create(self, serializer):
        serializer.save(
            household=self.request.user.household,
            created_by=self.request.user
        )