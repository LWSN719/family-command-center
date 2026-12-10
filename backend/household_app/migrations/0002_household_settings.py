from django.db import migrations, models

import household_app.models


def backfill_invite_codes(apps, schema_editor):
    Household = apps.get_model("household_app", "Household")
    seen = set()
    for household in Household.objects.filter(models.Q(invite_code="") | models.Q(invite_code=None)):
        code = household_app.models.generate_invite_code()
        while code in seen or Household.objects.filter(invite_code=code).exists():
            code = household_app.models.generate_invite_code()
        seen.add(code)
        household.invite_code = code
        household.save(update_fields=["invite_code"])


class Migration(migrations.Migration):

    dependencies = [
        ("household_app", "0001_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="household",
            name="invite_code",
            field=models.CharField(max_length=16, null=True),
        ),
        migrations.RunPython(backfill_invite_codes, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="household",
            name="invite_code",
            field=models.CharField(db_index=True, max_length=16, unique=True),
        ),
        migrations.AddField(
            model_name="household",
            name="timezone",
            field=models.CharField(default="UTC", max_length=64),
        ),
        migrations.AddField(
            model_name="household",
            name="country_code",
            field=models.CharField(default="US", max_length=2),
        ),
        migrations.AddField(
            model_name="household",
            name="latitude",
            field=models.FloatField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="household",
            name="longitude",
            field=models.FloatField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="household",
            name="location_label",
            field=models.CharField(blank=True, max_length=120),
        ),
        migrations.AlterModelOptions(
            name="household",
            options={"ordering": ["name"]},
        ),
    ]
