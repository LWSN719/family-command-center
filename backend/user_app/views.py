"""Authentication: the household's front door, then the profile picker.

Signing in happens in two steps, Netflix-style.

1. **Household login.** ``POST /api/auth/login/`` takes the household's
   username and password and returns a *household session* -- a key that
   does nothing except list the household's profiles and let someone try a
   PIN. It is not a user token; no other view in the API accepts it.

2. **Profile selection.** ``POST /api/auth/profiles/<id>/select/`` takes
   that session plus a four-digit PIN and returns the profile's own auth
   token. Every other endpoint in the app runs off that token, so the
   backend always enforces permissions against the *active profile* -- a
   child token is a child everywhere, with no parent credential left in the
   browser for anyone to pick up.

Switching profiles revokes the active token and hands the browser back to
the picker, still holding the household session. Signing out destroys both.
"""

from django.contrib.auth import authenticate
from django.db import transaction
from rest_framework import status as s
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
    # One message for an unknown username, a wrong password and a child
    # account alike, so the endpoint can neither be used to enumerate
    # accounts nor to discover which members are children.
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
    return {"id": household.id, "name": household.name}


def profiles_payload(session):
    return ProfileSerializer(
        session.profiles(), many=True, context={"household_session": session}
    ).data


def require_session(request):
    """(session, error_response). Exactly one of the two is None."""
    session = sessions.session_from_request(request)
    if session is None:
        return None, Response(NO_SESSION, status=s.HTTP_401_UNAUTHORIZED)
    return session, None


def profile_in_session(session, pk):
    """A profile this session is allowed to touch, or None.

    Scoped through ``session.profiles()``, so a member of another household
    is simply not there -- the caller gets a 404 and learns nothing about
    whether that id exists.
    """
    return session.profiles().filter(pk=pk).first()


class Register(APIView):
    """POST /api/auth/register/ -- create the household's first account.

    The account that registers is a parent, and it holds the household's
    username and password. It is signed straight in to its own profile:
    nothing has been set up yet for a picker to show.
    """

    permission_classes = [AllowAny]
    authentication_classes = []

    @transaction.atomic
    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=s.HTTP_400_BAD_REQUEST)

        user = serializer.save()
        token, _ = Token.objects.get_or_create(user=user)
        session = sessions.open_session(user)
        return Response(
            {
                "token": token.key,
                "household_session": session.key,
                "user": UserSerializer(user).data,
            },
            status=s.HTTP_201_CREATED,
        )


class Login(APIView):
    """POST /api/auth/login/ -- unlock the household.

    Returns a household session and the profiles to choose between. It does
    **not** return a user token: nobody is signed in as anybody until a PIN
    is entered.
    """

    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=s.HTTP_400_BAD_REQUEST)

        user = authenticate(
            request,
            username=serializer.validated_data["username"],
            password=serializer.validated_data["password"],
        )
        # `authenticate` already refuses an unusable password, which is what
        # every profile created from inside the app carries. The role check
        # closes the remaining door: a child account made before this
        # refactor still has a password, and must not be able to use it.
        if user is None or not user.can_use_household_login:
            return Response(INVALID_CREDENTIALS, status=s.HTTP_401_UNAUTHORIZED)

        session = sessions.open_session(user)
        return Response(
            {
                "household_session": session.key,
                "household": household_payload(user.household),
                "profiles": profiles_payload(session),
            },
            status=s.HTTP_200_OK,
        )


class Profiles(APIView):
    """GET /api/auth/profiles/ -- the picker.

    Household session only. There is no ``request.user`` here: this runs
    before anyone has chosen who they are.
    """

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        session, error = require_session(request)
        if error:
            return error
        return Response(
            {
                "household": household_payload(session.household),
                "profiles": profiles_payload(session),
            }
        )


