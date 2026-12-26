import os
import subprocess
import sys
from secrets import token_urlsafe
from unittest.mock import patch

from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from django.test import SimpleTestCase

from .env import (
    env_bool,
    env_count,
    env_email,
    env_key,
    env_list,
    env_origins,
    env_required,
    env_url_prefix,
)


class EnvHelperTests(SimpleTestCase):
    def test_required_variable_that_is_missing_or_blank_stops_startup(self):
        for environ in ({}, {"DB_PASSWORD": "  "}):
            with self.subTest(environ=environ), patch.dict(os.environ, environ, clear=True):
                with self.assertRaisesMessage(ImproperlyConfigured, "DB_PASSWORD"):
                    env_required("DB_PASSWORD")

    def test_a_key_that_could_be_guessed_stops_startup(self):
        key = token_urlsafe(50)
        with patch.dict(os.environ, {"JWT_SIGNING_KEY": key}):
            self.assertEqual(env_key("JWT_SIGNING_KEY"), key)
        for value in ("", "secret", key[:49]):
            with self.subTest(value=value), patch.dict(os.environ, {"JWT_SIGNING_KEY": value}):
                with self.assertRaisesMessage(ImproperlyConfigured, "JWT_SIGNING_KEY"):
                    env_key("JWT_SIGNING_KEY")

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

    def test_an_email_address_is_one_address_and_nothing_else(self):
        for value in ("", "me@example.com", " me+site@mail.example.com "):
            with self.subTest(value=value), patch.dict(os.environ, {"TO": value}):
                self.assertEqual(env_email("TO"), value.strip())
        for value in ("a@example.com,b@example.com", "Me <me@example.com>", "me", "me@localhost2"):
            with self.subTest(value=value), patch.dict(os.environ, {"TO": value}):
                with self.assertRaisesMessage(ImproperlyConfigured, "TO must be one email"):
                    env_email("TO")

    def test_a_url_prefix_starts_with_a_slash_and_does_not_end_with_one(self):
        for value in ("", "/portfolio", "/owner/portfolio-2"):
            with self.subTest(value=value), patch.dict(os.environ, {"PREFIX": value}):
                self.assertEqual(env_url_prefix("PREFIX"), value)
        for value in ("portfolio", "/portfolio/", "/", "//evil.example", "/a b"):
            with self.subTest(value=value), patch.dict(os.environ, {"PREFIX": value}):
                with self.assertRaisesMessage(ImproperlyConfigured, "PREFIX"):
                    env_url_prefix("PREFIX")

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
            "NUM_PROXIES": "1",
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

    def test_the_site_works_under_a_url_prefix(self):
        # The first path is what a host sends that cuts the prefix off, the second one
        # what it sends otherwise.
        script = (
            "import tempfile\n"
            "from io import BytesIO\n"
            "from pathlib import Path\n"
            "from django.conf import settings\n"
            "with tempfile.TemporaryDirectory() as folder:\n"
            "    Path(folder, 'style.css').write_text('body {}')\n"
            "    settings.STATIC_ROOT = folder\n"
            "    from config.wsgi import application\n"
            "    def get(path):\n"
            "        environ = {'REQUEST_METHOD': 'GET', 'PATH_INFO': path, 'wsgi.input': BytesIO(),\n"
            "                   'SERVER_NAME': 'testserver', 'SERVER_PORT': '80', 'wsgi.url_scheme': 'http'}\n"
            "        answer = []\n"
            "        body = application(environ, lambda status, headers: answer.append(status))\n"
            "        content = b''.join(body).decode()\n"
            "        getattr(body, 'close', lambda: None)()\n"
            "        return answer[0], content\n"
            "    for path in ('/api/docs/', '/portfolio/api/docs/'):\n"
            "        status, page = get(path)\n"
            "        print(status, '\"/portfolio/api/schema/\"' in page, '\"/portfolio/static/' in page)\n"
            "    print(*get('/portfolio/static/style.css'))\n"
            "    print(get('/portfoliox/api/docs/')[0])\n"
            "    print(settings.SESSION_COOKIE_PATH, settings.CSRF_COOKIE_PATH)\n"
        )

        ran = self.run_python("-c", script, DJANGO_URL_PREFIX="/portfolio", DJANGO_HTTPS="False")

        self.assertEqual(
            ran.stdout.splitlines(),
            [
                "200 OK True True",
                "200 OK True True",
                "200 OK body {}",
                "404 Not Found",
                "/portfolio/ /portfolio/",
            ],
            ran.stderr,
        )

    def test_the_host_encrypts_its_database_connection_and_takes_smaller_images(self):
        script = (
            "from django.conf import settings\n"
            "print(settings.DATABASES['default']['OPTIONS']['sslmode'], settings.IMAGE_MAX_PIXELS)\n"
        )
        environment = {"DJANGO_SETTINGS_MODULE": "config.settings"}

        host = self.run_python(
            "-c", script, DB_SSLMODE="require", IMAGE_MAX_PIXELS="4000000", **environment
        )
        usual = self.run_python("-c", script, DB_SSLMODE="", IMAGE_MAX_PIXELS="", **environment)

        self.assertEqual(host.stdout.split(), ["require", "4000000"], host.stderr)
        self.assertEqual(usual.stdout.split(), ["prefer", "12500000"], usual.stderr)

    def test_the_email_needs_a_server_and_a_sender_once_somebody_should_get_it(self):
        def read(**variables):
            script = (
                "from django.conf import settings\n"
                "print(settings.EMAIL_HOST, settings.EMAIL_PORT, settings.EMAIL_USE_TLS,"
                " settings.EMAIL_USE_SSL, settings.DEFAULT_FROM_EMAIL)\n"
            )
            empty = dict.fromkeys(
                ("CONTACT_NOTIFY_EMAIL", "EMAIL_HOST", "EMAIL_PORT", "EMAIL_HOST_USER",
                 "EMAIL_HOST_PASSWORD", "EMAIL_FROM"),
                "",
            )
            return self.run_python(
                "-c",
                script,
                DJANGO_SETTINGS_MODULE="config.settings",
                **{**empty, **variables},
            )

        on = {"CONTACT_NOTIFY_EMAIL": "me@example.com", "EMAIL_HOST": "smtp.example.com"}
        user = {"EMAIL_HOST_USER": "form@example.com"}
        with_login = read(**on, **user, EMAIL_HOST_PASSWORD="secret")
        without_login = read(**on, EMAIL_PORT="465", EMAIL_FROM="site@example.com")
        no_password = read(**on, **user)
        no_sender = read(**on)
        no_address = read(**on, EMAIL_HOST_USER="apikey", EMAIL_HOST_PASSWORD="secret")
        no_server = read(CONTACT_NOTIFY_EMAIL="me@example.com")
        switched_off = read()

        self.assertEqual(
            with_login.stdout.split(),
            ["smtp.example.com", "587", "True", "False", "form@example.com"],
            with_login.stderr,
        )
        self.assertEqual(
            without_login.stdout.split(),
            ["smtp.example.com", "465", "False", "True", "site@example.com"],
            without_login.stderr,
        )
        # An email that nobody could send would only show in the log, much later.
        self.assertIn("Set the EMAIL_HOST_PASSWORD", no_password.stderr)
        self.assertIn("Set the EMAIL_FROM", no_sender.stderr)
        self.assertIn("EMAIL_HOST_USER must be one email address", no_address.stderr)
        self.assertIn("Set the EMAIL_HOST ", no_server.stderr)
        self.assertEqual(switched_off.returncode, 0, switched_off.stderr)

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

    def test_https_without_the_number_of_proxies_stops_startup(self):
        # Otherwise all visitors would share one login limit, and nobody would notice.
        for number in ("", "0"):
            with self.subTest(number=number):
                ran = self.run_python(
                    "manage.py", "check", DJANGO_HTTPS="True", NUM_PROXIES=number
                )
                self.assertEqual(ran.returncode, 1)
                self.assertIn("NUM_PROXIES has to be 1 or more", ran.stderr)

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
            "logging.getLogger('apps.contact.views').info('not worth a line')\n"
            "logging.getLogger('apps.accounts.signals').info('Login from 192.0.2.1.')\n"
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
        self.assertNotIn("not worth a line", ran.stderr)
        self.assertIn("INFO apps.accounts.signals: Login from 192.0.2.1.", ran.stderr)
        # Everybody can cause these two, as often as they like.
        self.assertNotIn("Not Found", ran.stderr)
        self.assertNotIn("TooManyFieldsSent", ran.stderr)
        # And these two may mean that a setting is wrong.
        self.assertIn("WARNING django.security.csrf: Forbidden", ran.stderr)
        self.assertIn("You may need to add 'evil.example' to ALLOWED_HOSTS.", ran.stderr)
