"""
Django settings for the portfolio backend.

Every value that differs between development and production comes from the
environment. Locally those variables are loaded from the .env file.
"""
import os
from datetime import timedelta
from pathlib import Path

from dotenv import load_dotenv

from .env import env_bool, env_count, env_list, env_required

BASE_DIR = Path(__file__).resolve().parent.parent

# Variables that are already set win over .env, so a host can set its own.
load_dotenv(BASE_DIR / ".env")


# Core

SECRET_KEY = env_required("DJANGO_SECRET_KEY")

DEBUG = env_bool("DJANGO_DEBUG")

ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS")

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    # Third-party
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
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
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
        # Give up after 5 seconds instead of hanging when PostgreSQL is unreachable.
        "OPTIONS": {"connect_timeout": 5},
    }
}

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"


# Authentication

# Must stay fixed: changing it after the first migration means repairing the schema by hand.
AUTH_USER_MODEL = "accounts.User"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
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
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework_simplejwt.authentication.JWTAuthentication"
    ],
    # JSON in, JSON out. Upload views opt in to multipart themselves.
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_PARSER_CLASSES": ["rest_framework.parsers.JSONParser"],
    "TEST_REQUEST_DEFAULT_FORMAT": "json",
    # Requests per address. Only a view that names one of these scopes is limited.
    "DEFAULT_THROTTLE_RATES": {"contact": "10/day", "login": "20/hour"},
    # How many proxies stand between a visitor and Django. With 0 the address of
    # the connection counts and X-Forwarded-For is ignored. Left unset, DRF would
    # trust that header, and a client could invent a new address for every request.
    "NUM_PROXIES": env_count("NUM_PROXIES", 0),
}


# API tokens (SimpleJWT)

SIMPLE_JWT = {
    # Separate from SECRET_KEY, so one can be replaced without touching the other.
    "SIGNING_KEY": env_required("JWT_SIGNING_KEY"),
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=15),
    "REFRESH_TOKEN_LIFETIME": timedelta(hours=24),
    # Every refresh returns a new refresh token and blacklists the one it used.
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "USER_AUTHENTICATION_RULE": "apps.accounts.authentication.is_active_administrator",
    # Changing the password makes every older token useless.
    "CHECK_REVOKE_TOKEN": True,
}


# Internationalization

LANGUAGE_CODE = "en-us"

TIME_ZONE = "UTC"

USE_I18N = True

USE_TZ = True


# Static files (Django admin assets, collected here for production)

STATIC_URL = "static/"

STATIC_ROOT = BASE_DIR / "staticfiles"


# Uploaded images

# This folder has no public URL. The views hand out the files, because the
# screenshots of a draft must stay hidden. On the host it belongs outside the code,
# where a deployment does not touch it.
MEDIA_ROOT = os.environ.get("MEDIA_ROOT") or BASE_DIR / "media"

IMAGE_MAX_BYTES = 2 * 1024 * 1024

# Decoding takes about four bytes per pixel, however small the file is. This lets
# through a 4K screenshot and a photo from a 12 megapixel phone.
IMAGE_MAX_PIXELS = 12_500_000


# Rate limits

# The counters behind the limits per address live in PostgreSQL. The free host
# stops an idle process after 30 minutes, and counters kept in its memory would
# start again at zero, and every process would count on its own.
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.db.DatabaseCache",
        "LOCATION": "django_cache",
    }
}

# The inbox takes this many messages in 24 hours, whoever sends them.
CONTACT_MAX_PER_DAY = 100
