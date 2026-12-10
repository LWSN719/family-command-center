from django.conf import settings
from django.db import models


class ShoppingList(models.Model):
    """A list of things to buy. Personal to-dos are missions, not lists."""

    household = models.ForeignKey(
        "household_app.Household", on_delete=models.CASCADE, related_name="lists"
    )
    name = models.CharField(max_length=120)
    description = models.TextField(blank=True)

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="lists_created",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name", "id"]

    def __str__(self):
        return self.name


class ListItem(models.Model):
    """One line on a list. Any member may add or check these off."""

    shopping_list = models.ForeignKey(
        ShoppingList, on_delete=models.CASCADE, related_name="items"
    )
    # Denormalized so household scoping works without a join on every query.
    household = models.ForeignKey(
        "household_app.Household", on_delete=models.CASCADE, related_name="list_items"
    )

    name = models.CharField(max_length=200)
    quantity = models.CharField(max_length=40, blank=True)
    notes = models.CharField(max_length=200, blank=True)

    is_done = models.BooleanField(default=False)
    done_at = models.DateTimeField(null=True, blank=True)
    done_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="list_items_done",
    )

    added_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="list_items_added",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["is_done", "created_at", "id"]
        indexes = [models.Index(fields=["household", "shopping_list", "is_done"])]

    def __str__(self):
        return self.name
