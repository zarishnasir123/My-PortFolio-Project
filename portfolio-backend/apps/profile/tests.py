from decimal import Decimal
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.core.files.storage import default_storage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import DatabaseError, IntegrityError, transaction
from django.db.models import ProtectedError
from django.db.models.signals import post_save
from django.test import TestCase
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient, APITestCase, APITransactionTestCase

from common.testing import (
    expect_crash,
    make_upload,
    run_during_edit,
    stored_names,
    use_memory_storage,
)

from .models import Education, Profile
from .serializers import ProfileSerializer

EDUCATION = {
    "institution": "Test University",
    "degree": "BS",
    "field_of_study": "Software Engineering",
    "start_year": 2022,
    "end_year": 2026,
}


def create_profile():
    owner = get_user_model().objects.create_superuser(username="owner")
    return Profile.objects.create(
        owner=owner, full_name="Portfolio Owner", professional_title="Backend Developer"
    )


class ProfileRulesTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.profile = create_profile()

    def test_a_second_profile_is_rejected(self):
        other = get_user_model().objects.create_user(username="other")
        second = Profile(owner=other, full_name="Other", professional_title="Engineer")

        with self.assertRaisesMessage(ValidationError, "Only one profile can exist."):
            second.full_clean()
        with self.assertRaisesMessage(IntegrityError, "profile_single_row"):
            with transaction.atomic():
                second.save()

    def test_the_existing_profile_can_still_be_edited(self):
        self.profile.professional_title = "Python Backend Engineer"
        self.profile.full_clean()
        self.profile.save()

        self.assertEqual(
            Profile.objects.get().professional_title, "Python Backend Engineer"
        )

    def test_the_owner_account_cannot_be_deleted(self):
        with self.assertRaises(ProtectedError):
            self.profile.owner.delete()


class EducationRulesTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.profile = create_profile()

    def build(self, **changes):
        return Education(**{"profile": self.profile, **EDUCATION, **changes})

    def test_valid_records_are_accepted(self):
        cases = {
            "no cgpa": {},
            "cgpa": {"cgpa": Decimal("3.26")},
            "full marks": {"cgpa": Decimal("4.00")},
            "another scale": {"cgpa": Decimal("8.50"), "cgpa_scale": Decimal("10.00")},
            "one-year course": {"start_year": 2026},
        }
        for name, changes in cases.items():
            with self.subTest(name):
                record = self.build(**changes)
                record.full_clean()
                record.save()

    def test_impossible_records_are_rejected(self):
        end_before_start = "education_end_not_before_start"
        cgpa_out_of_range = "education_cgpa_within_scale"
        cases = [
            (end_before_start, {"start_year": 2026, "end_year": 2022}),
            (cgpa_out_of_range, {"cgpa": Decimal("4.01")}),
            (cgpa_out_of_range, {"cgpa": Decimal("-0.01")}),
        ]
        for constraint, changes in cases:
            with self.subTest(changes=changes):
                record = self.build(**changes)
                with self.assertRaises(ValidationError):
                    record.full_clean()
                with self.assertRaisesMessage(IntegrityError, constraint):
                    with transaction.atomic():
                        record.save()


class ProfileAdminTests(TestCase):
    def test_the_add_page_closes_once_a_profile_exists(self):
        add_page = reverse("admin:profile_profile_add")
        owner = get_user_model().objects.create_superuser(username="owner")
        self.client.force_login(owner)

        response = self.client.get(add_page)
        self.assertEqual(response.status_code, 200)
        self.assertNotContains(response, 'type="file"')

        Profile.objects.create(owner=owner, full_name="Owner", professional_title="Engineer")
        self.assertEqual(self.client.get(add_page).status_code, 403)


