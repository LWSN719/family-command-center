"""Project-level settings behaviour."""

from django.test import SimpleTestCase, override_settings
from django.urls import reverse


class CorsTests(SimpleTestCase):
    """CORS must actually be enforced -- the frontend depends on it."""

    def test_corsheaders_is_installed_and_ordered_correctly(self):
        from django.conf import settings

        self.assertIn("corsheaders", settings.INSTALLED_APPS)
        middleware = list(settings.MIDDLEWARE)
        self.assertIn("corsheaders.middleware.CorsMiddleware", middleware)
        self.assertLess(
            middleware.index("corsheaders.middleware.CorsMiddleware"),
            middleware.index("django.middleware.common.CommonMiddleware"),
            "CorsMiddleware must precede CommonMiddleware or preflight "
            "responses lose their headers.",
        )

    @override_settings(CORS_ALLOWED_ORIGINS=["http://localhost:5173"])
    def test_allowed_origin_gets_the_header(self):
        response = self.client.options(
            reverse("login"),
            HTTP_ORIGIN="http://localhost:5173",
            HTTP_ACCESS_CONTROL_REQUEST_METHOD="POST",
        )
        self.assertEqual(
            response.headers.get("Access-Control-Allow-Origin"),
            "http://localhost:5173",
        )

    @override_settings(CORS_ALLOWED_ORIGINS=["http://localhost:5173"])
    def test_unlisted_origin_gets_no_header(self):
        response = self.client.options(
            reverse("login"),
            HTTP_ORIGIN="https://evil.example.com",
            HTTP_ACCESS_CONTROL_REQUEST_METHOD="POST",
        )
        self.assertIsNone(response.headers.get("Access-Control-Allow-Origin"))

    def test_credentials_are_not_allowed_cross_origin(self):
        """Token auth travels in a header, so cookies never need to."""
        from django.conf import settings

        self.assertFalse(settings.CORS_ALLOW_CREDENTIALS)


class SettingsTests(SimpleTestCase):
    def test_secrets_come_from_the_environment(self):
        import inspect

        from config import settings as settings_module

        source = inspect.getsource(settings_module)
        self.assertIn('os.environ["DJANGO_SECRET_KEY"]', source)
        self.assertIn('os.environ["POSTGRES_PASSWORD"]', source)


class ProductionSettingsTests(SimpleTestCase):
    """config.settings_prod must satisfy `check --deploy`."""

    def setUp(self):
        # settings_prod does `from .settings import *`, so the base module has
        # to be reloaded under the patched environment too. Restore both
        # afterwards so later tests see the real values.
        self.addCleanup(self._restore)

    @staticmethod
    def _restore():
        import importlib
        import sys

        import config.settings

        importlib.reload(config.settings)
        # Drop the prod module rather than re-importing it: its secret-key
        # guard runs at import time and would fire again here.
        sys.modules.pop("config.settings_prod", None)

    def _load(self, **env):
        import importlib
        import os
        from unittest.mock import patch

        defaults = {
            "DJANGO_SECRET_KEY": "x" * 60,
            "DJANGO_ALLOWED_HOSTS": "api.example.com",
        }
        defaults.update(env)
        with patch.dict(os.environ, defaults, clear=False):
            import config.settings

            importlib.reload(config.settings)
            module = importlib.import_module("config.settings_prod")
            return importlib.reload(module)

    def test_debug_is_off_and_tls_is_enforced(self):
        prod = self._load()
        self.assertFalse(prod.DEBUG)
        self.assertTrue(prod.SECURE_SSL_REDIRECT)
        self.assertTrue(prod.SESSION_COOKIE_SECURE)
        self.assertTrue(prod.CSRF_COOKIE_SECURE)
        self.assertTrue(prod.SECURE_CONTENT_TYPE_NOSNIFF)
        self.assertGreater(prod.SECURE_HSTS_SECONDS, 0)

    def test_proxy_ssl_header_is_set_for_a_terminating_proxy(self):
        prod = self._load()
        self.assertEqual(
            prod.SECURE_PROXY_SSL_HEADER, ("HTTP_X_FORWARDED_PROTO", "https")
        )

    def test_allowed_hosts_comes_from_the_environment(self):
        prod = self._load(DJANGO_ALLOWED_HOSTS="a.example.com,b.example.com")
        self.assertEqual(prod.ALLOWED_HOSTS, ["a.example.com", "b.example.com"])

    def test_a_short_secret_key_is_refused(self):
        """A weak key is a vulnerability, so production refuses to boot."""
        with self.assertRaises(ValueError):
            self._load(DJANGO_SECRET_KEY="too-short")

    def test_email_backend_is_not_the_console(self):
        prod = self._load()
        self.assertNotIn("console", prod.MAILERS["default"]["BACKEND"])
