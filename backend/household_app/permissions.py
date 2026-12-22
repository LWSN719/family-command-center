from rest_framework import permissions


def household_of(user):
    return getattr(user, "household_id", None)


def is_parent(user):
    return getattr(user, "role", None) == "parent"


def would_leave_household_without_a_parent(member, new_role):
    if member.role != "parent" or new_role == "parent":
        return False

    household_id = household_of(member)

    if household_id is None:
        return False

    from user_app.models import User

    other_parents = User.objects.filter(
        household_id=household_id,
        role="parent"
    ).exclude(pk=member.pk)

    return not other_parents.exists()


class IsHouseholdMember(permissions.BasePermission):
    message = "You must belong to a household to do that."

    def has_permission(self, request, view):
        user = request.user

        if not user:
            return False

        if not user.is_authenticated:
            return False

        return household_of(user) is not None

    def has_object_permission(self, request, view, obj):
        from .models import Household

        user_household = household_of(request.user)

        if isinstance(obj, Household):
            return obj.pk == user_household

        household_id = getattr(obj, "household_id", None)

        if household_id is not None:
            return household_id == user_household

        # Shared resources, such as the achievement catalog.
        return True


class IsParent(permissions.BasePermission):
    message = "Only a parent can do that."

    def has_permission(self, request, view):
        user = request.user

        if not user:
            return False

        if not user.is_authenticated:
            return False

        return is_parent(user)


class IsParentOrReadOnly(permissions.BasePermission):
    message = "Only a parent can change that."

    def has_permission(self, request, view):
        user = request.user

        if not user:
            return False

        if not user.is_authenticated:
            return False

        if request.method in permissions.SAFE_METHODS:
            return household_of(user) is not None

        return is_parent(user)


class IsSelfOrParent(permissions.BasePermission):
    message = "You can only change your own profile."

    def has_object_permission(self, request, view, obj):
        user = request.user

        if request.method in permissions.SAFE_METHODS:
            return household_of(obj) == household_of(user)

        if obj.pk == user.pk:
            return True

        if not is_parent(user):
            return False

        return household_of(obj) == household_of(user)