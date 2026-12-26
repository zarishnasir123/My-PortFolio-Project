"""Small helpers that read settings from the environment (filled from .env locally)."""
import os
import re

from django.core.exceptions import ImproperlyConfigured, ValidationError
from django.core.validators import validate_email

# Scheme, host and port, the way a browser writes them.
ORIGIN = re.compile(r"https?://[a-z0-9-]+(\.[a-z0-9-]+)*(:[0-9]+)?")


def env_required(name):
    """Return the variable, or stop startup with a clear message when it is missing."""
    value = os.environ.get(name, "")
    if not value.strip():
        raise ImproperlyConfigured(
            f"Set the {name} environment variable (see .env.example)."
        )
    return value


def env_key(name):
    """A secret key. A short one could be guessed, so it stops startup."""
    value = env_required(name)
    if len(value) < 50:
        raise ImproperlyConfigured(f"{name} is too short. .env.example shows how to make a key.")
    return value


def env_bool(name):
    """True or False, written exactly like that. A missing or empty variable is False."""
    value = os.environ.get(name, "")
    if value not in {"True", "False", ""}:
        # "true" as a silent False would leave HTTPS off without anybody noticing.
        raise ImproperlyConfigured(f"{name} must be True or False.")
    return value == "True"


def env_list(name):
    """A comma-separated variable as a list: "a.com, b.com" gives ["a.com", "b.com"]."""
    items = os.environ.get(name, "").split(",")
    return [item.strip() for item in items if item.strip()]


def env_origins(name):
    """
    A list of origins, each written the way a browser sends it: "https://example.com".

    An entry in any other form stops startup. In capitals, with a wildcard or with
    the usual port it would match no browser, and without its scheme it would let
    in pages that have no origin at all.
    """
    origins = env_list(name)
    for origin in origins:
        usual_port = origin.endswith((":80", ":443"))
        if usual_port or not ORIGIN.fullmatch(origin):
            raise ImproperlyConfigured(
                f"{name}: write {origin!r} like https://example.com, in lower case, "
                "without a slash at the end and with a port only if it is not the usual one."
            )
    return origins


def env_email(name):
    """
    One email address, or empty.

    Two addresses, or one with a name around it, would only fail when an email is sent.
    """
    value = os.environ.get(name, "").strip()
    if value:
        try:
            validate_email(value)
        except ValidationError:
            raise ImproperlyConfigured(
                f"{name} must be one email address, like me@example.com."
            ) from None
    return value


def env_url_prefix(name):
    """The part of the address that the host puts before this site: "/portfolio", or empty."""
    prefix = os.environ.get(name, "")
    if prefix and not re.fullmatch(r"(/[a-z0-9-]+)+", prefix):
        raise ImproperlyConfigured(f"{name}: write it like /portfolio, or leave it empty.")
    return prefix


def env_count(name, default):
    """A whole number, 0 or more. The default applies when the variable is missing or empty."""
    value = os.environ.get(name, "").strip()
    if not value:
        return default
    if not value.isascii() or not value.isdigit():
        raise ImproperlyConfigured(f"{name} must be a whole number, 0 or more.")
    return int(value)
