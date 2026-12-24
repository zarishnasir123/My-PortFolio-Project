from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.test import TestCase
from django.urls import reverse

from .models import ContactMessage, MessageStatus


class ContactMessageTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.message = ContactMessage.objects.create(
            name="Recruiter",
            email="recruiter@example.com",
            subject="Backend role",
            message="Are you available for an interview?",
        )

    def test_a_message_starts_as_new(self):
        message = ContactMessage.objects.get()

        self.assertEqual(message.status, MessageStatus.NEW)
        self.assertIsNone(message.read_at)
        self.assertIsNone(message.archived_at)

    def test_the_database_rejects_an_unknown_status(self):
        with self.assertRaisesMessage(IntegrityError, "contact_message_status_valid"):
            with transaction.atomic():
                ContactMessage.objects.update(status="SPAM")

    def test_the_admin_can_read_a_message_but_not_edit_it(self):
        self.client.force_login(
            get_user_model().objects.create_superuser(username="owner")
        )
        page = reverse("admin:contact_contactmessage_change", args=[self.message.pk])

        self.assertContains(self.client.get(page), self.message.message)
        self.assertEqual(self.client.post(page, {"subject": "Edited"}).status_code, 403)
