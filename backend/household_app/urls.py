from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import HouseholdViewSet, JoinHousehold, MemberViewSet

router = DefaultRouter()
router.register("households", HouseholdViewSet, basename="household")
router.register("members", MemberViewSet, basename="member")

urlpatterns = [
    # Must precede the router so "join" isn't captured as a household pk.
    path("households/join/", JoinHousehold.as_view(), name="household-join"),
    path("", include(router.urls)),
]
