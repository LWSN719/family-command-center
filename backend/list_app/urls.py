from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import ListItemViewSet, ShoppingListViewSet

router = DefaultRouter()
router.register("lists", ShoppingListViewSet, basename="list")
router.register("list-items", ListItemViewSet, basename="listitem")

urlpatterns = [path("", include(router.urls))]
