"""Test settings: same as config.settings, but fast.

Run with:  python manage.py test --settings=config.settings_test
"""

from .settings import *  # noqa: F401,F403

# PBKDF2 is deliberately slow; that cost dominates a suite that creates a
# user per test. MD5 is fine here because no test asserts on hash strength.
PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]

# Don't let tests reach a real Redis.
CACHES = {
    "default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}
}

MAILERS = {
    "default": {"BACKEND": "django.core.mail.backends.locmem.EmailBackend"}
}
DEBUG = False
