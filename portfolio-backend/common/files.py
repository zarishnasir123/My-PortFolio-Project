"""Keeps uploaded files in step with the database rows that name them."""
from contextlib import contextmanager

from django.db import transaction


@contextmanager
def stored_file(field, upload):
    """
    Store an upload, then run the block in a transaction. The block gets the file's name.

    A rollback undoes nothing on the disk. So when the block or its commit fails,
    the new file is deleted here, and the row still names the old one.
    """
    storage = field.storage
    name = storage.save(field.generate_filename(None, upload.name), upload)
    try:
        with transaction.atomic():
            yield name
    except BaseException:
        storage.delete(name)
        raise


def delete_after_commit(file):
    """
    Delete a stored file, but only once the change that drops it is final.

    Until the commit the row can still come back, and it would then name a file
    that is gone.
    """
    if file:
        storage, name = file.storage, file.name
        # robust: the change is saved by then, so a file that cannot be deleted goes
        # to the log and does not turn the answer into a 500. It needs a real function:
        # with functools.partial, Django 5.2 fails while it writes that log entry.
        transaction.on_commit(lambda: storage.delete(name), robust=True)
