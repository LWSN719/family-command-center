from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import XPEventViewSet

router = DefaultRouter()
router.register("xp-events", XPEventViewSet, basename="xpevent")

urlpatterns = [path("", include(router.urls))]
