"""Helpers for the tests of several apps."""
from concurrent.futures import ThreadPoolExecutor, wait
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


def stored_names(folder):
    """The names of the stored files in a folder, written as in the database."""
    if not default_storage.exists(folder):
        return set()
    return {f"{folder}/{name}" for name in default_storage.listdir(folder)[1]}


def run_during_edit(serializer_class, edit, other):
    """
    Run other() at the worst moment of an edit, and return the responses of both.

    When the serializer validates, the edit has read its row and has not saved it yet.
    other() starts right there, in a thread with its own database connection. It is
    done at once, or it waits for the edit when the row is locked. Needs a test case
    with real transactions.
    """
    started = []
    original_validate = serializer_class.validate

    def run_other():
        try:
            return other()
        finally:
            connections.close_all()

    def validate_slowly(serializer, attrs):
        started.append(pool.submit(run_other))
        wait(started, timeout=0.5)
        return original_validate(serializer, attrs)

    with ThreadPoolExecutor(max_workers=1) as pool:
        with patch.object(serializer_class, "validate", validate_slowly):
            response = edit()
        return response, started[0].result(timeout=10)
