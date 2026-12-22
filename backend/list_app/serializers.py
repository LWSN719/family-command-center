from rest_framework import serializers

from .models import ListItem, ShoppingList


class ListItemSerializer(serializers.ModelSerializer):
    done_by_name = serializers.SerializerMethodField()

    class Meta:
        model = ListItem
        fields = [
            "id",
            "shopping_list",
            "name",
            "quantity",
            "notes",
            "is_done",
            "done_at",
            "done_by",
            "done_by_name",
            "added_by",
        ]

        read_only_fields = [
            "id",
            "done_at",
            "done_by",
            "added_by",
            "shopping_list"
        ]

    def get_done_by_name(self, obj):
        if obj.done_by is None:
            return None

        full_name = obj.done_by.get_full_name()

        if full_name:
            return full_name

        return obj.done_by.username


class ShoppingListSerializer(serializers.ModelSerializer):
    item_count = serializers.SerializerMethodField()
    done_count = serializers.SerializerMethodField()

    class Meta:
        model = ShoppingList
        fields = [
            "id",
            "name",
            "description",
            "item_count",
            "done_count",
            "created_by",
        ]

        read_only_fields = [
            "id",
            "created_by",
            "item_count",
            "done_count"
        ]

    def get_item_count(self, obj):
        item_count = getattr(obj, "item_count_annotated", None)

        if item_count is not None:
            return item_count

        return obj.items.count()

    def get_done_count(self, obj):
        done_count = getattr(obj, "done_count_annotated", None)

        if done_count is not None:
            return done_count

        return obj.items.filter(is_done=True).count()