class SelectProfile(APIView):
    """POST /api/auth/profiles/<pk>/select/ -- PIN in, profile token out."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request, pk):
        session, error = require_session(request)
        if error:
            return error

        profile = profile_in_session(session, pk)
        if profile is None:
            return Response(
                {"detail": "No such profile.", "code": "profile_not_found"},
                status=s.HTTP_404_NOT_FOUND,
            )

        if not profile.has_pin:
            return Response(
                {
                    "detail": "This profile does not have a PIN yet.",
                    "code": "pin_not_set",
                },
                status=s.HTTP_409_CONFLICT,
            )

        # Check the lockout before the PIN, so a locked profile cannot be
        # used as a free oracle while it waits out its timer.
        locked_for = pins.lockout_seconds(profile.pk, session.pk)
        if locked_for:
            return Response(
                {
                    "detail": "Too many incorrect PINs. Try again shortly.",
                    "code": "pin_locked",
                    "retry_after": locked_for,
                },
                status=s.HTTP_429_TOO_MANY_REQUESTS,
                headers={"Retry-After": str(locked_for)},
            )

        serializer = SelectProfileSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=s.HTTP_400_BAD_REQUEST)

        if not profile.check_pin(serializer.validated_data["pin"]):
            locked_for = pins.register_failure(profile.pk, session.pk)
            body = {"detail": "That PIN is not correct.", "code": "invalid_pin"}
            if locked_for:
                body.update(
                    detail="Too many incorrect PINs. Try again shortly.",
                    code="pin_locked",
                    retry_after=locked_for,
                )
                return Response(
                    body,
                    status=s.HTTP_429_TOO_MANY_REQUESTS,
                    headers={"Retry-After": str(locked_for)},
                )
            body["attempts_remaining"] = pins.attempts_remaining(profile.pk)
            return Response(body, status=s.HTTP_401_UNAUTHORIZED)

        pins.clear_failures(profile.pk, session.pk)
        token, _ = Token.objects.get_or_create(user=profile)
        return Response(
            {"token": token.key, "user": UserSerializer(profile).data},
            status=s.HTTP_200_OK,
        )


class SetProfilePin(APIView):
    """POST /api/auth/profiles/<pk>/set-pin/ -- give a PARENT its first PIN.

    The carry-over path for accounts that existed before PINs did, and for
    a parent who signed up without choosing one. It only ever *adds* a PIN:
    changing one is done from inside the app, signed in, at
    ``POST /api/members/<pk>/pin/``.

    A profile may only be claimed here by proving it is yours, with that
    account's own password -- which means only parents can use this route,
    because a child profile has no password to prove itself with. A child's
    first PIN is set *for* them by a signed-in parent at
    ``POST /api/members/<pk>/pin/``.

    That asymmetry is deliberate. Reaching this screen only means someone
    typed the household password at some point; the device may well have
    been left unattended since. Letting that alone claim a PIN-less child
    profile would hand the first person to walk past a profile of their
    own, so PIN setup for children stays a thing a parent does on purpose,
    signed in.
    """

    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request, pk):
        session, error = require_session(request)
        if error:
            return error

        profile = profile_in_session(session, pk)
        if profile is None:
            return Response(
                {"detail": "No such profile.", "code": "profile_not_found"},
                status=s.HTTP_404_NOT_FOUND,
            )

        if profile.has_pin:
            return Response(
                {
                    "detail": "This profile already has a PIN. "
                    "A parent can reset it from the household screen.",
                    "code": "pin_already_set",
                },
                status=s.HTTP_409_CONFLICT,
            )

        if profile.role != "parent":
            return Response(
                {
                    "detail": "A parent sets this profile's PIN from the "
                    "household screen.",
                    "code": "parent_setup_required",
                },
                status=s.HTTP_409_CONFLICT,
            )

        serializer = SetPinSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=s.HTTP_400_BAD_REQUEST)

        denied = self._verify_parent_password(
            profile, serializer.validated_data.get("password", "")
        )
        if denied:
            return denied

        profile.set_pin(serializer.validated_data["pin"])
        pins.clear_failures(profile.pk, session.pk)
        return Response(
            {"detail": "PIN set.", "profile": ProfileSerializer(profile).data},
            status=s.HTTP_200_OK,
        )

    @staticmethod
    def _verify_parent_password(profile, password):
        """A parent profile is claimed with its own account password."""
        if not profile.has_usable_password():
            # A parent profile added from inside the app has no password to
            # check against, so this route cannot protect it. Another parent
            # sets its PIN from the household screen instead.
            return Response(
                {
                    "detail": "A parent must set this profile's PIN from the "
                    "household screen.",
                    "code": "parent_setup_required",
                },
                status=s.HTTP_409_CONFLICT,
            )
        if not password or not profile.check_password(password):
            return Response(
                {
                    "detail": "Enter the household password to set a parent's PIN.",
                    "code": "password_required",
                },
                status=s.HTTP_403_FORBIDDEN,
            )
        return None


class SwitchProfile(APIView):
    """POST /api/auth/switch-profile/ -- leave this profile, keep the household.

    Revokes the active profile's token (so the device is not left holding a
    credential for a profile nobody is using) and hands back the picker.
    The household session is untouched, which is what makes this different
    from signing out.
    """

    permission_classes = [IsAuthenticated]

    def post(self, request):
        Token.objects.filter(user=request.user).delete()

        session = sessions.session_from_request(request)
        if session is None:
            # Signed in without a session -- nothing to go back to, so the
            # client has to sign in to the household again.
            return Response(
                {"detail": "Signed out.", "code": "household_session_required"},
                status=s.HTTP_200_OK,
            )
        return Response(
            {
                "household": household_payload(session.household),
                "profiles": profiles_payload(session),
            },
            status=s.HTTP_200_OK,
        )


class Logout(APIView):
    """POST /api/auth/logout/ -- sign out of the household completely.

    Destroys the profile token *and* the household session. Allowed without
    a token so the picker's own "sign out" button works, where there is no
    active profile to authenticate as.
    """

    permission_classes = [AllowAny]

    def post(self, request):
        if request.user.is_authenticated:
            Token.objects.filter(user=request.user).delete()
        sessions.close_sessions_for_request(request)
        return Response(status=s.HTTP_204_NO_CONTENT)


class Me(RetrieveUpdateAPIView):
    """GET, PATCH /api/auth/me/ -- the active profile."""

    permission_classes = [IsAuthenticated]
    serializer_class = UserSerializer

    def get_object(self):
        return self.request.user
