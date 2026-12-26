from django.db import models
from django.db.models import Q
from django.utils import timezone


class MessageStatus(models.TextChoices):
    NEW = "NEW", "New"
    READ = "READ", "Read"
    ARCHIVED = "ARCHIVED", "Archived"


class ContactMessage(models.Model):
    """A message from a visitor. Only the administrator may read it."""

    name = models.CharField(max_length=100)
    email = models.EmailField()
    subject = models.CharField(max_length=150)
    message = models.TextField(max_length=3000)
    status = models.CharField(
        max_length=8, choices=MessageStatus.choices, default=MessageStatus.NEW
    )
    created_at = models.DateTimeField(auto_now_add=True)
    read_at = models.DateTimeField(null=True, blank=True)
    archived_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            # The three shapes a row may have. PostgreSQL checks neither choices
            # nor the methods below, so this keeps a status and its dates together.
            models.CheckConstraint(
                condition=(
                    Q(
                        status=MessageStatus.NEW,
                        read_at__isnull=True,
                        archived_at__isnull=True,
                    )
                    | Q(
                        status=MessageStatus.READ,
                        read_at__isnull=False,
                        archived_at__isnull=True,
                    )
                    # read_at stays empty when a message was archived unread.
                    | Q(status=MessageStatus.ARCHIVED, archived_at__isnull=False)
                ),
                name="contact_message_dates_match_status",
            ),
        ]

    def __str__(self):
        return self.subject

    def mark_read(self):
        """A new message becomes read. A read or archived one stays as it is."""
        if self.status != MessageStatus.NEW:
            return
        self.status = MessageStatus.READ
        self.read_at = timezone.now()
        self.save(update_fields=["status", "read_at"])

    def archive(self):
        """Put the message away. It is kept, and archiving it again changes nothing."""
        if self.status == MessageStatus.ARCHIVED:
            return
        self.status = MessageStatus.ARCHIVED
        self.archived_at = timezone.now()
        self.save(update_fields=["status", "archived_at"])

    def unarchive(self):
        """Take the message out of the archive. One that is not in it stays as it is."""
        # The date of reading was kept, so it still says what the message was before.
        self.status = MessageStatus.READ if self.read_at else MessageStatus.NEW
        self.archived_at = None
        self.save(update_fields=["status", "archived_at"])
