"""Shared DRF permissions for household-scoped resources.

The rules here are the backstop. Primary enforcement is queryset filtering
(see HouseholdScopedViewSet) so a record in another household is simply
invisible -- 404, never 403, because the API must not leak the existence of
another household's data.
"""

from rest_framework import permissions


def household_of(user):
    return getattr(user, "household_id", None)


def is_parent(user):
    return getattr(user, "role", None) == "parent"


class IsHouseholdMember(permissions.BasePermission):
    """Caller is authenticated and belongs to a household."""

    message = "You must belong to a household to do that."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and household_of(request.user) is not None
        )

    def has_object_permission(self, request, view, obj):
        from .models import Household

        if isinstance(obj, Household):
            return obj.pk == household_of(request.user)

        household_id = getattr(obj, "household_id", None)
        if household_id is not None:
            return household_id == household_of(request.user)

        # Not household-owned -- the achievement catalog is shared by every
        # household by design. Membership alone is enough. Scoped models all
        # carry household_id and are caught above, and queryset filtering is
        # the primary defence for them in any case.
        return True


class IsParent(permissions.BasePermission):
    """Caller's role is parent."""

    message = "Only a parent can do that."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and is_parent(request.user)
        )


class IsParentOrReadOnly(permissions.BasePermission):
    """Any household member may read; only parents may write."""

    message = "Only a parent can change that."

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        if request.method in permissions.SAFE_METHODS:
            return household_of(request.user) is not None
        return is_parent(request.user)


class IsSelfOrParent(permissions.BasePermission):
    """Caller is the target member, or a parent in the same household."""

    message = "You can only change your own profile."

    def has_object_permission(self, request, view, obj):
        user = request.user
        if request.method in permissions.SAFE_METHODS:
            return household_of(obj) == household_of(user)
        if obj.pk == user.pk:
            return True
        return is_parent(user) and household_of(obj) == household_of(user)
