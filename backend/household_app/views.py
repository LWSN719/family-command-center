from django.db import transaction
from django.db.models import Count
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import (
    APIException,
    PermissionDenied,
    ValidationError
)
from rest_framework.response import Response
from rest_framework.views import APIView

from user_app.serializers import MemberSerializer

from .models import Household
from .permissions import (
    IsSelfOrParent,
    household_of,
    is_parent,
    would_leave_household_without_a_parent,
)
from .serializers import (
    CreateProfileSerializer,
    HouseholdSerializer,
    JoinHouseholdSerializer,
)


class HouseholdStateConflict(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "That change is not allowed in this household."
    default_code = "household_state_conflict"


def _with_member_count(queryset):
    return queryset.annotate(
        member_count_annotated=Count("members")
    ).order_by("name")


class HouseholdViewSet(viewsets.ModelViewSet):
    serializer_class = HouseholdSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        household_id = getattr(
            self.request.user, "household_id", None
        )

        if household_id is None:
            return Household.objects.none()

        households = Household.objects.filter(pk=household_id)

        return _with_member_count(households)

    def check_parent(self):
        if not is_parent(self.request.user):
            return Response(
                {
                    "detail": "Only a parent can do that.",
                    "code": "parent_role_required",
                },
                status=status.HTTP_403_FORBIDDEN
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
                status=status.HTTP_409_CONFLICT
            )

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        household = serializer.save()

        request.user.household = household
        request.user.role = "parent"
        request.user.save(update_fields=["household", "role"])

        households = Household.objects.filter(pk=household.pk)
        household = _with_member_count(households).first()

        serializer = self.get_serializer(household)

        return Response(
            serializer.data,
            status=status.HTTP_201_CREATED
        )

    def update(self, request, *args, **kwargs):
        denied = self.check_parent()

        if denied is not None:
            return denied

        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        denied = self.check_parent()

        if denied is not None:
            return denied

        return super().partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        denied = self.check_parent()

        if denied is not None:
            return denied

        household = self.get_object()

        with transaction.atomic():
            household.members.update(household=None)
            household.delete()

        return Response(
            status=status.HTTP_204_NO_CONTENT
        )

    @action(detail=True, methods=["get", "post"], url_path="members")
    def members(self, request, pk=None):
        household = self.get_object()

        if request.method == "GET":
            members = household.members.all().order_by("id")

            serializer = MemberSerializer(
                members,
                many=True,
                context={"request": request}
            )

            return Response(serializer.data)

        denied = self.check_parent()

        if denied is not None:
            return denied

        serializer = CreateProfileSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        data = serializer.validated_data

        from user_app.models import User, generate_profile_username

        username = data.get("username") or ""
        username = username.strip()

        password = data.get("password") or ""

        if not username:
            username = generate_profile_username(
                data.get("first_name", ""),
                data.get("last_name", ""),
                household.id
            )

        with transaction.atomic():
            member = User.objects.create_user(
                username=username,
                email=data.get("email", ""),
                first_name=data.get("first_name", ""),
                last_name=data.get("last_name", "")
            )

            if password:
                member.set_password(password)
            else:
                member.set_unusable_password()

            member.set_pin(data["pin"], save=False)
            member.role = data["role"]
            member.household = household

            if data.get("avatar_color"):
                member.avatar_color = data["avatar_color"]

            member.save()

        serializer = MemberSerializer(
            member,
            context={"request": request}
        )

        return Response(
            serializer.data,
            status=status.HTTP_201_CREATED
        )

    @action(detail=True, methods=["post"], url_path="rotate-invite")
    def rotate_invite(self, request, pk=None):
        household = self.get_object()
        denied = self.check_parent()

        if denied is not None:
            return denied

        invite_code = household.rotate_invite_code()

        return Response({
            "invite_code": invite_code
        })


class JoinHousehold(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request):
        if request.user.household_id is not None:
            return Response(
                {
                    "detail": "You already belong to a household.",
                    "code": "already_in_household",
                },
                status=status.HTTP_409_CONFLICT
            )

        serializer = JoinHouseholdSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        invite_code = serializer.validated_data["invite_code"]

        try:
            household = Household.objects.get(
                invite_code=invite_code
            )

        except Household.DoesNotExist:
            return Response(
                {
                    "detail": "That invite code is not valid.",
                    "code": "invalid_invite_code",
                },
                status=status.HTTP_404_NOT_FOUND
            )

        request.user.household = household
        request.user.role = "child"
        request.user.save(update_fields=["household", "role"])

        households = Household.objects.filter(pk=household.pk)
        household = _with_member_count(households).first()

        serializer = HouseholdSerializer(household)

        return Response(
            serializer.data,
            status=status.HTTP_200_OK
        )


class MemberViewSet(viewsets.ModelViewSet):
    serializer_class = MemberSerializer
    permission_classes = [IsAuthenticated, IsSelfOrParent]
    http_method_names = [
        "get", "post", "patch", "delete", "head", "options"
    ]

    def get_queryset(self):
        from user_app.models import User

        household_id = getattr(
            self.request.user, "household_id", None
        )

        if household_id is None:
            return User.objects.none()

        return User.objects.filter(
            household_id=household_id
        ).order_by("id")

    def _self_or_parent(self, target):
        actor = self.request.user

        if target.pk == actor.pk or is_parent(actor):
            return None

        return Response(
            {
                "detail": "You can only view your own progress.",
                "code": "own_progress_only",
            },
            status=status.HTTP_403_FORBIDDEN
        )

    @action(detail=True, methods=["get"], url_path="xp")
    def xp(self, request, pk=None):
        from xp_app.services import member_xp_summary

        member = self.get_object()
        denied = self._self_or_parent(member)

        if denied is not None:
            return denied

        summary = member_xp_summary(member)

        return Response(summary)

    @action(detail=True, methods=["get"], url_path="achievements")
    def achievements(self, request, pk=None):
        from achievement_app.models import MemberAchievement
        from achievement_app.serializers import AchievementSerializer
        from xp_app.services import computed_totals

        member = self.get_object()
        denied = self._self_or_parent(member)

        if denied is not None:
            return denied

        earned = MemberAchievement.objects.filter(
            member=member
        ).select_related("achievement")

        earned_map = {}
        achievements = []

        for entry in earned:
            earned_map[entry.achievement_id] = entry.earned_at
            achievements.append(entry.achievement)

        lifetime, _ = computed_totals(member)

        serializer = AchievementSerializer(
            achievements,
            many=True,
            context={
                "request": request,
                "earned_map": earned_map,
                "progress_member": member,
                "lifetime": lifetime,
            }
        )

        return Response(serializer.data)

    @action(detail=True, methods=["post"], url_path="pin")
    def pin(self, request, pk=None):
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

        if not is_self and not parent_resetting_child:
            return Response(
                {
                    "detail": "Only this member, or a parent resetting a "
                    "child's PIN, can change it.",
                    "code": "pin_change_denied",
                },
                status=status.HTTP_403_FORBIDDEN
            )

        serializer = ChangePinSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        if is_self and target.has_pin:
            current_pin = serializer.validated_data.get("current_pin") or ""

            if not target.check_pin(current_pin):
                return Response(
                    {
                        "detail": "Your current PIN is not correct.",
                        "code": "invalid_current_pin",
                    },
                    status=status.HTTP_403_FORBIDDEN
                )

        target.set_pin(serializer.validated_data["pin"])

        pin_utils.clear_failures(target.pk)

        return Response(
            {
                "detail": "PIN updated.",
                "id": target.pk,
                "has_pin": True,
            },
            status=status.HTTP_200_OK
        )

    def perform_update(self, serializer):
        if "role" in serializer.validated_data:
            target = serializer.instance
            new_role = serializer.validated_data["role"]

            self._guard_role_change(target, new_role)

        serializer.save()

    def _guard_role_change(self, target, new_role):
        actor = self.request.user

        if not is_parent(actor):
            raise PermissionDenied(
                {
                    "detail": "Only a parent can change a member's role.",
                    "code": "parent_role_required",
                }
            )

        if target.pk == actor.pk:
            raise PermissionDenied(
                {
                    "detail": "You cannot change your own role.",
                    "code": "self_role_change_forbidden",
                }
            )

        if target.role == new_role:
            return

        if would_leave_household_without_a_parent(target, new_role):
            raise HouseholdStateConflict(
                {
                    "detail": "This is the household's only parent. "
                    "Promote someone else first.",
                    "code": "last_parent_required",
                }
            )

    def perform_destroy(self, instance):
        actor = self.request.user

        if not is_parent(actor):
            raise PermissionDenied(
                "Only a parent can remove a member."
            )

        if instance.pk == actor.pk:
            raise ValidationError(
                {
                    "detail": "You cannot remove yourself from the household.",
                    "code": "cannot_remove_self",
                }
            )

        if would_leave_household_without_a_parent(instance, "child"):
            raise HouseholdStateConflict(
                {
                    "detail": "This is the household's only parent. "
                    "Promote someone else first.",
                    "code": "last_parent_required",
                }
            )

        instance.household = None
        instance.role = "parent"

        instance.save(
            update_fields=["household", "role"]
        )