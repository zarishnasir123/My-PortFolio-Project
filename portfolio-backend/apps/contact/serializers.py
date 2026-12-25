from rest_framework import serializers

from .models import ContactMessage


class ContactFormSerializer(serializers.ModelSerializer):
    """What a visitor sends. The server sets everything else."""

    # A trap for bots. The form hides this field, so a person leaves it empty.
    website = serializers.CharField(
        required=False,
        allow_blank=True,
        allow_null=True,
        write_only=True,
        help_text="Leave it empty. It is hidden in the form, and only bots fill it in.",
    )

    class Meta:
        model = ContactMessage
        fields = ["name", "email", "subject", "message", "website"]


class ContactMessageSummarySerializer(serializers.ModelSerializer):
    """One row of the inbox."""

    class Meta:
        model = ContactMessage
        fields = ["id", "name", "email", "subject", "status", "created_at"]


class ContactMessageSerializer(serializers.ModelSerializer):
    """The whole message, the way the administrator reads it."""

    class Meta:
        model = ContactMessage
        fields = [
            "id",
            "name",
            "email",
            "subject",
            "message",
            "status",
            "created_at",
            "read_at",
            "archived_at",
        ]
