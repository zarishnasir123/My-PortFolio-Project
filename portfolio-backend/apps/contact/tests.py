import time
from datetime import timedelta
from unittest.mock import patch

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase, APITransactionTestCase
from rest_framework.throttling import SimpleRateThrottle

from common.testing import run_during

from .models import ContactMessage, MessageStatus

FORM = {
    "name": "Recruiter",
    "email": "recruiter@example.com",
    "subject": "Backend role",
    "message": "Are you available for an interview?",
}
SENT = {"detail": "Thank you. Your message has been sent."}


def create_message(**fields):
    return ContactMessage.objects.create(**{**FORM, **fields})


class ContactMessageTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.message = create_message()

    def test_a_message_starts_as_new(self):
        message = ContactMessage.objects.get()

        self.assertEqual(message.status, MessageStatus.NEW)
        self.assertIsNone(message.read_at)
        self.assertIsNone(message.archived_at)

    def test_the_database_rejects_a_status_that_its_dates_do_not_match(self):
        now = timezone.now()
        for label, fields in (
            ("unknown status", {"status": "SPAM"}),
            ("new with a read date", {"read_at": now}),
            ("new with an archive date", {"archived_at": now}),
            ("read without a date", {"status": MessageStatus.READ}),
            (
                "read with an archive date",
                {"status": MessageStatus.READ, "read_at": now, "archived_at": now},
            ),
            ("archived without a date", {"status": MessageStatus.ARCHIVED, "read_at": now}),
        ):
            with self.subTest(label):
                with self.assertRaisesMessage(
                    IntegrityError, "contact_message_dates_match_status"
                ):
                    with transaction.atomic():
                        ContactMessage.objects.update(**fields)

    def test_the_admin_can_read_a_message_but_not_edit_it(self):
        self.client.force_login(
            get_user_model().objects.create_superuser(username="owner")
        )
        page = reverse("admin:contact_contactmessage_change", args=[self.message.pk])

        self.assertContains(self.client.get(page), self.message.message)
        self.assertEqual(self.client.post(page, {"subject": "Edited"}).status_code, 403)


class ContactFormTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.url = reverse("contact")

    def send(self, changes=None, **extra):
        return self.client.post(self.url, {**FORM, **(changes or {})}, **extra)

    def test_a_visitor_sends_a_message(self):
        # An old token in the browser must not get in the way.
        response = self.send({"name": "  Recruiter "}, HTTP_AUTHORIZATION="Bearer expired")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        # Nothing about the stored message comes back, not even its id.
        self.assertEqual(response.json(), SENT)
        message = ContactMessage.objects.get()
        self.assertEqual({name: getattr(message, name) for name in FORM}, FORM)
        self.assertEqual(message.status, MessageStatus.NEW)

    def test_the_server_decides_everything_but_the_four_texts(self):
        response = self.send(
            {
                "id": 999,
                "status": "ARCHIVED",
                "created_at": "2020-01-01T00:00:00Z",
                "read_at": "2020-01-01T00:00:00Z",
                "archived_at": "2020-01-01T00:00:00Z",
            }
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        message = ContactMessage.objects.get()
        self.assertNotEqual(message.pk, 999)
        self.assertEqual(message.status, MessageStatus.NEW)
        self.assertEqual(message.created_at.date(), timezone.now().date())
        self.assertIsNone(message.read_at)
        self.assertIsNone(message.archived_at)

    def test_the_longest_texts_are_accepted(self):
        longest = {"name": "n" * 100, "subject": "s" * 150, "message": "m" * 3000}

        response = self.send(longest)

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(len(ContactMessage.objects.get().message), 3000)

    def test_invalid_input_names_the_field_and_stores_nothing(self):
        cases = (
            ("no at sign", {"email": "recruiter.example.com"}, "email"),
            ("only spaces", {"name": "   "}, "name"),
            ("name too long", {"name": "n" * 101}, "name"),
            ("subject too long", {"subject": "s" * 151}, "subject"),
            ("message too long", {"message": "m" * 3001}, "message"),
            ("empty message", {"message": ""}, "message"),
            ("a list instead of a text", {"subject": ["a", "b"]}, "subject"),
            ("a NUL character", {"message": "a\x00b"}, "message"),
        )
        for number, (label, changes, field) in enumerate(cases):
            with self.subTest(label):
                # A new address each time, so that the daily limit stays out of this.
                response = self.send(changes, REMOTE_ADDR=f"192.0.2.{number}")

                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertEqual(list(response.json()), [field])

        empty = self.client.post(self.url, {}, REMOTE_ADDR="192.0.2.200")

        self.assertEqual(empty.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(set(empty.json()), set(FORM))
        self.assertFalse(ContactMessage.objects.exists())

    def test_a_filled_hidden_field_gets_the_same_answer_and_stores_nothing(self):
        with self.assertLogs("apps.contact.views", level="WARNING") as logs:
            trapped = self.send({"website": "https://spam.example"})
        # A real form sends the hidden field empty, as null or not at all.
        real = [self.send({"website": empty}) for empty in ("", None)]

        self.assertEqual(trapped.status_code, status.HTTP_201_CREATED)
        self.assertEqual(trapped.json(), SENT)
        self.assertEqual([response.json() for response in real], [SENT, SENT])
        self.assertEqual(ContactMessage.objects.count(), 2)
        # The log says that it happened, and nothing of what was sent.
        self.assertEqual(len(logs.output), 1)
        for text in ("spam.example", *FORM.values()):
            self.assertNotIn(text, logs.output[0])

    def test_visitors_send_messages_and_never_read_them(self):
        create_message()

        for method in ("get", "put", "patch", "delete"):
            with self.subTest(method):
                response = getattr(self.client, method)(self.url)

                self.assertEqual(
                    response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED
                )
                self.assertNotIn(FORM["subject"], response.content.decode())


class ContactLimitTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.url = reverse("contact")

    def send(self, **extra):
        return self.client.post(self.url, FORM, **extra)

    def test_one_address_sends_ten_messages_a_day(self):
        answers = [self.send().status_code for _ in range(11)]
        refused = self.send()
        other_address = self.send(REMOTE_ADDR="198.51.100.7")
        tomorrow = time.time() + 24 * 60 * 60
        with patch.object(SimpleRateThrottle, "timer", lambda throttle: tomorrow):
            a_day_later = self.send()

        self.assertEqual(answers, [status.HTTP_201_CREATED] * 10 + [429])
        self.assertEqual(refused.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        # The answer says how long to wait: until the first of the ten is a day old.
        self.assertGreater(int(refused["Retry-After"]), 23 * 60 * 60)
        self.assertEqual(other_address.status_code, status.HTTP_201_CREATED)
        self.assertEqual(a_day_later.status_code, status.HTTP_201_CREATED)
        self.assertEqual(ContactMessage.objects.count(), 12)

    def test_a_forwarded_address_does_not_give_a_new_allowance(self):
        # NUM_PROXIES is 0 here, so only the address of the connection counts.
        answers = [
            self.send(HTTP_X_FORWARDED_FOR=f"203.0.113.{number}").status_code
            for number in range(11)
        ]

        self.assertEqual(answers[-1], status.HTTP_429_TOO_MANY_REQUESTS)

    def test_behind_one_proxy_the_address_that_the_proxy_adds_counts(self):
        behind_a_proxy = {**settings.REST_FRAMEWORK, "NUM_PROXIES": 1}
        with override_settings(REST_FRAMEWORK=behind_a_proxy):
            # The client writes the first address itself, the proxy adds the last one.
            for number in range(10):
                self.send(HTTP_X_FORWARDED_FOR=f"10.0.0.{number}, 203.0.113.5")
            same_visitor = self.send(HTTP_X_FORWARDED_FOR="10.9.9.9, 203.0.113.5")
            other_visitor = self.send(HTTP_X_FORWARDED_FOR="10.9.9.9, 203.0.113.6")

        self.assertEqual(same_visitor.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertEqual(other_visitor.status_code, status.HTTP_201_CREATED)

    def test_a_forwarded_text_that_is_no_address_is_not_used(self):
        behind_a_proxy = {**settings.REST_FRAMEWORK, "NUM_PROXIES": 1}
        with override_settings(REST_FRAMEWORK=behind_a_proxy):
            # PostgreSQL would refuse the first as a key, and the second is too long.
            answers = [
                self.send(HTTP_X_FORWARDED_FOR=text).status_code
                for text in ["a\x00b", "9" * 3000] * 6
            ]

        # They count for the address of the connection, like any other request.
        self.assertEqual(answers, [status.HTTP_201_CREATED] * 10 + [429, 429])

    def test_a_refused_request_is_not_even_read(self):
        for _ in range(10):
            self.send()

        response = self.client.post(self.url, "{not json", content_type="application/json")

        # 429 and not 400: the limit comes before the body is parsed.
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

    @override_settings(CONTACT_MAX_PER_DAY=3)
    def test_the_inbox_takes_only_so_many_messages_a_day_from_everyone_together(self):
        answers = [
            self.send(REMOTE_ADDR=f"198.51.100.{number}").status_code
            for number in range(4)
        ]
        refused = self.send(REMOTE_ADDR="198.51.100.50")
        # Once the oldest of the three is a day old, there is room for one more.
        oldest = ContactMessage.objects.earliest("created_at")
        ContactMessage.objects.filter(pk=oldest.pk).update(
            created_at=timezone.now() - timedelta(days=1, seconds=1)
        )
        a_day_later = self.send(REMOTE_ADDR="198.51.100.51")

        self.assertEqual(answers, [status.HTTP_201_CREATED] * 3 + [429])
        self.assertGreater(int(refused["Retry-After"]), 23 * 60 * 60)
        self.assertEqual(a_day_later.status_code, status.HTTP_201_CREATED)
        self.assertEqual(ContactMessage.objects.count(), 4)


class AdminInboxTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = get_user_model().objects.create_superuser("owner")
        cls.message = create_message()
        cls.list_url = reverse("admin-message-list")
        cls.detail_url = reverse("admin-message-detail", args=[cls.message.pk])
        cls.read_url = reverse("admin-message-mark-read", args=[cls.message.pk])
        cls.archive_url = reverse("admin-message-archive", args=[cls.message.pk])

    def setUp(self):
        self.client.force_authenticate(self.admin)

    def test_only_the_administrator_gets_in(self):
        visitor = get_user_model().objects.create_user("visitor")
        urls = [self.list_url, self.detail_url, self.read_url, self.archive_url]

        for user, refusal in (
            (None, status.HTTP_401_UNAUTHORIZED),
            (visitor, status.HTTP_403_FORBIDDEN),
        ):
            self.client.force_authenticate(user)
            for url in urls:
                for method in ("get", "post", "put", "patch", "delete"):
                    with self.subTest(user=user, url=url, method=method):
                        response = getattr(self.client, method)(url)

                        self.assertEqual(response.status_code, refusal)
                        self.assertNotIn(FORM["subject"], response.content.decode())

        self.message.refresh_from_db()
        self.assertEqual(self.message.status, MessageStatus.NEW)

    def test_the_inbox_lists_the_newest_first_without_the_texts(self):
        older = create_message(subject="Older")
        ContactMessage.objects.filter(pk=older.pk).update(
            created_at=timezone.now() - timedelta(days=2)
        )

        with self.assertNumQueries(1):
            response = self.client.get(self.list_url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        rows = response.json()
        self.assertEqual([row["subject"] for row in rows], ["Backend role", "Older"])
        self.assertEqual(
            set(rows[0]), {"id", "name", "email", "subject", "status", "created_at"}
        )

    def test_the_administrator_reads_a_whole_message(self):
        response = self.client.get(self.detail_url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        message = response.json()
        self.assertIsNotNone(message.pop("created_at"))
        self.assertEqual(
            message,
            {
                **FORM,
                "id": self.message.pk,
                "status": "NEW",
                "read_at": None,
                "archived_at": None,
            },
        )
        # Opening a message changes nothing. Marking it as read is a request of its own.
        self.message.refresh_from_db()
        self.assertEqual(self.message.status, MessageStatus.NEW)

    def test_marking_as_read_twice_keeps_the_first_date(self):
        self.assertEqual(
            self.read_url, f"/api/v1/admin/messages/{self.message.pk}/mark-read/"
        )

        first = self.client.post(self.read_url)
        again = self.client.post(self.read_url)

        self.assertEqual(first.status_code, status.HTTP_200_OK)
        self.assertEqual(first.json()["status"], "READ")
        self.assertIsNotNone(first.json()["read_at"])
        self.assertIsNone(first.json()["archived_at"])
        self.assertEqual(again.status_code, status.HTTP_200_OK)
        self.assertEqual(again.json(), first.json())

    def test_a_new_message_can_be_archived_unread_and_stays_archived(self):
        first = self.client.post(self.archive_url)
        again = self.client.post(self.archive_url)
        marked = self.client.post(self.read_url)

        self.assertEqual(first.status_code, status.HTTP_200_OK)
        self.assertEqual(first.json()["status"], "ARCHIVED")
        self.assertIsNotNone(first.json()["archived_at"])
        self.assertIsNone(first.json()["read_at"])
        # Neither request moves it back or changes a date.
        self.assertEqual(again.json(), first.json())
        self.assertEqual(marked.status_code, status.HTTP_200_OK)
        self.assertEqual(marked.json(), first.json())
        # Archiving puts a message away. It does not delete it.
        self.assertTrue(ContactMessage.objects.filter(pk=self.message.pk).exists())

    def test_a_read_message_keeps_its_read_date_when_it_is_archived(self):
        read = self.client.post(self.read_url).json()

        archived = self.client.post(self.archive_url).json()

        self.assertEqual(archived["status"], "ARCHIVED")
        self.assertEqual(archived["read_at"], read["read_at"])
        self.assertIsNotNone(archived["archived_at"])

    def test_messages_are_not_written_edited_or_deleted_here(self):
        for method, url in (
            ("post", self.list_url),
            ("put", self.detail_url),
            ("patch", self.detail_url),
            ("delete", self.detail_url),
            ("get", self.read_url),
            ("get", self.archive_url),
        ):
            with self.subTest(method=method, url=url):
                response = getattr(self.client, method)(url, {"subject": "Edited"})

                self.assertEqual(
                    response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED
                )

        self.assertEqual(ContactMessage.objects.get().subject, FORM["subject"])

    def test_an_unknown_message_is_a_404(self):
        unknown = self.message.pk + 1

        for method, name in (
            ("get", "admin-message-detail"),
            ("post", "admin-message-mark-read"),
            ("post", "admin-message-archive"),
        ):
            with self.subTest(name):
                response = getattr(self.client, method)(reverse(name, args=[unknown]))

                self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)


class OverlappingRequestsTests(APITransactionTestCase):
    """Runs in real transactions. A TestCase would put both requests into one."""

    def test_marking_as_read_does_not_undo_an_archive(self):
        owner = get_user_model().objects.create_superuser("owner")
        second_client = APIClient()
        for client in (self.client, second_client):
            client.force_authenticate(owner)
        message = create_message()

        marked, archived = run_during(
            ContactMessage,
            "mark_read",
            first=lambda: self.client.post(
                reverse("admin-message-mark-read", args=[message.pk])
            ),
            other=lambda: second_client.post(
                reverse("admin-message-archive", args=[message.pk])
            ),
        )

        self.assertEqual(marked.status_code, status.HTTP_200_OK)
        self.assertEqual(archived.status_code, status.HTTP_200_OK)
        message.refresh_from_db()
        self.assertEqual(message.status, MessageStatus.ARCHIVED)
        self.assertIsNotNone(message.read_at)
