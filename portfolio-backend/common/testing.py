"""Helpers for the tests of several apps."""
from concurrent.futures import ThreadPoolExecutor, wait
from contextlib import contextmanager
from io import BytesIO
from unittest.mock import patch

from django.conf import settings
from django.core.files.storage import default_storage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import connections
from django.test import override_settings
from PIL import Image

# A class decorator. Uploads stay in memory, so no test touches the real media folder.
use_memory_storage = override_settings(
    STORAGES={
        **settings.STORAGES,
        "default": {"BACKEND": "django.core.files.storage.InMemoryStorage"},
    }
)


def make_upload(color="red", size=(40, 30), mode="RGB", image_format="PNG", **options):
    """An image the way a client sends it. Its name and content type are both wrong."""
    content = BytesIO()
    Image.new(mode, size, color).save(content, image_format, **options)
    return SimpleUploadedFile("../../evil.php", content.getvalue(), "text/html")


@contextmanager
def expect_crash(test, error):
    """The request inside fails with this error, and Django writes the crash to its log."""
    # In this order. assertLogs checks nothing when an exception passes through it.
    with test.assertLogs("django.request", level="ERROR"), test.assertRaises(error):
        yield


def stored_names(folder):
    """The names of the stored files in a folder, written as in the database."""
    if not default_storage.exists(folder):
        return set()
    return {f"{folder}/{name}" for name in default_storage.listdir(folder)[1]}


def run_during(owner, method, first, other):
    """
    Run other() while first() is inside owner.method, and return the results of both.

    other() starts right before that method runs, in a thread with its own database
    connection. It is done at once, or it waits for first() when the row is locked.
    Needs a test case with real transactions.
    """
    started = []
    original = getattr(owner, method)

    def run_other():
        try:
            return other()
        finally:
            connections.close_all()

    def slowly(*args, **kwargs):
        started.append(pool.submit(run_other))
        wait(started, timeout=0.5)
        return original(*args, **kwargs)

    with ThreadPoolExecutor(max_workers=1) as pool:
        with patch.object(owner, method, slowly):
            result = first()
        return result, started[0].result(timeout=10)


def run_during_edit(serializer_class, edit, other):
    """
    Run other() at the worst moment of an edit, and return the responses of both.

    When the serializer validates, the edit has read its row and has not saved it yet.
    """
    return run_during(serializer_class, "validate", edit, other)
