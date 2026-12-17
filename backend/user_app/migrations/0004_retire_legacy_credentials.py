"""Carry existing accounts over to profile-and-PIN sign-in.

No account, household, mission, XP event, reward or achievement is deleted,
and every user id is preserved, so all of those foreign keys keep pointing
at the same people.

What is retired is credentials, because every one of them is a way into the
app that skips the new front door:

1. **Every auth token.** A token issued under the old design signs its
   holder straight into a profile with no household password and no PIN --
   for a child *or* a parent -- and tokens never expire on a timer. Leaving
   even one alive would mean a browser that never sees the new flow at all.
   Revoking them costs each person one sign-in; leaving them costs the
   refactor its point. Only the credential is removed: the accounts, and
   everything attached to them, are untouched.

2. **Child account passwords.** Children no longer have a login of their
   own. ``POST /api/auth/login/`` refuses any child account outright, but a
   working password on the row is a second door to the same house -- one
   that any later change to that endpoint could swing open. It is replaced
   with an unusable password, which is what every child profile created
   from now on gets anyway.

Parents keep their usernames and passwords: those *become* the household's
login. Nobody has a PIN yet, so every profile starts at ``has_pin: false``:

* a parent chooses their own PIN at the picker, proving it with their
  account password (``POST /api/auth/profiles/<id>/set-pin/``);
* a child's first PIN is set for them by a signed-in parent
  (``POST /api/members/<id>/pin/``), because a child profile has no
  password with which to prove itself.

This migration is not reversible in the strict sense -- a password hash
cannot be un-hashed, and a revoked token cannot be un-revoked -- so
reversing it is a no-op. Reversing the schema migration below it is still
safe. Take a database backup before applying it to anything you care about.
"""

from django.contrib.auth.hashers import make_password
from django.db import migrations


def retire_legacy_credentials(apps, schema_editor):
    User = apps.get_model("user_app", "User")
    Token = apps.get_model("authtoken", "Token")

    # Every browser comes back in through household login + PIN.
    Token.objects.all().delete()

    # make_password(None) is Django's "unusable password" marker. The
    # ModelBackend refuses it, so no password can ever match. Rows that are
    # already unusable are skipped, which keeps this idempotent.
    User.objects.filter(role="child").exclude(password__startswith="!").update(
        password=make_password(None)
    )


class Migration(migrations.Migration):

    dependencies = [
        ("authtoken", "0004_alter_tokenproxy_options"),
        ("user_app", "0003_profile_pins_and_household_sessions"),
    ]

    operations = [
        migrations.RunPython(retire_legacy_credentials, migrations.RunPython.noop),
    ]
