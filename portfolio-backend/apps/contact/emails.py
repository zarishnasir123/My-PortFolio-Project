"""The email that brings a new message to the owner's mailbox."""
import logging
import re

from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.template.loader import render_to_string

logger = logging.getLogger(__name__)

# The addresses that people have. The form takes stranger ones too, and some of them
# would break the headers of an email.
PLAIN_ADDRESS = re.compile(r"[A-Za-z0-9._%+'-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+")


def notify_owner(message):
    """
    Send the owner a copy of a message that was just stored.

    The dashboard has the message in any case. So a mail server that is down is a line
    in the log, and the visitor never hears about it.
    """
    if not settings.CONTACT_NOTIFY_EMAIL:
        return
    try:
        build_email(message).send()
    # The connection, the login and the content fail with errors that have nothing else
    # in common.
    except Exception as error:
        # Only the kind of error and the code of the server. The text of the error can
        # quote the message or an address.
        logger.error(
            "Contact form: a message was stored, but its email was not sent. %s %s",
            type(error).__name__,
            getattr(error, "smtp_code", ""),
        )


def build_email(message):
    name = one_line(message.name) or "A visitor"
    subject = one_line(message.subject)
    # Python knows more kinds of line breaks than the templates.
    lines = message.message.splitlines()
    # The first site that may call the API is the portfolio, and its dashboard is there too.
    site = next(iter(settings.CORS_ALLOWED_ORIGINS), "")
    values = {
        "name": name,
        "email": one_line(message.email),
        "subject": subject,
        "text": "\n".join(lines),
        # Marked line by line. Otherwise a visitor could write a second end of the email
        # into the message, with a false link to the dashboard.
        "quoted": "\n".join(f"> {line}" for line in lines),
        "dashboard_url": f"{site}/admin/messages/{message.pk}" if site else "",
    }
    email = EmailMultiAlternatives(
        # A mail program decodes what stands between "=?" and "?=" in a header, and line
        # breaks and invisible characters could come out of it.
        subject=f"New message from {name}: {subject}".replace("=?", "= ?"),
        body=render_to_string("contact/new_message.txt", values),
        # Never the visitor as the sender: that would be a forged email.
        from_email=f"Portfolio contact form <{settings.DEFAULT_FROM_EMAIL}>",
        to=[settings.CONTACT_NOTIFY_EMAIL],
        # Where "Reply" goes to. Gmail ignores this when the email comes from the owner's
        # own address, so there is a button for the answer as well.
        reply_to=[message.email] if PLAIN_ADDRESS.fullmatch(message.email) else [],
        # Asks an out-of-office note not to answer this one.
        headers={"Auto-Submitted": "auto-generated"},
    )
    email.attach_alternative(render_to_string("contact/new_message.html", values), "text/html")
    return email


def one_line(text):
    """For a header: without line breaks and other characters that nobody sees."""
    return " ".join("".join(c if c.isprintable() else " " for c in text).split())
