from datetime import timedelta
from io import BytesIO
from unittest.mock import patch

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import DatabaseError, IntegrityError, transaction
from django.db.models import ProtectedError, QuerySet
from django.db.models.signals import post_save
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone
from PIL import Image
from rest_framework import status
from rest_framework.test import APIClient, APITestCase, APITransactionTestCase

from apps.skills.models import Skill, SkillCategory
from common.testing import (
    expect_crash,
    make_upload,
    run_during_edit,
    stored_names,
    use_memory_storage,
)

from .models import Project, ProjectImage, ProjectSkill, ProjectStatus
from .serializers import ProjectImageSerializer, ProjectSerializer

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
        titles = ["BugNova", "BugNova", "BugNova!", "Featured", "New"]

        slugs = [Project.objects.create(title=title).slug for title in titles]

        self.assertEqual(slugs, ["bugnova", "bugnova-2", "bugnova-3", "featured-2", "new-2"])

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
        for slug in ("featured", "new"):
            with self.subTest(slug), self.assertRaisesMessage(ValidationError, "is reserved"):
                Project(title="Any title", slug=slug).full_clean()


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
        for project in Project.objects.all():
            for alt_text in ("First", "Second"):
                ProjectImage.objects.create(
                    project=project, image="projects/a.webp", alt_text=alt_text
                )

        # Four queries however many projects and screenshots there are: the count,
        # the page, the technologies and the screenshots.
        with self.assertNumQueries(4):
            response = self.client.get(reverse("project-list"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        page = response.json()
        self.assertEqual((page["count"], page["next"], page["previous"]), (2, None, None))
        cards = page["results"]
        self.assertEqual([card["slug"] for card in cards], ["bugnova", "trackpulse"])
        self.assertIsNotNone(cards[1].pop("published_at"))
        cover_url = reverse(
            "project-image", args=["trackpulse", self.trackpulse.images.first().pk]
        )
        self.assertEqual(
            cards[1],
            {
                "title": "TrackPulse",
                "slug": "trackpulse",
                "short_description": CASE_STUDY["short_description"],
                "cover_image": {
                    "url": f"http://testserver{cover_url}",
                    "caption": "",
                    "alt_text": "First",
                },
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
        # A project without screenshots is complete too.
        self.assertIsNone(case_study["cover_image"])
        self.assertEqual(case_study["images"], [])
        self.assertEqual(
            set(case_study) - set(CASE_STUDY),
            {
                "title",
                "slug",
                "cover_image",
                "images",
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


class ProjectListOptionsTests(APITestCase):
    """Pages, search, order and the featured filter of the public list."""

    @classmethod
    def setUpTestData(cls):
        cls.url = reverse("project-list")
        kafka, connect, django = (
            create_skill(name) for name in ("Kafka", "Kafka Connect", "Django")
        )
        # The display order differs from the order of the ids and of the titles.
        cls.trackpulse = create_published("TrackPulse", display_order=1, is_featured=True)
        cls.trackpulse.technologies.add(kafka, connect, django)
        cls.bugnova = create_published(
            "BugNova", display_order=3, short_description="Bug triage with release gates."
        )
        cls.bugnova.technologies.add(django)
        cls.bookmark = create_published("BookMark", display_order=2)
        # A draft that would match every search and every filter below.
        cls.draft = create_draft("LawFlow", short_description="Bug triage, Kafka, Django.")
        cls.draft.technologies.add(kafka, django)

    def slugs(self, **parameters):
        response = self.client.get(self.url, parameters)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.content)
        return [card["slug"] for card in response.json()["results"]]

    def test_the_list_comes_in_pages(self):
        first = self.client.get(self.url, {"page_size": 2}).json()
        second = self.client.get(self.url, {"page_size": 2, "page": 2}).json()

        self.assertEqual(first["count"], 3)
        self.assertEqual(
            [card["slug"] for card in first["results"]], ["trackpulse", "bookmark"]
        )
        self.assertEqual(first["next"], f"http://testserver{self.url}?page=2&page_size=2")
        self.assertIsNone(first["previous"])
        self.assertEqual([card["slug"] for card in second["results"]], ["bugnova"])
        self.assertIsNone(second["next"])
        self.assertEqual(second["previous"], f"http://testserver{self.url}?page_size=2")

    def test_a_page_that_does_not_exist_is_a_404(self):
        for page in ("3", "0", "-1", "abc", "\x00"):
            with self.subTest(page=page):
                response = self.client.get(self.url, {"page": page, "page_size": 2})

                self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
                self.assertEqual(response.json(), {"detail": "Invalid page."})

    def test_a_page_holds_ten_projects_and_fifty_at_most(self):
        Project.objects.bulk_create(
            Project(
                title=f"Project {number}",
                slug=f"project-{number}",
                status=ProjectStatus.PUBLISHED,
                published_at=timezone.now(),
            )
            for number in range(60)
        )

        sizes = {
            asked: len(self.client.get(self.url, {"page_size": asked}).json()["results"])
            for asked in ("", "25", "1000", "0", "-5", "abc")
        }

        # A size that makes no sense is ignored, and one that is too large is cut.
        self.assertEqual(
            sizes, {"": 10, "25": 25, "1000": 50, "0": 10, "-5": 10, "abc": 10}
        )

    def test_a_search_looks_in_the_texts_and_the_technologies(self):
        # Once, although two of its technologies match.
        self.assertEqual(self.slugs(search="kafka"), ["trackpulse"])
        self.assertEqual(self.slugs(search="DJANGO"), ["trackpulse", "bugnova"])
        # Every word has to be found, each of them anywhere.
        self.assertEqual(self.slugs(search="triage django"), ["bugnova"])
        self.assertEqual(self.slugs(search="triage kafka"), [])
        # Two technologies may hold the two words. DRF's own filter would look
        # for one technology with both words in its name.
        with self.assertNumQueries(4):
            self.assertEqual(self.slugs(search="connect django"), ["trackpulse"])
        self.assertEqual(self.slugs(search=""), ["trackpulse", "bookmark", "bugnova"])

    def test_a_search_reads_the_whole_case_study(self):
        texts = [
            "title",
            "short_description",
            "full_description",
            "problem_statement",
            "solution",
            "architecture",
            "key_features",
            "technical_challenges",
            "personal_contributions",
        ]
        words = {text: f"It has word{number} in it." for number, text in enumerate(texts)}
        Project.objects.filter(pk=self.bookmark.pk).update(**words)

        for number, text in enumerate(texts):
            with self.subTest(text):
                self.assertEqual(self.slugs(search=f"WORD{number}"), ["bookmark"])

    def test_only_blanks_commas_and_quotation_marks_separate_the_words(self):
        Project.objects.filter(pk=self.bookmark.pk).update(
            solution="The user's links and Django's admin, on Node.js."
        )

        for text in (
            "user's django's",
            "links,node.js",
            '"node.js links"',
            " ,links, ,",
        ):
            with self.subTest(text):
                self.assertEqual(self.slugs(search=text), ["bookmark"])

    def test_a_search_uses_its_first_eight_words(self):
        seven, eight = (" ".join(["kafka"] * count) for count in (7, 8))

        self.assertEqual(self.slugs(search=f"{seven} zzz"), [])
        # Anyone may search, and each word costs a condition per text.
        self.assertEqual(self.slugs(search=f"{eight} zzz"), ["trackpulse"])

    def test_a_search_text_that_makes_no_sense_is_refused_without_a_query(self):
        for text, error in (
            ("kaf\x00ka", "Null characters are not allowed."),
            ("k" * 101, "Ensure this field has no more than 100 characters."),
        ):
            with self.subTest(error), self.assertNumQueries(0):
                response = self.client.get(self.url, {"search": text})

                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertEqual(response.json(), {"search": [error]})
        self.assertEqual(self.slugs(search="k" * 100), [])

    def test_the_order_can_be_one_of_three_fields(self):
        usual = ["trackpulse", "bookmark", "bugnova"]
        for project, days in ((self.bookmark, 3), (self.trackpulse, 2), (self.bugnova, 1)):
            Project.objects.filter(pk=project.pk).update(
                published_at=timezone.now() - timedelta(days=days)
            )

        self.assertEqual(
            self.slugs(ordering="-published_at"), ["bugnova", "trackpulse", "bookmark"]
        )
        self.assertEqual(self.slugs(ordering="title"), ["bookmark", "bugnova", "trackpulse"])
        self.assertEqual(self.slugs(ordering="-display_order"), usual[::-1])
        # Any other field is ignored, and so is nonsense. The first four would
        # change the order.
        for field in ("id", "-slug", "created_at", "status", "-", "\x00", "title__evil"):
            with self.subTest(field=field):
                self.assertEqual(self.slugs(ordering=field), usual)

    def test_equal_values_keep_one_order_from_page_to_page(self):
        Project.objects.update(display_order=5)

        pages = [
            self.slugs(ordering="display_order", page_size=1, page=page)
            for page in (1, 2, 3)
        ]

        # The newest first among equals, because the id decides.
        self.assertEqual(pages, [["bookmark"], ["bugnova"], ["trackpulse"]])
        # Unless the visitor names a second field.
        self.assertEqual(
            self.slugs(ordering="display_order,-title"), ["trackpulse", "bugnova", "bookmark"]
        )

    def test_featured_projects_can_be_picked_or_left_out(self):
        everything = ["trackpulse", "bookmark", "bugnova"]

        for value in ("true", "True", "1"):
            with self.subTest(value):
                self.assertEqual(self.slugs(featured=value), ["trackpulse"])
        for value in ("false", "False", "0"):
            with self.subTest(value):
                self.assertEqual(self.slugs(featured=value), ["bookmark", "bugnova"])
        # django-filter ignores a value it cannot read. It refuses none.
        for value in ("yes", "2", ""):
            with self.subTest(value):
                self.assertEqual(self.slugs(featured=value), everything)

    def test_the_options_work_together(self):
        page = self.client.get(
            self.url,
            {"search": "django", "featured": "false", "ordering": "-title", "page_size": 1},
        ).json()

        self.assertEqual(page["count"], 1)
        self.assertEqual([card["slug"] for card in page["results"]], ["bugnova"])
        # A search keeps the order that was asked for. TrackPulse would be first.
        self.assertEqual(
            self.slugs(search="django", ordering="title"), ["bugnova", "trackpulse"]
        )

    def test_no_parameter_shows_a_draft(self):
        for parameters in (
            {"search": "lawflow"},
            {"search": "triage kafka"},
            {"featured": "false"},
            {"status": "DRAFT"},
            {"is_featured": "false"},
            {"status__in": "DRAFT,PUBLISHED"},
            {"ordering": "status"},
            {"page_size": "50"},
        ):
            with self.subTest(parameters):
                self.assertNotIn("lawflow", self.slugs(**parameters))

    def test_the_parameters_are_for_the_list_only(self):
        parameters = {"search": "zzz", "featured": "false", "page": 9, "ordering": "x"}

        case_study = self.client.get(
            reverse("project-detail", args=["trackpulse"]), parameters
        )
        featured = self.client.get(reverse("project-featured"), parameters)

        self.assertEqual(case_study.status_code, status.HTTP_200_OK)
        # The cards for the homepage stay a plain list.
        self.assertEqual([card["slug"] for card in featured.json()], ["trackpulse"])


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
            reverse("admin-project-image-upload", args=["lawflow"]),
            reverse("admin-project-image", args=["lawflow", 1]),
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
        # One query for the count and one for the page.
        with self.assertNumQueries(2):
            response = self.client.get(self.list_url)

        self.assertEqual(response.json()["count"], 2)
        rows = response.json()["results"]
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
                    with expect_crash(self, DatabaseError):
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
        self.assertEqual(self.client.get(reverse("project-list")).json()["results"], [])
        self.assertEqual(self.client.get(reverse("project-featured")).json(), [])

    def test_repeating_an_action_changes_nothing(self):
        for url in (self.publish_url, self.unpublish_url):
            with self.subTest(url):
                first = self.client.post(url)
                second = self.client.post(url)

                self.assertEqual(second.status_code, status.HTTP_200_OK)
                # The same dates too, updated_at included.
                self.assertEqual(second.json(), first.json())


@use_memory_storage
class ScreenshotTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = get_user_model().objects.create_superuser("owner")
        cls.project = create_draft("TrackPulse")
        cls.upload_url = reverse("admin-project-image-upload", args=["trackpulse"])

    def setUp(self):
        self.client.force_authenticate(self.admin)
        # The storage outlives a test, unlike the rows.
        self.files_before = stored_names("projects")

    def new_files(self):
        return stored_names("projects") - self.files_before

    def upload(self, alt_text="Live map", **fields):
        return self.client.post(
            self.upload_url,
            {"image": make_upload(), "alt_text": alt_text, **fields},
            format="multipart",
        )

    def public_url(self, image, slug="trackpulse"):
        return reverse("project-image", args=[slug, image.pk])

    def test_an_upload_is_stored_and_listed_with_the_project(self):
        response = self.upload(caption="A rider on the way")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        image = ProjectImage.objects.get()
        admin_url = reverse("admin-project-image", args=["trackpulse", image.pk])
        expected = {
            "id": image.pk,
            "url": f"http://testserver{admin_url}",
            "caption": "A rider on the way",
            "alt_text": "Live map",
            "display_order": 0,
        }
        self.assertEqual(response.json(), expected)
        self.assertEqual(self.new_files(), {image.image.name})
        project = self.client.get(reverse("admin-project-detail", args=["trackpulse"]))
        self.assertEqual(project.json()["images"], [expected])

    def test_an_image_may_be_larger_than_the_limit_for_json(self):
        content = BytesIO()
        Image.effect_noise((700, 700), 100).save(content, "PNG")
        self.assertGreater(content.tell(), settings.DATA_UPLOAD_MAX_MEMORY_SIZE)

        response = self.upload(image=SimpleUploadedFile("map.png", content.getvalue()))

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_visitors_see_a_screenshot_only_while_its_project_is_published(self):
        self.upload()
        url = self.public_url(ProjectImage.objects.get())
        visitor = APIClient()

        draft = visitor.get(url)
        unknown = visitor.get(reverse("project-image", args=["trackpulse", 0]))
        self.client.post(reverse("admin-project-publish", args=["trackpulse"]))
        published = visitor.get(
            url, HTTP_ACCEPT="image/webp", HTTP_AUTHORIZATION="Bearer expired"
        )
        self.client.post(reverse("admin-project-unpublish", args=["trackpulse"]))
        hidden_again = visitor.get(url)

        self.assertEqual(draft.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(draft.json(), unknown.json())
        self.assertEqual(published.status_code, status.HTTP_200_OK)
        self.assertEqual(published.headers["Content-Type"], "image/webp")
        self.assertEqual(published.getvalue()[8:12], b"WEBP")
        self.assertEqual(hidden_again.status_code, status.HTTP_404_NOT_FOUND)

    def test_a_browser_downloads_a_screenshot_once_and_loses_it_with_the_project(self):
        admin_url = self.upload().json()["url"]
        self.client.post(reverse("admin-project-publish", args=["trackpulse"]))
        url = self.public_url(ProjectImage.objects.get())
        visitor = APIClient()

        first = visitor.get(url)
        with self.assertNumQueries(1):
            again = visitor.get(url, HTTP_IF_NONE_MATCH=first["ETag"])
        own_copy = self.client.get(admin_url)
        self.client.post(reverse("admin-project-unpublish", args=["trackpulse"]))
        hidden = visitor.get(url, HTTP_IF_NONE_MATCH=first["ETag"])

        self.assertEqual(first["Cache-Control"], "no-cache")
        self.assertEqual(again.status_code, status.HTTP_304_NOT_MODIFIED)
        self.assertEqual(again.content, b"")
        # Only the administrator's own browser may keep the picture of a draft.
        self.assertEqual(own_copy["Cache-Control"], "private, no-cache")
        # The copy in a visitor's browser is no way back in.
        self.assertEqual(hidden.status_code, status.HTTP_404_NOT_FOUND)

    def test_the_administrator_sees_the_screenshot_of_a_draft(self):
        url = self.upload().json()["url"]

        response = self.client.get(url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.getvalue()[8:12], b"WEBP")

    def test_a_screenshot_is_found_only_under_its_own_project(self):
        create_published("BugNova")
        self.upload()
        self.client.post(reverse("admin-project-publish", args=["trackpulse"]))
        image = ProjectImage.objects.get()
        wrong_url = reverse("admin-project-image", args=["bugnova", image.pk])

        for response in (
            self.client.get(self.public_url(image, slug="bugnova")),
            self.client.get(wrong_url),
            self.client.patch(wrong_url, {"caption": "New"}),
            self.client.delete(wrong_url),
        ):
            self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

        self.assertTrue(ProjectImage.objects.filter(pk=image.pk, caption="").exists())

    def test_the_first_screenshot_is_the_cover(self):
        self.upload("Map")
        self.upload("Dashboard")
        self.client.post(reverse("admin-project-publish", args=["trackpulse"]))
        url = reverse("project-detail", args=["trackpulse"])

        before = self.client.get(url).json()
        self.client.patch(
            reverse("admin-project-image", args=["trackpulse", ProjectImage.objects.first().pk]),
            {"display_order": 1},
        )
        after = self.client.get(url).json()

        self.assertEqual([i["alt_text"] for i in before["images"]], ["Map", "Dashboard"])
        self.assertEqual(before["cover_image"], before["images"][0])
        self.assertEqual([i["alt_text"] for i in after["images"]], ["Dashboard", "Map"])
        self.assertEqual(after["cover_image"], after["images"][0])

    def test_an_edit_changes_the_texts_and_never_the_image(self):
        url = self.upload().json()["url"]
        files = self.new_files()

        edited = self.client.patch(url, {"caption": "New"})
        without_alt_text = self.client.patch(url, {"alt_text": ""})
        new_image = self.client.patch(url, {"image": make_upload()}, format="multipart")
        put = self.client.put(url, {"caption": "New", "alt_text": "New"})

        self.assertEqual(edited.status_code, status.HTTP_200_OK)
        self.assertEqual(edited.json()["caption"], "New")
        self.assertEqual(without_alt_text.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(new_image.status_code, status.HTTP_415_UNSUPPORTED_MEDIA_TYPE)
        self.assertEqual(put.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
        self.assertEqual(self.new_files(), files)

    def test_a_wrong_upload_stores_nothing(self):
        text = SimpleUploadedFile("map.png", b"not an image", "image/png")

        no_image = self.upload(image=text)
        no_alt_text = self.upload(alt_text="")
        as_json = self.client.post(self.upload_url, {"alt_text": "Live map"})
        no_project = self.client.post(
            reverse("admin-project-image-upload", args=["no-such-project"]),
            {"image": make_upload(), "alt_text": "Live map"},
            format="multipart",
        )

        self.assertEqual(no_image.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(set(no_image.json()), {"image"})
        self.assertEqual(no_alt_text.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(set(no_alt_text.json()), {"alt_text"})
        self.assertEqual(as_json.status_code, status.HTTP_415_UNSUPPORTED_MEDIA_TYPE)
        self.assertEqual(no_project.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.new_files(), set())

    def test_a_failed_save_leaves_neither_a_row_nor_a_file(self):
        # By then the file is stored and the row is written, but not committed.
        with patch.object(post_save, "send", side_effect=DatabaseError):
            with expect_crash(self, DatabaseError):
                self.upload()

        self.assertFalse(ProjectImage.objects.exists())
        self.assertEqual(self.new_files(), set())

    def test_a_deleted_screenshot_takes_only_its_own_file_along(self):
        self.upload("Map")
        self.upload("Dashboard")
        first, second = ProjectImage.objects.all()

        with self.captureOnCommitCallbacks(execute=True):
            response = self.client.delete(
                reverse("admin-project-image", args=["trackpulse", first.pk])
            )

        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(list(ProjectImage.objects.all()), [second])
        self.assertEqual(self.new_files(), {second.image.name})

    def test_the_files_go_away_with_the_project(self):
        project_url = reverse("admin-project-detail", args=["trackpulse"])
        for label, delete in (
            ("API", lambda: self.client.delete(project_url)),
            # What the list page of Django admin does.
            ("bulk", lambda: Project.objects.all().delete()),
        ):
            with self.subTest(label):
                Project.objects.get_or_create(slug="trackpulse", defaults={"title": "New"})
                self.upload()
                self.assertEqual(len(self.new_files()), 1)

                with self.captureOnCommitCallbacks(execute=True):
                    delete()

                self.assertEqual(self.new_files(), set())


@use_memory_storage
class OverlappingRequestsTests(APITransactionTestCase):
    """Runs in real transactions. A TestCase would put both requests into one."""

    def setUp(self):
        owner = get_user_model().objects.create_superuser("owner")
        self.second_client = APIClient()
        for client in (self.client, self.second_client):
            client.force_authenticate(owner)
        create_draft("TrackPulse")

    def test_saving_an_edit_does_not_undo_an_unpublish(self):
        self.client.post(reverse("admin-project-publish", args=["trackpulse"]))

        edited, unpublished = run_during_edit(
            ProjectSerializer,
            edit=lambda: self.client.patch(
                reverse("admin-project-detail", args=["trackpulse"]),
                {"solution": "A new text."},
            ),
            other=lambda: self.second_client.post(
                reverse("admin-project-unpublish", args=["trackpulse"])
            ),
        )

        self.assertEqual(edited.status_code, status.HTTP_200_OK)
        self.assertEqual(unpublished.status_code, status.HTTP_200_OK)
        project = Project.objects.get()
        self.assertEqual(project.solution, "A new text.")
        self.assertEqual(project.status, ProjectStatus.DRAFT)

    def test_saving_an_edit_does_not_bring_back_a_deleted_screenshot(self):
        url = self.client.post(
            reverse("admin-project-image-upload", args=["trackpulse"]),
            {"image": make_upload(), "alt_text": "Live map"},
            format="multipart",
        ).json()["url"]

        edited, deleted = run_during_edit(
            ProjectImageSerializer,
            edit=lambda: self.client.patch(url, {"caption": "New"}),
            other=lambda: self.second_client.delete(url),
        )

        self.assertEqual(edited.status_code, status.HTTP_200_OK)
        self.assertEqual(deleted.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(ProjectImage.objects.exists())
        self.assertEqual(stored_names("projects"), set())
