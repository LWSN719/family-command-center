"""Production settings for the EC2 deployment.

Run with DJANGO_SETTINGS_MODULE=config.settings_prod. Everything here is
what `manage.py check --deploy` asks for; the base settings stay tuned for
local development.

Assumes TLS terminates at a reverse proxy (nginx or an ALB) in front of
gunicorn, which is why SECURE_PROXY_SSL_HEADER is set.
"""

import os

from .settings import *  # noqa: F401,F403

DEBUG = False

# No silent fallback: a missing ALLOWED_HOSTS in production should fail loudly
# rather than serve every Host header.
ALLOWED_HOSTS = [
    h.strip() for h in os.environ["DJANGO_ALLOWED_HOSTS"].split(",") if h.strip()
]

# --- TLS -----------------------------------------------------------------
# The proxy terminates TLS and forwards this header.
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_SSL_REDIRECT = os.getenv("DJANGO_SECURE_SSL_REDIRECT", "True") == "True"

SECURE_HSTS_SECONDS = int(os.getenv("DJANGO_HSTS_SECONDS", 60 * 60 * 24 * 365))
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True

SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SECURE_CONTENT_TYPE_NOSNIFF = True

# --- Secrets -------------------------------------------------------------
# A short or auto-generated key is a real vulnerability, not a warning.
if len(SECRET_KEY) < 50:  # noqa: F405
    raise ValueError(
        "DJANGO_SECRET_KEY must be at least 50 characters in production. "
        "Generate one with: python -c "
        "'from django.core.management.utils import get_random_secret_key as k; print(k())'"
    )

# --- Email ---------------------------------------------------------------
# The console backend is a development-only backend and check --deploy
# rejects it outright.
MAILERS = {
    "default": {
        "BACKEND": os.getenv(
            "DJANGO_EMAIL_BACKEND", "django.core.mail.backends.smtp.EmailBackend"
        ),
        "HOST": os.getenv("EMAIL_HOST", ""),
        "PORT": int(os.getenv("EMAIL_PORT", 587)),
        "USERNAME": os.getenv("EMAIL_HOST_USER", ""),
        "PASSWORD": os.getenv("EMAIL_HOST_PASSWORD", ""),
        "USE_TLS": os.getenv("EMAIL_USE_TLS", "True") == "True",
    }
}

# --- Static files --------------------------------------------------------
STATIC_ROOT = BASE_DIR / "staticfiles"  # noqa: F405

# --- Logging -------------------------------------------------------------
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "verbose": {
            "format": "{levelname} {asctime} {name} {message}",
            "style": "{",
        }
    },
    "handlers": {
        "console": {"class": "logging.StreamHandler", "formatter": "verbose"}
    },
    "root": {"handlers": ["console"], "level": os.getenv("DJANGO_LOG_LEVEL", "INFO")},
}
