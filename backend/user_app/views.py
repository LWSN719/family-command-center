from django.contrib.auth import authenticate
from django.db import transaction
from rest_framework import status as s
from rest_framework.authtoken.models import Token
from rest_framework.generics import RetrieveUpdateAPIView
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .serializers import LoginSerializer, RegisterSerializer, UserSerializer


class Register(APIView):
    """POST /api/auth/register/ -- create an account and issue a token."""

    permission_classes = [AllowAny]
    authentication_classes = []

    @transaction.atomic
    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=s.HTTP_400_BAD_REQUEST)

        user = serializer.save()
        token, _ = Token.objects.get_or_create(user=user)
        return Response(
            {"token": token.key, "user": UserSerializer(user).data},
            status=s.HTTP_201_CREATED,
        )


class Login(APIView):
    """POST /api/auth/login/ -- exchange credentials for a token."""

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
        if user is None:
            # One message for both bad username and bad password, so the
            # endpoint can't be used to enumerate accounts.
            return Response(
                {
                    "detail": "Invalid username or password.",
                    "code": "invalid_credentials",
                },
                status=s.HTTP_401_UNAUTHORIZED,
            )

        token, _ = Token.objects.get_or_create(user=user)
        return Response(
            {"token": token.key, "user": UserSerializer(user).data},
            status=s.HTTP_200_OK,
        )


class Logout(APIView):
    """POST /api/auth/logout/ -- destroy the caller's token."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        Token.objects.filter(user=request.user).delete()
        return Response(status=s.HTTP_204_NO_CONTENT)


class Me(RetrieveUpdateAPIView):
    """GET, PATCH /api/auth/me/ -- the caller's own profile."""

    permission_classes = [IsAuthenticated]
    serializer_class = UserSerializer

    def get_object(self):
        return self.request.user
