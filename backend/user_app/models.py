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

    # Both of these are CACHES of the XP ledger (xp_app.XPEvent), kept in
    # the same transaction as the ledger write. The ledger is the source of
    # truth; see xp_app.services.recalculate_member_xp.
    #
    # xp_total is lifetime earned -- it only ever grows, and it is what
    # drives level and achievements, so spending XP never costs a member a
    # level they already earned.
    xp_total = models.PositiveIntegerField(default=0)
    # xp_balance is spendable: lifetime earned minus what has been redeemed.
    xp_balance = models.IntegerField(default=0)
    avatar_color = models.CharField(max_length=20, default='blue')

    household = models.ForeignKey(
        "household_app.Household",
        on_delete=models.SET_NULL,
        null = True,
        blank=True,
        related_name="members"
    )


