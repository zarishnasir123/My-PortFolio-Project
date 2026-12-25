import os
import subprocess
import sys
from secrets import token_urlsafe
from unittest.mock import patch

from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from django.test import SimpleTestCase

from .env import env_bool, env_count, env_list, env_origins, env_required


class EnvHelperTests(SimpleTestCase):
    def test_required_variable_that_is_missing_or_blank_stops_startup(self):
        for environ in ({}, {"DB_PASSWORD": "  "}):
            with self.subTest(environ=environ), patch.dict(os.environ, environ, clear=True):
                with self.assertRaisesMessage(ImproperlyConfigured, "DB_PASSWORD"):
                    env_required("DB_PASSWORD")

    def test_bool_takes_true_or_false_and_nothing_else(self):
        for value, expected in {"True": True, "False": False, "": False}.items():
            with self.subTest(value=value), patch.dict(os.environ, {"FLAG": value}):
                self.assertIs(env_bool("FLAG"), expected)
        with patch.dict(os.environ, {}, clear=True):
            self.assertIs(env_bool("FLAG"), False)
        # As a silent False it would leave HTTPS off, and nobody would notice.
        for value in ("true", "1", "True "):
            with self.subTest(value=value), patch.dict(os.environ, {"FLAG": value}):
                with self.assertRaisesMessage(ImproperlyConfigured, "FLAG"):
                    env_bool("FLAG")

    def test_list_ignores_spaces_and_empty_items(self):
        with patch.dict(os.environ, {"HOSTS": " a.com, b.com ,,"}):
            self.assertEqual(env_list("HOSTS"), ["a.com", "b.com"])

    def test_origins_are_taken_as_a_browser_sends_them(self):
        sites = "http://localhost:3000, https://portfolio.example"
        with patch.dict(os.environ, {"SITES": sites}):
            self.assertEqual(
                env_origins("SITES"), ["http://localhost:3000", "https://portfolio.example"]
            )
        with patch.dict(os.environ, {}, clear=True):
            self.assertEqual(env_origins("SITES"), [])

    def test_an_origin_in_any_other_form_stops_startup(self):
        for value in (
            # Without its scheme it would let in pages that have no origin at all.
            "portfolio.example",
            "https://portfolio.example/",
            "https://portfolio.example/app",
            "https://Portfolio.example",
            "https://portfolio.example:443",
            "https://.vercel.app",
            "https://",
            "https://*.vercel.app",
            "*",
            "null",
            "ftp://portfolio.example",
        ):
            with self.subTest(value=value), patch.dict(os.environ, {"SITES": value}):
                with self.assertRaisesMessage(ImproperlyConfigured, "SITES"):
                    env_origins("SITES")

    def test_count_is_a_whole_number_or_the_default(self):
        for value, expected in {"": 0, "  ": 0, "0": 0, " 2 ": 2}.items():
            with self.subTest(value=value), patch.dict(os.environ, {"NUM_PROXIES": value}):
                self.assertEqual(env_count("NUM_PROXIES", 0), expected)
        with patch.dict(os.environ, {}, clear=True):
            self.assertEqual(env_count("NUM_PROXIES", 0), 0)

    def test_count_that_is_not_a_whole_number_stops_startup(self):
        for value in ("-1", "1.5", "one", "\u0661"):
            with self.subTest(value=value), patch.dict(os.environ, {"NUM_PROXIES": value}):
                with self.assertRaisesMessage(ImproperlyConfigured, "NUM_PROXIES"):
                    env_count("NUM_PROXIES", 0)


