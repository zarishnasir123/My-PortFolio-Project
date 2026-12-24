from concurrent.futures import ThreadPoolExecutor, wait
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import DatabaseError, IntegrityError, connections, transaction
from django.db.models import ProtectedError, QuerySet
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase, APITransactionTestCase

from apps.skills.models import Skill, SkillCategory

from .models import Project, ProjectImage, ProjectSkill, ProjectStatus
from .serializers import ProjectSerializer

# The five texts that publishing asks for.
CASE_STUDY = {
    "short_description": "Live delivery tracking.",
    "full_description": "Riders, deliveries and a live map.",
    "problem_statement": "Dispatchers could not see where their riders were.",
    "solution": "Riders send their position and the map shows it.",
    "personal_contributions": "The whole backend.",
}


def create_skill(name="PostgreSQL"):
    category, _ = SkillCategory.objects.get_or_create(name="Databases")
    return Skill.objects.create(category=category, name=name)


def create_draft(title="TrackPulse", **fields):
    return Project.objects.create(title=title, **{**CASE_STUDY, **fields})


def create_published(title="TrackPulse", **fields):
    return create_draft(
        title, status=ProjectStatus.PUBLISHED, published_at=timezone.now(), **fields
    )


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
            **CASE_STUDY,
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

    def test_a_published_project_keeps_its_required_texts(self):
        project = create_published()

        response = self.client.post(
            reverse("admin:projects_project_change", args=[project.pk]),
            {
                **CASE_STUDY,
                "title": project.title,
                "slug": project.slug,
                "solution": "",
                "display_order": 0,
                "project_skills-TOTAL_FORMS": 0,
                "project_skills-INITIAL_FORMS": 0,
            },
        )

        self.assertContains(response, "A published project needs this text.", count=1)
        project.refresh_from_db()
        self.assertEqual(project.solution, CASE_STUDY["solution"])

    def test_the_list_page_saves_the_order_of_an_incomplete_published_project(self):
        # Possible when REQUIRED_TO_PUBLISH grows after the project went public.
        project = create_published(solution="")
        list_page = reverse("admin:projects_project_changelist")

        response = self.client.post(
            list_page,
            {
                "form-TOTAL_FORMS": 1,
                "form-INITIAL_FORMS": 1,
                "form-0-id": project.pk,
                "form-0-display_order": 5,
                "_save": "Save",
            },
        )

        self.assertRedirects(response, list_page)
        self.assertEqual(Project.objects.get().display_order, 5)


class PublicProjectsApiTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.kafka = create_skill("Kafka")
        cls.trackpulse = create_published("TrackPulse", display_order=2, is_featured=True)
        cls.trackpulse.technologies.add(cls.kafka)
        create_published("BugNova", display_order=1)
        cls.draft = create_draft("LawFlow")
        cls.urls = [
            reverse("project-list"),
            reverse("project-featured"),
            reverse("project-detail", args=["trackpulse"]),
        ]

    def test_visitors_get_a_card_for_every_published_project(self):
        # The number of queries must not grow with the number of projects.
        with self.assertNumQueries(2):
            response = self.client.get(reverse("project-list"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        cards = response.json()
        self.assertEqual([card["slug"] for card in cards], ["bugnova", "trackpulse"])
        self.assertIsNotNone(cards[1].pop("published_at"))
        self.assertEqual(
            cards[1],
            {
                "title": "TrackPulse",
                "slug": "trackpulse",
                "short_description": CASE_STUDY["short_description"],
                "technologies": [{"id": self.kafka.pk, "name": "Kafka"}],
                "github_url": "",
                "live_url": "",
            },
        )

    def test_a_slug_opens_the_whole_case_study(self):
        response = self.client.get(reverse("project-detail", args=["trackpulse"]))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        case_study = response.json()
        self.assertEqual({name: case_study[name] for name in CASE_STUDY}, CASE_STUDY)
        self.assertEqual(
            set(case_study) - set(CASE_STUDY),
            {
                "title",
                "slug",
                "technologies",
                "architecture",
                "key_features",
                "technical_challenges",
                "github_url",
                "live_url",
                "api_docs_url",
                "published_at",
            },
        )

    def test_a_draft_answers_exactly_like_an_unknown_project(self):
        draft = self.client.get(reverse("project-detail", args=[self.draft.slug]))
        unknown = self.client.get(reverse("project-detail", args=["no-such-project"]))

        self.assertEqual(draft.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(unknown.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(draft.json(), unknown.json())

    def test_featured_projects_come_in_display_order(self):
        create_published("BookMark", display_order=1, is_featured=True)

        response = self.client.get(reverse("project-featured"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            [card["slug"] for card in response.json()], ["bookmark", "trackpulse"]
        )

    def test_a_nul_byte_in_the_url_is_not_found(self):
        response = self.client.get("/api/v1/projects/track%00pulse/")

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_a_stale_token_does_not_close_the_public_urls(self):
        for url in self.urls:
            with self.subTest(url):
                response = self.client.get(
                    url, HTTP_AUTHORIZATION="Bearer expired-or-invalid"
                )

                self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_the_public_urls_are_read_only(self):
        for url in self.urls:
            for method in ("post", "put", "patch", "delete"):
                with self.subTest(url=url, method=method):
                    response = getattr(self.client, method)(url)

                    self.assertEqual(
                        response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED
                    )


class AdminProjectsApiTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = get_user_model().objects.create_superuser("owner")
        cls.kafka = create_skill("Kafka")
        cls.redis = create_skill("Redis")
        cls.draft = create_draft("LawFlow")
        cls.published = create_published("TrackPulse")
        cls.list_url = reverse("admin-project-list")
        cls.draft_url = reverse("admin-project-detail", args=["lawflow"])
        cls.published_url = reverse("admin-project-detail", args=["trackpulse"])

    def setUp(self):
        self.client.force_authenticate(self.admin)

    def test_only_the_administrator_gets_in(self):
        visitor = get_user_model().objects.create_user("visitor")
        urls = [
            self.list_url,
            self.draft_url,
            reverse("admin-project-publish", args=["lawflow"]),
            reverse("admin-project-unpublish", args=["trackpulse"]),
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

    def test_a_new_project_is_a_draft_whatever_the_client_sends(self):
        response = self.client.post(
            self.list_url,
            {
                "title": "BookMark",
                "technologies": [self.kafka.pk, self.redis.pk],
                "status": "PUBLISHED",
                "published_at": "2026-01-01T00:00:00Z",
            },
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        project = Project.objects.get(slug="bookmark")
        self.assertEqual(project.status, ProjectStatus.DRAFT)
        self.assertIsNone(project.published_at)
        self.assertCountEqual(project.technologies.all(), [self.kafka, self.redis])

    def test_the_list_shows_drafts_too_and_leaves_out_the_long_texts(self):
        with self.assertNumQueries(1):
            response = self.client.get(self.list_url)

        rows = response.json()
        self.assertEqual(
            [(row["slug"], row["status"]) for row in rows],
            [("trackpulse", "PUBLISHED"), ("lawflow", "DRAFT")],
        )
        self.assertNotIn("full_description", rows[0])

    def test_a_patch_changes_only_what_it_names(self):
        self.draft.technologies.add(self.kafka)

        renamed = self.client.patch(self.draft_url, {"title": "LawFlow Portal"}).json()
        relinked = self.client.patch(
            self.draft_url, {"technologies": [self.redis.pk]}
        ).json()

        self.assertEqual(renamed["slug"], "lawflow")
        self.assertEqual(renamed["technologies"], [self.kafka.pk])
        self.assertEqual(relinked["title"], "LawFlow Portal")
        self.assertEqual(relinked["technologies"], [self.redis.pk])
        self.assertEqual(relinked["solution"], CASE_STUDY["solution"])

    def test_invalid_values_are_rejected_by_field(self):
        for field, value in (
            ("title", ""),
            ("slug", "trackpulse"),
            ("slug", "featured"),
            ("technologies", [0]),
            ("live_url", "not a link"),
        ):
            with self.subTest(field=field, value=value):
                response = self.client.patch(self.draft_url, {field: value})

                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertEqual(set(response.json()), {field})

    def test_only_a_published_project_can_be_featured(self):
        for label, method, url, data in (
            ("new", "post", self.list_url, {"title": "BookMark", "is_featured": True}),
            ("draft", "patch", self.draft_url, {"is_featured": True}),
        ):
            with self.subTest(label):
                response = getattr(self.client, method)(url, data)

                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertEqual(set(response.json()), {"is_featured"})

        response = self.client.patch(self.published_url, {"is_featured": True})

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(list(Project.objects.filter(is_featured=True)), [self.published])

    def test_a_published_project_keeps_its_required_texts(self):
        for name in CASE_STUDY:
            with self.subTest(name):
                response = self.client.patch(self.published_url, {name: "  "})

                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertEqual(set(response.json()), {name})

        # A draft may have gaps.
        response = self.client.patch(self.draft_url, {"solution": ""})
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_a_project_and_its_technologies_are_saved_together_or_not_at_all(self):
        data = {"title": "BookMark", "technologies": [self.kafka.pk]}

        for method, url in (("post", self.list_url), ("patch", self.draft_url)):
            with self.subTest(method):
                # Adding the links uses bulk_create, saving the project does not.
                with patch.object(QuerySet, "bulk_create", side_effect=DatabaseError):
                    with self.assertRaises(DatabaseError):
                        getattr(self.client, method)(url, data)

                self.assertFalse(Project.objects.filter(title="BookMark").exists())

    def test_deleting_a_project_keeps_its_skills(self):
        self.published.technologies.add(self.kafka)

        response = self.client.delete(self.published_url)

        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(list(Project.objects.all()), [self.draft])
        self.assertTrue(Skill.objects.filter(pk=self.kafka.pk).exists())


class PublishingApiTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = get_user_model().objects.create_superuser("owner")
        cls.project = create_draft("TrackPulse")
        cls.admin_url = reverse("admin-project-detail", args=["trackpulse"])
        cls.publish_url = reverse("admin-project-publish", args=["trackpulse"])
        cls.unpublish_url = reverse("admin-project-unpublish", args=["trackpulse"])
        cls.public_url = reverse("project-detail", args=["trackpulse"])

    def setUp(self):
        self.client.force_authenticate(self.admin)

    def test_publishing_opens_the_project_to_visitors(self):
        before = self.client.get(self.public_url)

        response = self.client.post(self.publish_url)

        self.assertEqual(before.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json()["status"], "PUBLISHED")
        self.assertIsNotNone(response.json()["published_at"])
        self.assertEqual(self.client.get(self.public_url).status_code, status.HTTP_200_OK)

    def test_an_incomplete_project_stays_a_draft(self):
        empty = Project.objects.create(title="BookMark", full_description="  ")

        response = self.client.post(reverse("admin-project-publish", args=[empty.slug]))

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(set(response.json()), set(CASE_STUDY))
        empty.refresh_from_db()
        self.assertEqual(empty.status, ProjectStatus.DRAFT)
        self.assertIsNone(empty.published_at)

    def test_a_broken_link_stops_publishing(self):
        # The API and Django admin refuse such a link. update() skips their checks.
        Project.objects.filter(pk=self.project.pk).update(github_url="not a link")

        response = self.client.post(self.publish_url)

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(set(response.json()), {"github_url"})
        self.project.refresh_from_db()
        self.assertEqual(self.project.status, ProjectStatus.DRAFT)

    def test_unpublishing_hides_the_project_and_keeps_its_content(self):
        self.client.post(self.publish_url)
        self.client.patch(self.admin_url, {"is_featured": True})

        response = self.client.post(self.unpublish_url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        project = response.json()
        self.assertEqual(project["status"], "DRAFT")
        self.assertFalse(project["is_featured"])
        self.assertIsNone(project["published_at"])
        self.assertEqual({name: project[name] for name in CASE_STUDY}, CASE_STUDY)
        self.assertEqual(
            self.client.get(self.public_url).status_code, status.HTTP_404_NOT_FOUND
        )
        for name in ("project-list", "project-featured"):
            with self.subTest(name):
                self.assertEqual(self.client.get(reverse(name)).json(), [])

    def test_repeating_an_action_changes_nothing(self):
        for url in (self.publish_url, self.unpublish_url):
            with self.subTest(url):
                first = self.client.post(url)
                second = self.client.post(url)

                self.assertEqual(second.status_code, status.HTTP_200_OK)
                # The same dates too, updated_at included.
                self.assertEqual(second.json(), first.json())


class OverlappingRequestsTests(APITransactionTestCase):
    """Runs in real transactions. A TestCase would put both requests into one."""

    def test_saving_an_edit_does_not_undo_an_unpublish(self):
        owner = get_user_model().objects.create_superuser("owner")
        self.client.force_authenticate(owner)
        create_draft("TrackPulse")
        self.client.post(reverse("admin-project-publish", args=["trackpulse"]))

        def unpublish():
            try:
                client = APIClient()
                client.force_authenticate(owner)
                return client.post(reverse("admin-project-unpublish", args=["trackpulse"]))
            finally:
                connections.close_all()

        started = []
        original_validate = ProjectSerializer.validate

        def validate_slowly(serializer, attrs):
            # The edit has read the project and has not saved it yet. Without the
            # lock the unpublish finishes right here, and the edit then undoes it.
            started.append(pool.submit(unpublish))
            wait(started, timeout=0.5)
            return original_validate(serializer, attrs)

        with ThreadPoolExecutor(max_workers=1) as pool:
            with patch.object(ProjectSerializer, "validate", validate_slowly):
                edited = self.client.patch(
                    reverse("admin-project-detail", args=["trackpulse"]),
                    {"solution": "A new text."},
                )
            unpublished = started[0].result(timeout=10)

        self.assertEqual(edited.status_code, status.HTTP_200_OK)
        self.assertEqual(unpublished.status_code, status.HTTP_200_OK)
        project = Project.objects.get()
        self.assertEqual(project.solution, "A new text.")
        self.assertEqual(project.status, ProjectStatus.DRAFT)
