"""
Django settings for the portfolio backend.

Every value that differs between development and production comes from the
environment. Locally those variables are loaded from the .env file.
"""
import os
from datetime import timedelta
from pathlib import Path

from django.core.exceptions import ImproperlyConfigured
from dotenv import load_dotenv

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

BASE_DIR = Path(__file__).resolve().parent.parent

# Variables that are already set win over .env, so a host can set its own.
load_dotenv(BASE_DIR / ".env")


# Core

SECRET_KEY = env_key("DJANGO_SECRET_KEY")

DEBUG = env_bool("DJANGO_DEBUG")

ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS")

# A host can serve several sites under one hostname, and this one lies under /portfolio there.
# Every address that Django writes starts with it. Empty on your own computer.
URL_PREFIX = env_url_prefix("DJANGO_URL_PREFIX")
FORCE_SCRIPT_NAME = URL_PREFIX or None

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    # Third-party
    "corsheaders",
    "django_filters",
    "drf_spectacular",
    "drf_spectacular_sidecar",
    "rest_framework",
    "rest_framework_simplejwt.token_blacklist",
    # Local
    "apps.accounts",
    "apps.profile",
    "apps.skills",
    "apps.projects",
    "apps.contact",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    # Directly below SecurityMiddleware, and above every other middleware that
    # can answer by itself, so that its answer gets the CORS headers too.
    "corsheaders.middleware.CorsMiddleware",
    # Serves the files of Django admin and the documentation on the host. In debug
    # mode runserver does it.
    *([] if DEBUG else ["whitenoise.middleware.WhiteNoiseMiddleware"]),
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    # Below the CSRF check, so that a form from another site does not count, and
    # below AuthenticationMiddleware, because the limit looks at request.user.
    "apps.accounts.middleware.AdminLoginThrottleMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"


# Database

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": env_required("DB_NAME"),
        "USER": env_required("DB_USER"),
        "PASSWORD": env_required("DB_PASSWORD"),
        "HOST": os.environ.get("DB_HOST", "localhost"),
        "PORT": os.environ.get("DB_PORT", "5432"),
        "OPTIONS": {
            # Give up after 5 seconds instead of hanging when PostgreSQL is unreachable.
            "connect_timeout": 5,
            # "require" on the host, where the database is another computer.
            "sslmode": os.environ.get("DB_SSLMODE") or "prefer",
        },
    }
}

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"


# Authentication

# Must stay fixed: changing it after the first migration means repairing the schema by hand.
AUTH_USER_MODEL = "accounts.User"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
        # The password is the only lock, and the login limit counts per address: somebody
        # with many addresses has many tries.
        "OPTIONS": {"min_length": 15},
    },
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]


# Django REST Framework

REST_FRAMEWORK = {
    # Deny by default: every view is admin-only unless it opts in to AllowAny,
    # so a forgotten permission_classes rejects requests instead of leaking data.
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAdminUser"],
    # Bearer tokens only. Django admin keeps its session login, but that session
    # does not open the API.
    "DEFAULT_AUTHENTICATION_CLASSES": ["apps.accounts.authentication.TokenAuthentication"],
    # JSON in, JSON out. Upload views opt in to multipart themselves.
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_PARSER_CLASSES": ["common.parsers.JSONParser"],
    "DEFAULT_CONTENT_NEGOTIATION_CLASS": "common.negotiation.JSONNegotiation",
    "EXCEPTION_HANDLER": "common.errors.exception_handler",
    "DEFAULT_SCHEMA_CLASS": "common.schema.APISchema",
    "TEST_REQUEST_DEFAULT_FORMAT": "json",
    # Requests per address. A view is limited only when it names one of these scopes.
    # "login" also counts the tries at Django admin's login form.
    "DEFAULT_THROTTLE_RATES": {"contact": "10/day", "login": "20/hour", "docs": "60/hour"},
    # How many proxies stand between a visitor and Django. With 0 the address of
    # the connection counts and X-Forwarded-For is ignored. Left unset, DRF would
    # trust that header, and a client could invent a new address for every request.
    "NUM_PROXIES": env_count("NUM_PROXIES", 0),
    # Without this list the documentation puts whatever stands behind ?version= into a
    # header of its answer.
    "ALLOWED_VERSIONS": ["v1"],
}


# API documentation (drf-spectacular)

