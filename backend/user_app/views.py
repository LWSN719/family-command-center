from django.contrib.auth import authenticate
from django.db import transaction
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.generics import RetrieveUpdateAPIView
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from . import pins, sessions
from .serializers import (
    LoginSerializer,
    ProfileSerializer,
    RegisterSerializer,
    SelectProfileSerializer,
    SetPinSerializer,
    UserSerializer,
)


INVALID_CREDENTIALS = {
    "detail": "Invalid username or password.",
    "code": "invalid_credentials",
}

NO_SESSION = {
    "detail": "Sign in to the household first.",
    "code": "household_session_required",
}


def household_payload(household):
    if household is None:
        return None

    return {
        "id": household.id,
        "name": household.name
    }


def profiles_payload(session):
    profiles = session.profiles()

    serializer = ProfileSerializer(
        profiles,
        many=True,
        context={"household_session": session}
    )

    return serializer.data


def require_session(request):
    session = sessions.session_from_request(request)

    if session is None:
        error = Response(
            NO_SESSION,
            status=status.HTTP_401_UNAUTHORIZED
        )

        return None, error

    return session, None


def profile_in_session(session, pk):
    profiles = session.profiles()

    return profiles.filter(pk=pk).first()


class Register(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    @transaction.atomic
    def post(self, request):
        serializer = RegisterSerializer(data=request.data)

        if not serializer.is_valid():
            return Response(
                serializer.errors,
                status=status.HTTP_400_BAD_REQUEST
            )

        user = serializer.save()
        token, _ = Token.objects.get_or_create(user=user)
        session = sessions.open_session(user)

        return Response(
            {
                "token": token.key,
                "household_session": session.key,
                "user": UserSerializer(user).data,
            },
            status=status.HTTP_201_CREATED
        )


class Login(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = LoginSerializer(data=request.data)

        if not serializer.is_valid():
            return Response(
                serializer.errors,
                status=status.HTTP_400_BAD_REQUEST
            )

        username = serializer.validated_data["username"]
        password = serializer.validated_data["password"]

        user = authenticate(
            request,
            username=username,
            password=password
        )

        if user is None or not user.can_use_household_login:
            return Response(
                INVALID_CREDENTIALS,
                status=status.HTTP_401_UNAUTHORIZED
            )

        session = sessions.open_session(user)

        return Response(
            {
                "household_session": session.key,
                "household": household_payload(user.household),
                "profiles": profiles_payload(session),
            },
            status=status.HTTP_200_OK
        )


class Profiles(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        session, error = require_session(request)

        if error is not None:
            return error

        return Response({
            "household": household_payload(session.household),
            "profiles": profiles_payload(session),
        })


class SelectProfile(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request, pk):
        session, error = require_session(request)

        if error is not None:
            return error

        profile = profile_in_session(session, pk)

        if profile is None:
            return Response(
                {
                    "detail": "No such profile.",
                    "code": "profile_not_found"
                },
                status=status.HTTP_404_NOT_FOUND
            )

        if not profile.has_pin:
            return Response(
                {
                    "detail": "This profile does not have a PIN yet.",
                    "code": "pin_not_set",
                },
                status=status.HTTP_409_CONFLICT
            )

        locked_for = pins.lockout_seconds(
            profile.pk,
            session.pk
        )

        if locked_for:
            return Response(
                {
                    "detail": "Too many incorrect PINs. Try again shortly.",
                    "code": "pin_locked",
                    "retry_after": locked_for,
                },
                status=status.HTTP_429_TOO_MANY_REQUESTS,
                headers={"Retry-After": str(locked_for)}
            )

        serializer = SelectProfileSerializer(data=request.data)

        if not serializer.is_valid():
            return Response(
                serializer.errors,
                status=status.HTTP_400_BAD_REQUEST
            )

        pin = serializer.validated_data["pin"]

        if not profile.check_pin(pin):
            locked_for = pins.register_failure(
                profile.pk,
                session.pk
            )

            if locked_for:
                return Response(
                    {
                        "detail": "Too many incorrect PINs. Try again shortly.",
                        "code": "pin_locked",
                        "retry_after": locked_for,
                    },
                    status=status.HTTP_429_TOO_MANY_REQUESTS,
                    headers={"Retry-After": str(locked_for)}
                )

            attempts = pins.attempts_remaining(profile.pk)

            return Response(
                {
                    "detail": "That PIN is not correct.",
                    "code": "invalid_pin",
                    "attempts_remaining": attempts,
                },
                status=status.HTTP_401_UNAUTHORIZED
            )

        pins.clear_failures(profile.pk, session.pk)

        token, _ = Token.objects.get_or_create(user=profile)

        return Response(
            {
                "token": token.key,
                "user": UserSerializer(profile).data
            },
            status=status.HTTP_200_OK
        )


class SetProfilePin(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request, pk):
        session, error = require_session(request)

        if error is not None:
            return error

        profile = profile_in_session(session, pk)

        if profile is None:
            return Response(
                {
                    "detail": "No such profile.",
                    "code": "profile_not_found"
                },
                status=status.HTTP_404_NOT_FOUND
            )

        if profile.has_pin:
            return Response(
                {
                    "detail": "This profile already has a PIN. "
                    "A parent can reset it from the household screen.",
                    "code": "pin_already_set",
                },
                status=status.HTTP_409_CONFLICT
            )

        if profile.role != "parent":
            return Response(
                {
                    "detail": "A parent sets this profile's PIN from the "
                    "household screen.",
                    "code": "parent_setup_required",
                },
                status=status.HTTP_409_CONFLICT
            )

        serializer = SetPinSerializer(data=request.data)

        if not serializer.is_valid():
            return Response(
                serializer.errors,
                status=status.HTTP_400_BAD_REQUEST
            )

        password = serializer.validated_data.get("password", "")

        denied = self._verify_parent_password(
            profile,
            password
        )

        if denied is not None:
            return denied

        pin = serializer.validated_data["pin"]

        profile.set_pin(pin)
        pins.clear_failures(profile.pk, session.pk)

        return Response(
            {
                "detail": "PIN set.",
                "profile": ProfileSerializer(profile).data
            },
            status=status.HTTP_200_OK
        )

    @staticmethod
    def _verify_parent_password(profile, password):
        if not profile.has_usable_password():
            return Response(
                {
                    "detail": "A parent must set this profile's PIN from the "
                    "household screen.",
                    "code": "parent_setup_required",
                },
                status=status.HTTP_409_CONFLICT
            )

        if not password or not profile.check_password(password):
            return Response(
                {
                    "detail": "Enter the household password to set a parent's PIN.",
                    "code": "password_required",
                },
                status=status.HTTP_403_FORBIDDEN
            )

        return None


class SwitchProfile(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        Token.objects.filter(user=request.user).delete()

        session = sessions.session_from_request(request)

        if session is None:
            return Response(
                {
                    "detail": "Signed out.",
                    "code": "household_session_required"
                },
                status=status.HTTP_200_OK
            )

        return Response(
            {
                "household": household_payload(session.household),
                "profiles": profiles_payload(session),
            },
            status=status.HTTP_200_OK
        )


class Logout(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        if request.user.is_authenticated:
            Token.objects.filter(user=request.user).delete()

        sessions.close_sessions_for_request(request)

        return Response(
            status=status.HTTP_204_NO_CONTENT
        )


class Me(RetrieveUpdateAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = UserSerializer

    def get_object(self):
        return self.request.user