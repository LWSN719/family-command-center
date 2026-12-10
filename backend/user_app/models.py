from django.db import models
from django.contrib.auth.models import AbstractUser



class User(AbstractUser):
    ROLE_CHOICES = [
        ('parent', 'Parent'),
        ('child', 'Child'),
    ]

    role = models.CharField(
        max_length=10, 
        choices=ROLE_CHOICES,
        default = 'parent'
    )

    xp_total = models.PositiveIntegerField(default=0)
    avatar_color = models.CharField(max_length=20, default='blue')

    household = models.ForeignKey(
        "household_app.Household",
        on_delete=models.SET_NULL,
        null = True,
        blank=True,
        related_name="members"
    )


