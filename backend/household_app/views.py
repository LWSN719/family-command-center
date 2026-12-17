from django.db import transaction
from django.db.models import Count
from rest_framework import status as s
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from user_app.serializers import MemberSerializer

from .models import Household
from .permissions import IsSelfOrParent, household_of, is_parent
from .serializers import (
    CreateProfileSerializer,
    HouseholdSerializer,
    JoinHouseholdSerializer,
)


def _with_member_count(queryset):
    # annotate() adds a GROUP BY, which makes Django drop the model's Meta
    # ordering -- so put it back explicitly or pagination is non-deterministic.
    return queryset.annotate(member_count_annotated=Count("members")).order_by("name")


class HouseholdViewSet(viewsets.ModelViewSet):
    """/api/households/

    A user belongs to exactly one household in the MVP, so the list route
    returns a one-element list or an empty one -- not a detail object. That
    keeps the frontend on a single list-shaped hook and survives the
    multi-household change later.
    """

    serializer_class = HouseholdSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        household_id = getattr(self.request.user, "household_id", None)
        if household_id is None:
            return Household.objects.none()
        return _with_member_count(Household.objects.filter(pk=household_id))

    def check_parent(self):
        if not is_parent(self.request.user):
            return Response(
                {
                    "detail": "Only a parent can do that.",
                    "code": "parent_role_required",
                },
                status=s.HTTP_403_FORBIDDEN,
            )
        return None

    @transaction.atomic
    def create(self, request, *args, **kwargs):
        if request.user.household_id is not None:
            return Response(
                {
                    "detail": "You already belong to a household.",
                    "code": "already_in_household",
                },
                status=s.HTTP_409_CONFLICT,
            )

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        household = serializer.save()

        # The creator is automatically the household's first parent.
        request.user.household = household
        request.user.role = "parent"
        request.user.save(update_fields=["household", "role"])

        return Response(
            self.get_serializer(_with_member_count(
                Household.objects.filter(pk=household.pk)
            ).first()).data,
            status=s.HTTP_201_CREATED,
        )

    def update(self, request, *args, **kwargs):
        return self.check_parent() or super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        return self.check_parent() or super().partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        denied = self.check_parent()
        if denied:
            return denied
        household = self.get_object()
        with transaction.atomic():
            household.members.update(household=None)
            household.delete()
        return Response(status=s.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=["get", "post"], url_path="members")
    def members(self, request, pk=None):
        household = self.get_object()

        if request.method == "GET":
            members = household.members.all().order_by("id")
            return Response(
                MemberSerializer(
                    members, many=True, context={"request": request}
                ).data
            )

        denied = self.check_parent()
        if denied:
            return denied

        serializer = CreateProfileSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        from user_app.models import User, generate_profile_username

        username = (data.get("username") or "").strip()
        password = data.get("password") or ""

        with transaction.atomic():
            member = User.objects.create_user(
                # A profile that signs in with a PIN still needs a unique
                # username for Django's sake; it is generated, internal, and
                # never shown as something to type.
                username=username
                or generate_profile_username(
                    data.get("first_name", ""),
                    data.get("last_name", ""),
                    household.id,
                ),
                email=data.get("email", ""),
                first_name=data.get("first_name", ""),
                last_name=data.get("last_name", ""),
            )
            if password:
                member.set_password(password)
            else:
                # No password at all, so this profile can never be reached
                # through the household login endpoint -- only by its PIN.
                member.set_unusable_password()
            member.set_pin(data["pin"], save=False)
            member.role = data["role"]
            member.household = household
            if data.get("avatar_color"):
                member.avatar_color = data["avatar_color"]
            member.save()

        return Response(
            MemberSerializer(member, context={"request": request}).data,
            status=s.HTTP_201_CREATED,
        )

    @action(detail=True, methods=["post"], url_path="rotate-invite")
    def rotate_invite(self, request, pk=None):
        household = self.get_object()
        denied = self.check_parent()
        if denied:
            return denied
        return Response({"invite_code": household.rotate_invite_code()})


class JoinHousehold(APIView):
    """POST /api/households/join/ -- join with an invite code."""

    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request):
        if request.user.household_id is not None:
            return Response(
                {
                    "detail": "You already belong to a household.",
                    "code": "already_in_household",
                },
                status=s.HTTP_409_CONFLICT,
            )

        serializer = JoinHouseholdSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            household = Household.objects.get(
                invite_code=serializer.validated_data["invite_code"]
            )
        except Household.DoesNotExist:
            return Response(
                {
                    "detail": "That invite code is not valid.",
                    "code": "invalid_invite_code",
                },
                status=s.HTTP_404_NOT_FOUND,
            )

        request.user.household = household
        request.user.role = "child"
        request.user.save(update_fields=["household", "role"])

        return Response(
            HouseholdSerializer(
                _with_member_count(Household.objects.filter(pk=household.pk)).first()
            ).data,
            status=s.HTTP_200_OK,
        )


