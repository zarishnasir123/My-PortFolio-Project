from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.db.models import ProtectedError
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone

from apps.skills.models import Skill, SkillCategory

from .models import Project, ProjectImage, ProjectSkill, ProjectStatus


def create_skill(name="PostgreSQL"):
    category, _ = SkillCategory.objects.get_or_create(name="Databases")
    return Skill.objects.create(category=category, name=name)


class ProjectSlugTests(TestCase):
    def test_the_slug_comes_from_the_title_and_survives_a_rename(self):
        project = Project.objects.create(title="TrackPulse")
        self.assertEqual(project.slug, "trackpulse")

        project.title = "TrackPulse Live"
        project.save()

        self.assertEqual(Project.objects.get().slug, "trackpulse")

    def test_a_taken_or_reserved_slug_gets_a_number(self):
        titles = ["BugNova", "BugNova", "BugNova!", "Featured"]

        slugs = [Project.objects.create(title=title).slug for title in titles]

        self.assertEqual(slugs, ["bugnova", "bugnova-2", "bugnova-3", "featured-2"])

    def test_clearing_the_slug_rebuilds_it_from_the_title(self):
        project = Project.objects.create(title="TrackPulse", slug="trakpuls")

        # The second round checks that a project's own slug does not count as taken.
        for _ in range(2):
            project.slug = ""
            project.save()
            self.assertEqual(Project.objects.get().slug, "trackpulse")

    def test_a_title_without_latin_letters_still_gets_a_slug(self):
        self.assertEqual(Project.objects.create(title="پورٹ فولیو").slug, "project")

    def test_a_reserved_slug_cannot_be_typed_in(self):
        with self.assertRaisesMessage(ValidationError, "is reserved"):
            Project(title="Any title", slug="featured").full_clean()


class ProjectStateTests(TestCase):
    def test_a_new_project_is_a_draft(self):
        Project.objects.create(title="TrackPulse")

        project = Project.objects.get()
        self.assertEqual(project.status, ProjectStatus.DRAFT)
        self.assertFalse(project.is_featured)
        self.assertIsNone(project.published_at)

    def test_the_database_rejects_impossible_states(self):
        project = Project.objects.create(title="TrackPulse")
        cases = {
            "project_featured_must_be_published": {"is_featured": True},
            "project_published_has_date": {"status": "PUBLISHED"},
            "project_status_valid": {"status": "LIVE", "published_at": timezone.now()},
        }
        for constraint, changes in cases.items():
            with self.subTest(constraint):
                # update() skips Python validation, so only PostgreSQL can refuse.
                with self.assertRaisesMessage(IntegrityError, constraint):
                    with transaction.atomic():
                        Project.objects.filter(pk=project.pk).update(**changes)

    def test_a_published_project_can_be_featured(self):
        project = Project(
            title="TrackPulse",
            status=ProjectStatus.PUBLISHED,
            published_at=timezone.now(),
            is_featured=True,
        )
        project.full_clean()
        project.save()

        self.assertTrue(Project.objects.get().is_featured)


class ProjectTechnologyTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.postgresql = create_skill()
        cls.trackpulse = Project.objects.create(title="TrackPulse")
        cls.bugnova = Project.objects.create(title="BugNova")
        cls.trackpulse.technologies.add(cls.postgresql)
        cls.bugnova.technologies.add(cls.postgresql)

    def test_a_skill_can_be_deleted_only_after_every_project_drops_it(self):
        self.trackpulse.technologies.remove(self.postgresql)
        with self.assertRaises(ProtectedError):
            self.postgresql.delete()

        self.bugnova.technologies.remove(self.postgresql)
        self.postgresql.delete()

        self.assertFalse(Skill.objects.exists())

    def test_deleting_a_project_keeps_its_skills(self):
        ProjectImage.objects.create(
            project=self.trackpulse, image="projects/map.png", alt_text="Live map"
        )

        self.trackpulse.delete()

        self.assertFalse(ProjectImage.objects.exists())
        self.assertEqual(list(self.bugnova.technologies.all()), [self.postgresql])

    def test_a_project_lists_a_skill_only_once(self):
        with self.assertRaisesMessage(IntegrityError, "project_skill_unique_pair"):
            with transaction.atomic():
                ProjectSkill.objects.create(
                    project=self.trackpulse, skill=self.postgresql
                )


class ProjectAdminTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.administrator = get_user_model().objects.create_superuser(username="owner")
        cls.add_page = reverse("admin:projects_project_add")

    def setUp(self):
        self.client.force_login(self.administrator)

    def test_the_form_saves_a_draft_even_when_asked_to_publish(self):
        skill = create_skill()

        response = self.client.post(
            self.add_page,
            {
                "title": "TrackPulse",
                "display_order": 0,
                "github_url": "github.com/example/trackpulse",
                "status": "PUBLISHED",
                "is_featured": "on",
                "project_skills-TOTAL_FORMS": 1,
                "project_skills-INITIAL_FORMS": 0,
                "project_skills-0-skill": skill.pk,
            },
        )

        self.assertRedirects(response, reverse("admin:projects_project_changelist"))
        project = Project.objects.get()
        self.assertEqual(project.slug, "trackpulse")
        self.assertEqual(project.status, ProjectStatus.DRAFT)
        self.assertFalse(project.is_featured)
        self.assertEqual(project.github_url, "https://github.com/example/trackpulse")
        self.assertEqual(list(project.technologies.all()), [skill])

    def test_the_form_offers_no_upload(self):
        self.assertNotContains(self.client.get(self.add_page), 'type="file"')
