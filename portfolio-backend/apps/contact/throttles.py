from datetime import timedelta

from django.conf import settings
from django.utils import timezone
from rest_framework.throttling import BaseThrottle

from .models import ContactMessage

WINDOW = timedelta(days=1)


class InboxLimitThrottle(BaseThrottle):
    """
    Closes the contact form once the inbox has taken CONTACT_MAX_PER_DAY messages
    in 24 hours, whoever sent them.

    The limit per address stops one sender. This one stops many senders together,
    so that the inbox cannot fill the disk of the host. It counts the stored
    messages in PostgreSQL and keeps no counter of its own.
    """

    def allow_request(self, request, view):
        limit = settings.CONTACT_MAX_PER_DAY
        recent = ContactMessage.objects.filter(created_at__gt=timezone.now() - WINDOW)
        # Newest first, the message at position `limit` exists only when the window
        # is full. There is room again once that message is a day old.
        newest = recent.order_by("-created_at").values_list("created_at", flat=True)
        full = list(newest[limit - 1 : limit])
        if not full:
            return True
        self.room_at = full[0] + WINDOW
        return False

    def wait(self):
        return (self.room_at - timezone.now()).total_seconds()