class HostSettingsTests(SimpleTestCase):
    """
    The settings as the host will have them, with DEBUG off.

    They are read when Django starts, so each test needs a process of its own.
    """

    def run_python(self, *arguments, **variables):
        host = {
            **os.environ,
            "DJANGO_DEBUG": "False",
            "DJANGO_SECRET_KEY": token_urlsafe(50),
            "DJANGO_ALLOWED_HOSTS": "testserver",
            **variables,
        }
        return subprocess.run(
            [sys.executable, *arguments],
            cwd=settings.BASE_DIR,
            env=host,
            capture_output=True,
            text=True,
        )

    def test_djangos_deployment_check_passes_once_https_and_hsts_are_set(self):
        command = ("manage.py", "check", "--deploy", "--fail-level", "WARNING")

        ready = self.run_python(*command, DJANGO_HTTPS="True", DJANGO_HSTS_SECONDS="3600")
        hsts_forgotten = self.run_python(*command, DJANGO_HTTPS="True", DJANGO_HSTS_SECONDS="")

        self.assertEqual(ready.returncode, 0, ready.stderr)
        # HSTS binds the other sites of the hostname too, so it is never on by
        # itself. The check keeps asking until someone has decided.
        self.assertEqual(hsts_forgotten.returncode, 1)
        self.assertIn("security.W004", hsts_forgotten.stderr)

    def test_a_site_for_cors_that_is_written_wrongly_stops_startup(self):
        # A server starts without Django's checks, so the settings refuse it themselves.
        ran = self.run_python(
            "-c", "import django; django.setup()", CORS_ALLOWED_ORIGINS="portfolio.example"
        )

        self.assertNotEqual(ran.returncode, 0)
        self.assertIn("CORS_ALLOWED_ORIGINS", ran.stderr)

    def test_with_https_switched_on_plain_http_is_sent_to_https(self):
        script = (
            "import django; django.setup()\n"
            "from django.test import Client\n"
            "plain = Client().get('/api/nothing/')\n"
            "secure = Client().get('/api/nothing/', HTTP_X_FORWARDED_PROTO='https')\n"
            "print(plain.status_code, plain['Location'])\n"
            "print(secure.status_code, secure['Strict-Transport-Security'])\n"
        )

        ran = self.run_python("-c", script, DJANGO_HTTPS="True", DJANGO_HSTS_SECONDS="120")

        # The second request says what the host's proxy says about a visitor on HTTPS.
        self.assertEqual(
            ran.stdout.splitlines(),
            [
                "301 https://testserver/api/nothing/",
                "404 max-age=120",
            ],
            ran.stderr,
        )

    def test_a_crash_is_written_to_stderr_and_everyday_refusals_are_not(self):
        script = (
            "import logging\n"
            "import django; django.setup()\n"
            "from unittest.mock import patch\n"
            "from django.test import Client\n"
            "from common.views import HealthCheckView\n"
            "client = Client(raise_request_exception=False)\n"
            "client.get('/api/nothing/')\n"
            "client.get('/api/v1/projects/?' + 'a&' * 1001)\n"
            "client.get('/api/health/', HTTP_HOST='evil.example')\n"
            "Client(enforce_csrf_checks=True).post('/admin/logout/')\n"
            "error = RuntimeError('the reason\\nand a quoted row')\n"
            "with patch.object(HealthCheckView, 'get', side_effect=error):\n"
            "    print(client.get('/api/health/').status_code)\n"
            "logging.getLogger('apps.contact.views').warning('a line of our own')\n"
            "server = logging.getLogger('django.server')\n"
            "print(len(server.handlers), server.disabled)\n"
        )

        ran = self.run_python("-c", script, DJANGO_HTTPS="False")

        # The second line: runserver still has its own handler for its request lines.
        self.assertEqual(ran.stdout.split(), ["500", "1", "False"], ran.stderr)
        # The host keeps stderr in its log. Without LOGGING the traceback would be
        # mailed to ADMINS, and there are none.
        self.assertIn("ERROR django.request: Internal Server Error: /api/health/", ran.stderr)
        self.assertEqual(ran.stderr.count("RuntimeError: the reason"), 1)
        self.assertNotIn("a quoted row", ran.stderr)
        self.assertIn("WARNING apps.contact.views: a line of our own", ran.stderr)
        # Everybody can cause these two, as often as they like.
        self.assertNotIn("Not Found", ran.stderr)
        self.assertNotIn("TooManyFieldsSent", ran.stderr)
        # And these two may mean that a setting is wrong.
        self.assertIn("WARNING django.security.csrf: Forbidden", ran.stderr)
        self.assertIn("You may need to add 'evil.example' to ALLOWED_HOSTS.", ran.stderr)