SPECTACULAR_SETTINGS = {
    "TITLE": "Developer Portfolio API",
    "DESCRIPTION": (
        "The content of a developer portfolio. Visitors read the published projects, "
        "the profile, the skills and the education, and send a message. One administrator "
        "manages all of it under `/api/v1/admin/`.\n\n"
        "To try an administrator's endpoint, log in with `POST /api/v1/auth/login/` and "
        "put the `access` token into **Authorize**. It works for 15 minutes.\n\n"
        "Every error is a JSON object. An address that does not exist, a draft and a "
        "deleted record all give the same 404."
    ),
    "VERSION": "1.0.0",
    "OAS_VERSION": "3.1.0",
    "SCHEMA_PATH_PREFIX": r"/api/(v1/)?",
    # Their order on the page: first what visitors use, then the administrator's part.
    "TAGS": [
        {"name": name}
        for name in (
            "profile",
            "education",
            "skills",
            "projects",
            "contact",
            "auth",
            "admin: profile",
            "admin: education",
            "admin: skill-categories",
            "admin: skills",
            "admin: projects",
            "admin: messages",
            "health",
        )
    ],
    "ENUM_NAME_OVERRIDES": {
        "ProjectStatus": "apps.projects.models.ProjectStatus",
        "MessageStatus": "apps.contact.models.MessageStatus",
    },
    "POSTPROCESSING_HOOKS": [
        "drf_spectacular.hooks.postprocess_schema_enums",
        "common.schema.add_errors",
        "common.schema.add_server",
    ],
    # Anyone may read the documentation, also with an expired token.
    "SERVE_AUTHENTICATION": [],
    "SERVE_INCLUDE_SCHEMA": False,
    # What a request takes and what an answer shows differ, for example for images.
    "COMPONENT_SPLIT_REQUEST": True,
    # The scripts of the two pages come from this server and not from a CDN. The
    # pages share their address with Django admin, and a foreign script there could
    # act in the administrator's name.
    "SWAGGER_UI_DIST": "SIDECAR",
    "SWAGGER_UI_FAVICON_HREF": "SIDECAR",
    "REDOC_DIST": "SIDECAR",
}


# API tokens (SimpleJWT)

# apps/accounts/tokens.py adds the rules that it does not have itself.
SIMPLE_JWT = {
    # Separate from SECRET_KEY. Whoever finds one of the two still cannot make a token.
    "SIGNING_KEY": env_key("JWT_SIGNING_KEY"),
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=15),
    # Counted from the login. After that only the password opens a new session.
    "REFRESH_TOKEN_LIFETIME": timedelta(hours=24),
    # Every refresh returns a new refresh token and blacklists the one it used.
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "USER_AUTHENTICATION_RULE": "apps.accounts.authentication.is_active_administrator",
}

# With this key the server of the dashboard proves itself at the login, see
# common/throttles.py. Empty while the dashboard runs on your own computer.
DASHBOARD_KEY = env_key("DASHBOARD_KEY") if os.environ.get("DASHBOARD_KEY") else ""


# Internationalization

LANGUAGE_CODE = "en-us"

TIME_ZONE = "UTC"

# English only. With True the documentation loads every language that somebody writes
# behind ?lang=, and keeps it in memory.
USE_I18N = False

USE_TZ = True


# Static files (Django admin assets, collected here for production)

# With the prefix written out. Django would only add it to later requests, because a
# WSGI server starts without it.
STATIC_URL = f"{URL_PREFIX}/static/"

STATIC_ROOT = BASE_DIR / "staticfiles"

STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    # collectstatic also writes each file compressed.
    "staticfiles": {"BACKEND": "whitenoise.storage.CompressedStaticFilesStorage"},
}


# Uploaded images

# This folder has no public URL. The views hand out the files, because the
# screenshots of a draft must stay hidden. On the host it belongs outside the code,
# where a deployment does not touch it.
MEDIA_ROOT = os.environ.get("MEDIA_ROOT") or BASE_DIR / "media"

IMAGE_MAX_BYTES = 2 * 1024 * 1024

# Decoding takes about four bytes per pixel, however small the file is. This lets
# through a 4K screenshot and a photo from a 12 megapixel phone. The host has much
# less memory and sets a lower number.
IMAGE_MAX_PIXELS = env_count("IMAGE_MAX_PIXELS", 12_500_000)


# Rate limits

# The counters behind the limits per address live in PostgreSQL. The free host
# stops an idle process after 30 minutes, and counters kept in its memory would
# start again at zero, and every process would count on its own.
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.db.DatabaseCache",
        "LOCATION": "django_cache",
        # With the usual 300, somebody with many addresses could push the counters out.
        "OPTIONS": {"MAX_ENTRIES": 10_000},
    }
}

# The inbox takes this many messages in 24 hours, whoever sends them.
CONTACT_MAX_PER_DAY = 100


# Email

# A copy of every new message goes to this address. While it is empty nothing is
# sent, and the messages wait in the dashboard.
CONTACT_NOTIFY_EMAIL = env_email("CONTACT_NOTIFY_EMAIL")