class PublicApiTests(APITestCase):
    def test_visitors_read_only_the_public_profile_fields(self):
        create_profile()

        response = self.client.get(reverse("profile"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        # Empty optional fields do not stop the profile from being shown.
        self.assertEqual(
            response.json(),
            {
                "full_name": "Portfolio Owner",
                "professional_title": "Backend Developer",
                "short_bio": "",
                "introduction": "",
                "email": "",
                "location": "",
                "github_url": "",
                "linkedin_url": "",
                "open_to_work": False,
                "photo_url": None,
            },
        )

    def test_the_profile_answers_404_until_it_exists(self):
        response = self.client.get(reverse("profile"))

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_visitors_read_education_in_display_order(self):
        profile = create_profile()
        for institution, end_year, display_order in (
            ("Last", 2026, 1),
            ("Older", 2023, 0),
            ("Newer", 2025, 0),
        ):
            Education.objects.create(
                **{
                    **EDUCATION,
                    "profile": profile,
                    "institution": institution,
                    "end_year": end_year,
                    "display_order": display_order,
                }
            )

        response = self.client.get(reverse("education"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            [record["institution"] for record in response.json()],
            ["Newer", "Older", "Last"],
        )

    def test_a_stale_token_does_not_close_the_public_urls(self):
        create_profile()

        for name in ("profile", "education"):
            with self.subTest(name):
                response = self.client.get(
                    reverse(name), HTTP_AUTHORIZATION="Bearer expired-or-invalid"
                )

                self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_the_public_urls_are_read_only(self):
        for name in ("profile", "profile-photo", "education"):
            for method in ("post", "put", "patch", "delete"):
                with self.subTest(name=name, method=method):
                    response = getattr(self.client, method)(reverse(name))

                    self.assertEqual(
                        response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED
                    )


class AdminAccessTests(APITestCase):
    def test_only_the_administrator_gets_in(self):
        visitor = get_user_model().objects.create_user("visitor")
        urls = [
            reverse("admin-profile"),
            reverse("admin-profile-photo"),
            reverse("admin-education-list"),
            reverse("admin-education-detail", args=[1]),
        ]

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


class AdminProfileApiTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.profile = create_profile()
        cls.url = reverse("admin-profile")

    def setUp(self):
        self.client.force_authenticate(self.profile.owner)

    def test_a_patch_changes_only_what_it_names(self):
        response = self.client.patch(
            self.url, {"professional_title": "Python Backend Engineer"}
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        # Visitors read the new title at once.
        public = self.client.get(reverse("profile")).json()
        self.assertEqual(public["professional_title"], "Python Backend Engineer")
        self.assertEqual(public["full_name"], "Portfolio Owner")

    def test_one_wrong_value_rejects_the_whole_patch(self):
        for field, value in (
            ("full_name", ""),
            ("short_bio", "x" * 301),
            ("email", "not-an-email"),
            ("github_url", "github.com/without-a-scheme"),
        ):
            with self.subTest(field=field):
                response = self.client.patch(
                    self.url, {"location": "Lahore", field: value}
                )

                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertEqual(set(response.json()), {field})

        self.profile.refresh_from_db()
        self.assertEqual(self.profile.location, "")

    def test_the_owner_cannot_be_changed(self):
        other = get_user_model().objects.create_superuser("other")

        self.client.patch(self.url, {"owner": other.pk})

        self.profile.refresh_from_db()
        self.assertEqual(self.profile.owner.username, "owner")

    def test_the_profile_cannot_be_created_replaced_or_deleted(self):
        for method in ("post", "put", "delete"):
            with self.subTest(method=method):
                response = getattr(self.client, method)(self.url)

                self.assertEqual(
                    response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED
                )


@use_memory_storage
class ProfilePhotoTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.profile = create_profile()
        cls.admin_url = reverse("admin-profile-photo")
        cls.public_url = reverse("profile-photo")

    def setUp(self):
        self.client.force_authenticate(self.profile.owner)
        # The storage outlives a test, unlike the rows.
        self.files_before = stored_names("profile")

    def new_files(self):
        return stored_names("profile") - self.files_before

    def put(self, color="red"):
        # A test never commits, so the work that waits for the commit is run here.
        with self.captureOnCommitCallbacks(execute=True):
            return self.client.put(
                self.admin_url, {"photo": make_upload(color)}, format="multipart"
            )

    def test_visitors_see_the_photo_after_the_upload(self):
        before = self.client.get(self.public_url)

        response = self.put()

        self.assertEqual(before.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        photo_url = f"http://testserver{self.public_url}"
        self.assertEqual(response.json()["photo_url"], photo_url)
        self.assertEqual(self.client.get(reverse("profile")).json()["photo_url"], photo_url)
        # What a browser asks for, with an old token on top.
        photo = APIClient().get(
            photo_url, HTTP_ACCEPT="image/webp", HTTP_AUTHORIZATION="Bearer expired"
        )
        self.assertEqual(photo.status_code, status.HTTP_200_OK)
        self.assertEqual(photo.headers["Content-Type"], "image/webp")
        self.assertEqual(photo.getvalue()[8:12], b"WEBP")

    def test_a_browser_downloads_the_photo_once_until_it_changes(self):
        self.put("red")
        first = self.client.get(self.public_url)
        with self.assertNumQueries(1), patch.object(default_storage, "open") as opened:
            unchanged = self.client.get(
                self.public_url, HTTP_IF_NONE_MATCH=first["ETag"]
            )
        opened.assert_not_called()
        self.put("blue")
        changed = self.client.get(self.public_url, HTTP_IF_NONE_MATCH=first["ETag"])

        # no-cache: the browser may keep its copy, and asks before every use.
        self.assertEqual(first["Cache-Control"], "no-cache")
        self.assertEqual(unchanged.status_code, status.HTTP_304_NOT_MODIFIED)
        self.assertEqual(unchanged.content, b"")
        self.assertEqual(unchanged["ETag"], first["ETag"])
        self.assertEqual(unchanged["Cache-Control"], "no-cache")
        # The address is the same, but the new photo is another file.
        self.assertEqual(changed.status_code, status.HTTP_200_OK)
        self.assertNotEqual(changed["ETag"], first["ETag"])
        self.assertEqual(changed.getvalue()[8:12], b"WEBP")

    def test_a_new_photo_replaces_the_old_file(self):
        self.put("red")
        old = self.new_files()

        self.put("blue")

        name = Profile.objects.get().profile_image.name
        self.assertEqual(self.new_files(), {name})
        self.assertNotIn(name, old)

    def test_a_failed_change_keeps_the_old_photo_and_leaves_no_new_file(self):
        self.put("red")
        before = self.new_files()

        # By now the new file is stored and the row is written, but not committed.
        with patch.object(post_save, "send", side_effect=DatabaseError):
            with expect_crash(self, DatabaseError):
                self.put("blue")

        self.assertEqual(self.new_files(), before)
        self.assertEqual({Profile.objects.get().profile_image.name}, before)

    def test_the_photo_can_be_removed(self):
        self.put()

        # Removing it twice is fine too.
        for _ in range(2):
            with self.captureOnCommitCallbacks(execute=True):
                response = self.client.delete(self.admin_url)

            self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)

        self.assertEqual(self.new_files(), set())
        self.assertIsNone(self.client.get(reverse("profile")).json()["photo_url"])
        self.assertEqual(
            self.client.get(self.public_url).status_code, status.HTTP_404_NOT_FOUND
        )

    def test_a_file_that_cannot_be_deleted_does_not_fail_the_request(self):
        self.put("red")

        with patch.object(default_storage, "delete", side_effect=PermissionError):
            with self.assertLogs("django", level="ERROR"):
                response = self.put("blue")

        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_a_wrong_upload_changes_nothing(self):
        self.put()
        before = self.new_files()
        text = SimpleUploadedFile("photo.png", b"not an image", "image/png")

        for label, data, options, expected in (
            ("no image", {"photo": text}, {"format": "multipart"}, 400),
            ("no file", {}, {"format": "multipart"}, 400),
            ("JSON", {"photo": "photo.png"}, {"format": "json"}, 415),
        ):
            with self.subTest(label):
                response = self.client.put(self.admin_url, data, **options)

                self.assertEqual(response.status_code, expected)

        self.assertEqual(self.new_files(), before)

    def test_a_lost_file_is_a_404_and_goes_to_the_log(self):
        self.put()
        default_storage.delete(Profile.objects.get().profile_image.name)

        with self.assertLogs("common.views", level="ERROR"):
            response = self.client.get(self.public_url)

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_the_photo_goes_away_with_the_profile(self):
        self.put()

        with self.captureOnCommitCallbacks(execute=True):
            Profile.objects.all().delete()

        self.assertEqual(self.new_files(), set())


@use_memory_storage
class OverlappingRequestsTests(APITransactionTestCase):
    """Runs in real transactions. A TestCase would put both requests into one."""

    def test_saving_an_edit_does_not_bring_back_a_replaced_photo(self):
        client, second_client = APIClient(), APIClient()
        profile = create_profile()
        for each in (client, second_client):
            each.force_authenticate(profile.owner)
        url = reverse("admin-profile-photo")
        client.put(url, {"photo": make_upload("red")}, format="multipart")

        edited, replaced = run_during_edit(
            ProfileSerializer,
            edit=lambda: client.patch(reverse("admin-profile"), {"location": "Lahore"}),
            other=lambda: second_client.put(
                url, {"photo": make_upload("blue")}, format="multipart"
            ),
        )

        self.assertEqual(edited.status_code, status.HTTP_200_OK)
        self.assertEqual(replaced.status_code, status.HTTP_200_OK)
        profile.refresh_from_db()
        self.assertEqual(profile.location, "Lahore")
        self.assertEqual(stored_names("profile"), {profile.profile_image.name})


class AdminEducationApiTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.profile = create_profile()
        cls.record = Education.objects.create(
            profile=cls.profile, cgpa=Decimal("3.26"), **EDUCATION
        )
        cls.list_url = reverse("admin-education-list")
        cls.detail_url = reverse("admin-education-detail", args=[cls.record.pk])

    def setUp(self):
        self.client.force_authenticate(self.profile.owner)

    def test_a_new_record_is_attached_to_the_profile(self):
        response = self.client.post(self.list_url, EDUCATION)

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertIsNone(response.json()["cgpa"])
        self.assertEqual(response.json()["cgpa_scale"], "4.00")
        record = Education.objects.get(pk=response.json()["id"])
        self.assertEqual(record.profile, self.profile)

    def test_another_grading_scale_is_accepted(self):
        response = self.client.post(
            self.list_url, {**EDUCATION, "cgpa": "8.50", "cgpa_scale": "10.00"}
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_impossible_values_are_rejected_on_create(self):
        for field, changes in (
            ("end_year", {"end_year": 2021}),
            ("cgpa", {"cgpa": "4.01"}),
            ("cgpa", {"cgpa": "-0.01"}),
            ("cgpa", {"cgpa": "8.50", "cgpa_scale": "5.00"}),
        ):
            with self.subTest(changes=changes):
                response = self.client.post(self.list_url, {**EDUCATION, **changes})

                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertEqual(set(response.json()), {field})

        self.assertEqual(Education.objects.count(), 1)

    def test_a_patch_is_checked_against_the_saved_values(self):
        for field, changes in (
            ("end_year", {"end_year": 2021}),
            ("end_year", {"start_year": 2027}),
            ("cgpa", {"cgpa_scale": "3.00"}),
        ):
            with self.subTest(changes=changes):
                response = self.client.patch(self.detail_url, changes)

                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertEqual(set(response.json()), {field})

    def test_the_cgpa_can_be_removed(self):
        response = self.client.patch(self.detail_url, {"cgpa": None})

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIsNone(response.json()["cgpa"])

    def test_a_record_can_be_deleted(self):
        response = self.client.delete(self.detail_url)

        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Education.objects.exists())
