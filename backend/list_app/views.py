from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.response import Response

from household_app.mixins import (
    HouseholdScopedViewSet,
    ParentWritesViewSet
)
from household_app.permissions import IsHouseholdMember

from .models import ListItem, ShoppingList
from .serializers import ListItemSerializer, ShoppingListSerializer


class ShoppingListViewSet(ParentWritesViewSet):
    queryset = ShoppingList.objects.select_related("created_by")

    serializer_class = ShoppingListSerializer
    permission_classes = [IsHouseholdMember]
    parent_required_message = "Only a parent can manage lists."

    def get_queryset(self):
        queryset = super().get_queryset()

        queryset = queryset.annotate(
            item_count_annotated=Count(
                "items",
                distinct=True
            ),
            done_count_annotated=Count(
                "items",
                filter=Q(items__is_done=True),
                distinct=True
            )
        )

        return queryset.order_by("name", "id")

    @action(detail=True, methods=["get", "post"], url_path="items")
    def items(self, request, pk=None):
        shopping_list = self.get_object()

        if request.method == "GET":
            queryset = shopping_list.items.select_related(
                "done_by", "added_by"
            )

            page = self.paginate_queryset(queryset)

            if page is not None:
                serializer = ListItemSerializer(
                    page,
                    many=True,
                    context=self.get_serializer_context()
                )

                return self.get_paginated_response(serializer.data)

            serializer = ListItemSerializer(
                queryset,
                many=True,
                context=self.get_serializer_context()
            )

            return Response(serializer.data)

        serializer = ListItemSerializer(
            data=request.data,
            context=self.get_serializer_context()
        )

        serializer.is_valid(raise_exception=True)

        item = serializer.save(
            shopping_list=shopping_list,
            household=request.user.household,
            added_by=request.user
        )

        self._sync_done_fields(item, request.user)

        serializer = ListItemSerializer(
            item,
            context=self.get_serializer_context()
        )

        return Response(
            serializer.data,
            status=status.HTTP_201_CREATED
        )

    @staticmethod
    def _sync_done_fields(item, user):
        if item.is_done and item.done_at is None:
            item.done_at = timezone.now()
            item.done_by = user

            item.save(
                update_fields=["done_at", "done_by"]
            )


class ListItemViewSet(HouseholdScopedViewSet):
    queryset = ListItem.objects.select_related(
        "done_by",
        "added_by",
        "shopping_list"
    )

    serializer_class = ListItemSerializer
    permission_classes = [IsHouseholdMember]

    http_method_names = [
        "get",
        "patch",
        "delete",
        "head",
        "options"
    ]

    def perform_update(self, serializer):
        was_done = serializer.instance.is_done

        item = serializer.save()

        now_done = item.is_done

        if now_done and not was_done:
            item.done_at = timezone.now()
            item.done_by = self.request.user

            item.save(
                update_fields=["done_at", "done_by"]
            )

        elif was_done and not now_done:
            item.done_at = None
            item.done_by = None

            item.save(
                update_fields=["done_at", "done_by"]
            )