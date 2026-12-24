from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.db.models import ProtectedError
from django.test import TestCase
from django.urls import reverse

from .models import Education, Profile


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
        values = {
            "profile": self.profile,
            "institution": "Test University",
            "degree": "BS",
            "field_of_study": "Software Engineering",
            "start_year": 2022,
            "end_year": 2026,
        }
        return Education(**{**values, **changes})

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
