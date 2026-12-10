from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import RedemptionViewSet, RewardViewSet

router = DefaultRouter()
router.register("rewards", RewardViewSet, basename="reward")
router.register("redemptions", RedemptionViewSet, basename="redemption")

urlpatterns = [path("", include(router.urls))]
