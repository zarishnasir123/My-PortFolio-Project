from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.db.models import ProtectedError
from django.test import TestCase
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.projects.models import Project, ProjectSkill

from .models import Skill, SkillCategory


class SkillRulesTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.category = SkillCategory.objects.create(name="Databases")
        Skill.objects.create(category=cls.category, name="PostgreSQL")

    def test_a_category_rejects_the_same_skill_in_other_letter_case(self):
        duplicate = Skill(category=self.category, name="postgresql")

        with self.assertRaisesMessage(ValidationError, "already has a skill with this name"):
            duplicate.full_clean()
        with self.assertRaisesMessage(IntegrityError, "skill_unique_name_in_category"):
            with transaction.atomic():
                duplicate.save()

    def test_another_category_may_use_the_same_name(self):
        tools = SkillCategory.objects.create(name="Tools")

        skill = Skill(category=tools, name="PostgreSQL")
        skill.full_clean()
        skill.save()

        self.assertEqual(Skill.objects.filter(name="PostgreSQL").count(), 2)

    def test_a_category_with_skills_cannot_be_deleted(self):
        with self.assertRaises(ProtectedError):
            self.category.delete()


class PublicSkillsApiTests(APITestCase):
    def test_visitors_get_skills_grouped_and_in_display_order(self):
        databases = SkillCategory.objects.create(name="Databases", display_order=2)
        languages = SkillCategory.objects.create(name="Languages", display_order=1)
        Skill.objects.create(category=databases, name="Redis", display_order=2)
        postgresql = Skill.objects.create(
            category=databases, name="PostgreSQL", description="SQL.", display_order=1
        )
        Skill.objects.create(category=languages, name="Python")

        # The number of queries must not grow with the number of categories.
        with self.assertNumQueries(2):
            response = self.client.get(reverse("skills"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        groups = response.json()
        self.assertEqual(
            [(group["name"], [skill["name"] for skill in group["skills"]]) for group in groups],
            [("Languages", ["Python"]), ("Databases", ["PostgreSQL", "Redis"])],
        )
        self.assertEqual(
            groups[1]["skills"][0],
            {"id": postgresql.pk, "name": "PostgreSQL", "description": "SQL."},
        )

    def test_a_stale_token_does_not_close_the_public_url(self):
        response = self.client.get(
            reverse("skills"), HTTP_AUTHORIZATION="Bearer expired-or-invalid"
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_the_public_url_is_read_only(self):
        for method in ("post", "put", "patch", "delete"):
            with self.subTest(method=method):
                response = getattr(self.client, method)(reverse("skills"))

                self.assertEqual(
                    response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED
                )


class AdminSkillsApiTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = get_user_model().objects.create_superuser("owner")
        cls.category = SkillCategory.objects.create(name="Databases")
        cls.other_category = SkillCategory.objects.create(name="Tools")
        cls.postgresql = Skill.objects.create(category=cls.category, name="PostgreSQL")
        cls.redis = Skill.objects.create(category=cls.category, name="Redis")
        cls.list_url = reverse("admin-skill-list")
        cls.detail_url = reverse("admin-skill-detail", args=[cls.postgresql.pk])

    def setUp(self):
        self.client.force_authenticate(self.admin)

    def test_only_the_administrator_gets_in(self):
        visitor = get_user_model().objects.create_user("visitor")
        urls = [
            self.list_url,
            self.detail_url,
            reverse("admin-skill-category-list"),
            reverse("admin-skill-category-detail", args=[self.other_category.pk]),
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

    def test_a_name_may_be_used_again_in_another_category(self):
        response = self.client.post(
            self.list_url, {"category": self.other_category.pk, "name": "PostgreSQL"}
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(self.other_category.skills.get().name, "PostgreSQL")

    def test_a_duplicate_name_is_rejected_however_it_comes_about(self):
        twin = Skill.objects.create(category=self.other_category, name="redis")
        twin_url = reverse("admin-skill-detail", args=[twin.pk])
        target = self.category.pk

        for action, method, url, data in (
            ("create", "post", self.list_url, {"category": target, "name": "postgresql"}),
            ("rename", "patch", self.detail_url, {"name": "REDIS"}),
            ("move", "patch", twin_url, {"category": target}),
        ):
            with self.subTest(action):
                response = getattr(self.client, method)(url, data)

                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertEqual(set(response.json()), {"name"})

    def test_a_skill_does_not_clash_with_itself(self):
        response = self.client.patch(self.detail_url, {"name": "Postgresql"})

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json()["name"], "Postgresql")

    def test_an_unknown_category_is_rejected(self):
        response = self.client.post(self.list_url, {"category": 0, "name": "SQLite"})

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(set(response.json()), {"category"})

    def test_a_category_name_is_used_only_once(self):
        response = self.client.post(
            reverse("admin-skill-category-list"), {"name": "Tools"}
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(set(response.json()), {"name"})

    def test_a_skill_is_deleted_only_when_no_project_uses_it(self):
        project = Project.objects.create(title="TrackPulse")
        link = ProjectSkill.objects.create(project=project, skill=self.postgresql)

        refused = self.client.delete(self.detail_url)

        self.assertEqual(refused.status_code, status.HTTP_409_CONFLICT)
        self.assertIn("TrackPulse", refused.json()["detail"])
        self.assertTrue(Skill.objects.filter(pk=self.postgresql.pk).exists())

        link.delete()
        accepted = self.client.delete(self.detail_url)

        self.assertEqual(accepted.status_code, status.HTTP_204_NO_CONTENT)

    def test_a_category_is_deleted_only_when_it_is_empty(self):
        for category, expected in (
            (self.category, status.HTTP_409_CONFLICT),
            (self.other_category, status.HTTP_204_NO_CONTENT),
        ):
            with self.subTest(category.name):
                response = self.client.delete(
                    reverse("admin-skill-category-detail", args=[category.pk])
                )

                self.assertEqual(response.status_code, expected)

        self.assertEqual(list(SkillCategory.objects.all()), [self.category])

    def test_the_list_takes_one_query(self):
        with self.assertNumQueries(1):
            response = self.client.get(self.list_url)

        self.assertEqual(
            [skill["category"] for skill in response.json()], [self.category.pk] * 2
        )
