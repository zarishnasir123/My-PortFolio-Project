"""How the log of the host shows a crash."""
import logging
from traceback import format_exception_only, format_tb


class FirstLineFormatter(logging.Formatter):
    """
    Writes a traceback with only the first line of each error.

    When PostgreSQL refuses a row, it quotes the whole row on the lines below the
    first. That row can be a visitor's message, which has no place in a log.
    """

    def formatMessage(self, record):
        # Some of Django's messages quote what the client sent, however long it is.
        return super().formatMessage(record)[:500]

    def formatException(self, exc_info):
        parts = []
        error = exc_info[1]
        # A chain of errors is rarely longer than three. It must not be endless.
        while error is not None and len(parts) < 10:
            # The last 30 calls. An endless recursion has a thousand.
            frames = "".join(format_tb(error.__traceback__, -30))
            first_line = format_exception_only(error)[0].partition("\n")[0]
            parts.insert(0, f"Traceback (most recent call last):\n{frames}{first_line}")
            # The error that led to this one, picked as Python's own traceback does.
            earlier = None if error.__suppress_context__ else error.__context__
            error = error.__cause__ or earlier
        return "\n\n".join(parts)
