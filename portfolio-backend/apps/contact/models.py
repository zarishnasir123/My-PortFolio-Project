from django.db import models
from django.db.models import Q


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
            models.CheckConstraint(
                condition=Q(status__in=MessageStatus.values),
                name="contact_message_status_valid",
            ),
        ]

    def __str__(self):
        return self.subject