class MemberViewSet(viewsets.ModelViewSet):
    """/api/members/{id}/ -- manage a single member of the caller's household."""

    serializer_class = MemberSerializer
    permission_classes = [IsAuthenticated, IsSelfOrParent]
    # POST is here only for the /pin/ action; there is no member create
    # route on this viewset (members are added through the household).
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_queryset(self):
        from user_app.models import User

        household_id = getattr(self.request.user, "household_id", None)
        if household_id is None:
            return User.objects.none()
        return User.objects.filter(household_id=household_id).order_by("id")

    def _self_or_parent(self, target):
        """A child may read only their own progress; a parent reads anyone's."""
        actor = self.request.user
        if target.pk == actor.pk or is_parent(actor):
            return None
        return Response(
            {
                "detail": "You can only view your own progress.",
                "code": "own_progress_only",
            },
            status=s.HTTP_403_FORBIDDEN,
        )

    @action(detail=True, methods=["get"], url_path="xp")
    def xp(self, request, pk=None):
        """GET /api/members/{id}/xp/ -- balance, lifetime, level, progress."""
        from xp_app.services import member_xp_summary

        member = self.get_object()
        denied = self._self_or_parent(member)
        if denied:
            return denied
        return Response(member_xp_summary(member))

    @action(detail=True, methods=["get"], url_path="achievements")
    def achievements(self, request, pk=None):
        """GET /api/members/{id}/achievements/ -- badges this member earned."""
        from achievement_app.models import MemberAchievement
        from achievement_app.serializers import AchievementSerializer
        from xp_app.services import computed_totals

        member = self.get_object()
        denied = self._self_or_parent(member)
        if denied:
            return denied
        earned = MemberAchievement.objects.filter(member=member).select_related(
            "achievement"
        )
        earned_map = {e.achievement_id: e.earned_at for e in earned}
        lifetime, _ = computed_totals(member)
        serializer = AchievementSerializer(
            [e.achievement for e in earned],
            many=True,
            context={
                "request": request,
                "earned_map": earned_map,
                "progress_member": member,
                "lifetime": lifetime,
            },
        )
        return Response(serializer.data)

    @action(detail=True, methods=["post"], url_path="pin")
    def pin(self, request, pk=None):
        """POST /api/members/{id}/pin/ -- set or reset a profile's PIN.

        Two callers, two rules:

        * **Yourself.** Anyone may change their own PIN, and must prove the
          old one if they have one. That is what stops a child who wanders
          up to an unlocked parent screen from quietly re-pinning it.
        * **A parent resetting a child.** No current PIN needed -- a
          forgotten PIN is exactly the case this exists for.

        A parent may not reset another *parent's* PIN. Two adults are peers
        here, and letting one take over the other's profile would make the
        PIN meaningless between them.
        """
        from user_app import pins as pin_utils
        from user_app.serializers import ChangePinSerializer

        target = self.get_object()
        actor = request.user

        is_self = target.pk == actor.pk
        parent_resetting_child = (
            is_parent(actor)
            and target.role == "child"
            and household_of(target) == household_of(actor)
        )

        if not (is_self or parent_resetting_child):
            return Response(
                {
                    "detail": "Only this member, or a parent resetting a "
                    "child's PIN, can change it.",
                    "code": "pin_change_denied",
                },
                status=s.HTTP_403_FORBIDDEN,
            )

        serializer = ChangePinSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        if is_self and target.has_pin:
            current = serializer.validated_data.get("current_pin") or ""
            if not target.check_pin(current):
                return Response(
                    {
                        "detail": "Your current PIN is not correct.",
                        "code": "invalid_current_pin",
                    },
                    status=s.HTTP_403_FORBIDDEN,
                )

        target.set_pin(serializer.validated_data["pin"])
        # A reset clears the lockout, so a child locked out of a forgotten
        # PIN can use the new one straight away.
        pin_utils.clear_failures(target.pk)
        return Response(
            {"detail": "PIN updated.", "id": target.pk, "has_pin": True},
            status=s.HTTP_200_OK,
        )

    def perform_update(self, serializer):
        # Only a parent may change someone's role, and nobody may change
        # their own -- a child must not be able to promote themselves.
        if "role" in serializer.validated_data:
            target = serializer.instance
            actor = self.request.user
            if not is_parent(actor) or target.pk == actor.pk:
                from rest_framework.exceptions import PermissionDenied

                raise PermissionDenied("Only a parent can change another member's role.")
        serializer.save()

    def perform_destroy(self, instance):
        from rest_framework.exceptions import PermissionDenied, ValidationError

        actor = self.request.user
        if not is_parent(actor):
            raise PermissionDenied("Only a parent can remove a member.")
        if instance.pk == actor.pk:
            raise ValidationError(
                {
                    "detail": "You cannot remove yourself from the household.",
                    "code": "cannot_remove_self",
                }
            )
        # Removing a member detaches them; the account and its history stay.
        instance.household = None
        instance.role = "parent"
        instance.save(update_fields=["household", "role"])
