from django.conf import settings
from django.db import models


class Meal(models.Model):
    BREAKFAST = "breakfast"
    LUNCH = "lunch"
    DINNER = "dinner"
    SNACK = "snack"

    SLOT_CHOICES = [
        (BREAKFAST, "Breakfast"),
        (LUNCH, "Lunch"),
        (DINNER, "Dinner"),
        (SNACK, "Snack"),
    ]

    household = models.ForeignKey(
        "household_app.Household",
        on_delete=models.CASCADE,
        related_name="meals"
    )

    date = models.DateField(db_index=True)

    slot = models.CharField(
        max_length=20,
        choices=SLOT_CHOICES,
        default=DINNER
    )

    name = models.CharField(max_length=200)
    notes = models.TextField(blank=True)
    recipe_url = models.URLField(blank=True)

    cook = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="meals_cooking"
    )

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="meals_created"
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["date", "slot", "id"]

        indexes = [
            models.Index(fields=["household", "date"])
        ]

        constraints = [
            models.UniqueConstraint(
                fields=["household", "date", "slot"],
                name="one_meal_per_slot_per_day"
            )
        ]

    def __str__(self):
        return f"{self.date} {self.slot}: {self.name}"