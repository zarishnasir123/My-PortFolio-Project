"""WSGI entry point: the hosting server imports `application` from this module."""
import os

from django.conf import settings
from django.core.wsgi import get_wsgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

django_application = get_wsgi_application()


def application(environ, start_response):
    """Django wants the URL prefix of the host apart from the path. Not every host cuts it off."""
    prefix, path = settings.URL_PREFIX, environ.get("PATH_INFO", "")
    if prefix and (path == prefix or path.startswith(f"{prefix}/")):
        environ["PATH_INFO"] = path.removeprefix(prefix) or "/"
    return django_application(environ, start_response)
