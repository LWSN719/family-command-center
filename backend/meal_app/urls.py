from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import MealViewSet

router = DefaultRouter()
router.register("meals", MealViewSet, basename="meal")

urlpatterns = [path("", include(router.urls))]
