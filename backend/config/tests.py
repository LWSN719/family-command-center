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
