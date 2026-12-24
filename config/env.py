"""Small helpers that read settings from the environment (filled from .env locally)."""
import os

from django.core.exceptions import ImproperlyConfigured


def env_required(name):
    """Return the variable, or stop startup with a clear message when it is missing."""
    value = os.environ.get(name, "")
    if not value.strip():
        raise ImproperlyConfigured(
            f"Set the {name} environment variable (see .env.example)."
        )
    return value


def env_bool(name):
    """True only when the variable is exactly "True". Anything else, or nothing, is False."""
    return os.environ.get(name) == "True"


def env_list(name):
    """A comma-separated variable as a list: "a.com, b.com" gives ["a.com", "b.com"]."""
    items = os.environ.get(name, "").split(",")
    return [item.strip() for item in items if item.strip()]