if CONTACT_NOTIFY_EMAIL:
    EMAIL_HOST = env_required("EMAIL_HOST")
    # Port 465 is encrypted from the start. Any other one starts in plain text and has
    # to switch to encryption, or Django sends neither the password nor the email.
    EMAIL_PORT = env_count("EMAIL_PORT", 587)
    EMAIL_USE_SSL = EMAIL_PORT == 465
    EMAIL_USE_TLS = not EMAIL_USE_SSL
    # Without a user Django does not log in. A host's own mail server may allow that.
    # Without a password it would skip the login as well, and never say so.
    EMAIL_HOST_USER = os.environ.get("EMAIL_HOST_USER", "").strip()
    EMAIL_HOST_PASSWORD = env_required("EMAIL_HOST_PASSWORD") if EMAIL_HOST_USER else ""
    # The user of a mailbox is its address. Anywhere else EMAIL_FROM has to say it.
    DEFAULT_FROM_EMAIL = (
        env_email("EMAIL_FROM") or env_email("EMAIL_HOST_USER") or env_required("EMAIL_FROM")
    )
    # Seconds for each step with the mail server. The visitor waits for all of them, and
    # the form gives up after 40.
    EMAIL_TIMEOUT = 8


# Other sites (CORS)

# The sites whose pages may call this API from a browser, for example
# https://example.vercel.app. This is no access control: curl and servers ignore
# it, and the permissions of the views decide who gets what.
CORS_ALLOWED_ORIGINS = env_origins("CORS_ALLOWED_ORIGINS")

CORS_URLS_REGEX = r"^/api/"

# A page on another site may read only a few headers by default. This one tells
# the contact form how long to wait after a 429.
CORS_EXPOSE_HEADERS = ["Retry-After"]


# Request size

# The largest JSON body that is read, in bytes. A longer one gets a 413 before it
# is parsed. The files of an image upload do not count; IMAGE_MAX_BYTES is for them.
DATA_UPLOAD_MAX_MEMORY_SIZE = 256 * 1024


# HTTPS

# One switch for a host that is reached over HTTPS only. It stays off on your own
# computer, where the development server speaks plain HTTP.
if env_bool("DJANGO_HTTPS"):
    # With 0 everybody behind the host's proxy would share one login limit, and a stranger
    # could lock the owner out.
    if not REST_FRAMEWORK["NUM_PROXIES"]:
        raise ImproperlyConfigured("NUM_PROXIES has to be 1 or more behind the host's proxy.")
    # The host's proxy ends the encrypted connection and passes plain HTTP on.
    # This header tells Django what the visitor used. Without it the redirect
    # below would never end. It is safe only behind a proxy that sets the header
    # itself, because otherwise a client could send it and pass for HTTPS.
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SECURE_SSL_REDIRECT = True
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True

# HSTS: a browser that has seen this header refuses plain HTTP for the whole
# hostname for this many seconds, the other sites on it included. So it has a
# variable of its own, is off until that is set, and starts small on the host.
SECURE_HSTS_SECONDS = env_count("DJANGO_HSTS_SECONDS", 0)

# The deployment check also asks for includeSubDomains and preload. Both are left
# out on purpose: there are no names below this hostname, and the browsers' preload
# list is for whole domains and takes months to get off again.
SILENCED_SYSTEM_CHECKS = ["security.W005", "security.W021"]


# Cookies of Django admin (the API sets none)

# A browser keeps cookies per hostname, and a host can serve several sites under
# one. With Django's own names, opening the admin of one site would end the login
# of another.
SESSION_COOKIE_NAME = "portfolio_sessionid"
CSRF_COOKIE_NAME = "portfolio_csrftoken"
# A browser sends them to this site only: "/portfolio/" on the host, "/" at home.
SESSION_COOKIE_PATH = CSRF_COOKIE_PATH = f"{URL_PREFIX}/"
# Django keeps a login for two weeks. For a browser all sites of a hostname are one, so
# a hole in another one could use a login that is still open here.
SESSION_COOKIE_AGE = 8 * 60 * 60


# Logging

# With DEBUG off, Django writes the traceback of a crash nowhere: its console
# handler works in debug mode only, and nobody is set up to get its emails. Here
# everything from WARNING up goes to stderr, which the host keeps in its log.
# In debug mode nothing changes.
if not DEBUG:
    LOGGING = {
        "version": 1,
        "disable_existing_loggers": False,
        "formatters": {
            "line": {
                "class": "common.logs.FirstLineFormatter",
                "format": "{asctime} {levelname} {name}: {message}",
                "style": "{",
            },
        },
        "handlers": {
            "stderr": {"class": "logging.StreamHandler", "formatter": "line"},
        },
        "root": {"handlers": ["stderr"], "level": "WARNING"},
        "loggers": {
            # A line for every 404 or 401 would bury the real errors.
            "django.request": {"level": "ERROR"},
            # Requests that Django refuses by itself, such as one with a thousand
            # parameters. Anyone can send them, and each would write a traceback.
            "django.security": {"level": "CRITICAL"},
            # These two are worth knowing: a refused CSRF check, and a wrong Host
            # header. The host only passes on requests for this site, so the second
            # means that DJANGO_ALLOWED_HOSTS is wrong.
            "django.security.csrf": {"level": "WARNING"},
            "django.security.DisallowedHost": {"level": "ERROR"},
            # Every login and every wrong password, with the address of the visitor. The
            # host's own log has only the address of the dashboard's server.
            "apps.accounts.signals": {"level": "INFO"},
        },
    }
