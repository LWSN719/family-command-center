"""Seed the badge catalog from achievement_app.catalog.

Idempotent and re-runnable: badges are matched on slug, so editing the
catalog and re-running this migration updates the copy in the database
without disturbing which members have earned what.
"""

from django.db import migrations

from achievement_app.catalog import CATALOG


def seed(apps, schema_editor):
    Achievement = apps.get_model("achievement_app", "Achievement")
    for entry in CATALOG:
        Achievement.objects.update_or_create(
            slug=entry["slug"],
            defaults={
                "name": entry["name"],
                "description": entry["description"],
                "icon": entry["icon"],
                "tier": entry["tier"],
                "criteria": entry["criteria"],
            },
        )


def unseed(apps, schema_editor):
    Achievement = apps.get_model("achievement_app", "Achievement")
    Achievement.objects.filter(
        slug__in=[entry["slug"] for entry in CATALOG]
    ).delete()


class Migration(migrations.Migration):

    dependencies = [("achievement_app", "0001_initial")]

    operations = [migrations.RunPython(seed, unseed)]
