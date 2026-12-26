"""The API as a whole: its documentation, and the story of the specification."""
import re
from copy import deepcopy
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import override_settings
from django.test.utils import override_script_prefix
from django.utils.translation import trans_real
from drf_spectacular.generators import SchemaGenerator
from jsonschema import Draft202012Validator, FormatChecker
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework.throttling import SimpleRateThrottle

from apps.profile.models import Profile
from apps.skills.models import SkillCategory

from .testing import make_upload, use_memory_storage
from .tests import PUBLIC_URL_NAMES, api_addresses

LOGIN = {"username": "owner", "password": "a-long-test-password"}
EDUCATION = {
    "institution": "GIFT University",
    "degree": "BS",
    "field_of_study": "Computer Science",
    "start_year": 2022,
    "end_year": 2026,
}
CASE_STUDY = {
    "title": "TrackPulse",
    "short_description": "Live delivery tracking.",
    "full_description": "Riders, deliveries and a live map.",
    "problem_statement": "Dispatchers could not see where their riders were.",
    "solution": "Riders send their position and the map shows it.",
    "architecture": "Kafka carries the positions, and PostgreSQL keeps them.",
    "personal_contributions": "The whole backend.",
}
MESSAGE = {
    "name": "Recruiter",
    "email": "recruiter@example.com",
    "subject": "Backend role",
    "message": "Are you available for an interview?",
}


# jsonschema knows what an email address is, but checks a URL only with another package.
formats = FormatChecker()
formats.checks("uri")(lambda value: not isinstance(value, str) or "://" in value)


def build_schema():
    return SchemaGenerator().get_schema(request=None, public=True)


class DocumentationTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.paths = build_schema()["paths"]

    def test_anyone_may_read_it_also_with_an_expired_token(self):
        schema = self.client.get("/api/schema/", HTTP_AUTHORIZATION="Bearer expired")
        self.assertEqual(schema.status_code, status.HTTP_200_OK)
        self.assertEqual(schema.json()["openapi"], "3.1.0")

        for path, script in (
            ("/api/docs/", "drf_spectacular_sidecar/swagger-ui-dist/swagger-ui-bundle.js"),
            ("/api/redoc/", "drf_spectacular_sidecar/redoc/bundles/redoc.standalone.js"),
        ):
            with self.subTest(path):
                page = self.client.get(path, HTTP_AUTHORIZATION="Bearer expired")

                self.assertEqual(page.status_code, status.HTTP_200_OK)
                self.assertContains(page, script)
                self.assertContains(page, "/api/schema/")
                # The page shares its address with Django admin, so no foreign script.
                self.assertNotRegex(page.content.decode(), r'src="(https?:)?//')

    def test_it_takes_nothing_from_the_address(self):
        for version in ("%0A", "x%22; filename=%22evil.bat"):
            with self.subTest(version):
                schema = self.client.get(f"/api/schema/?version={version}")
                self.assertEqual(schema.status_code, status.HTTP_200_OK)
                self.assertNotIn("evil", schema["Content-Disposition"])

        # A language would stay in memory, and there are a hundred of them.
        self.client.get("/api/schema/?lang=de")
        self.assertNotIn("de", trans_real._translations)

    @patch.dict(SimpleRateThrottle.THROTTLE_RATES, {"docs": "2/hour"})
    def test_one_address_cannot_keep_the_server_busy_with_it(self):
        answers = [self.client.get("/api/schema/").status_code for _ in range(3)]
        elsewhere = self.client.get("/api/schema/", REMOTE_ADDR="203.0.113.9")

        self.assertEqual(answers, [200, 200, 429])
        self.assertEqual(elsewhere.status_code, status.HTTP_200_OK)

    def test_it_knows_the_url_prefix_of_the_host(self):
        for prefix, server in (("/", "/"), ("/portfolio/", "/portfolio")):
            with self.subTest(prefix), override_script_prefix(prefix):
                schema = self.client.get("/api/schema/").json()

                self.assertEqual(schema["servers"], [{"url": server}])

    def test_every_endpoint_is_in_it_with_a_heading_and_a_group(self):
        documented = {re.sub(r"\{\w+\}", "1", path) for path in self.paths}
        existing = {path for _name, path in api_addresses()}
        self.assertEqual(
            existing - documented, {"/api/schema/", "/api/docs/", "/api/redoc/"}
        )

        names = []
        for path, operations in self.paths.items():
            for method, operation in operations.items():
                with self.subTest(path=path, method=method):
                    self.assertTrue(operation.get("summary"))
                    self.assertEqual(len(operation["tags"]), 1)
                    names.append(operation["operationId"])
        self.assertEqual(len(names), len(set(names)))

    def test_it_says_what_a_request_takes(self):
        admin = "/api/v1/admin"
        for action in (
            "projects/{slug}/publish",
            "projects/{slug}/unpublish",
            "messages/{id}/mark-read",
            "messages/{id}/archive",
            "messages/{id}/unarchive",
        ):
            with self.subTest(action):
                self.assertNotIn("requestBody", self.paths[f"{admin}/{action}/"]["post"])
        for path, method in (("profile/photo", "put"), ("projects/{slug}/images", "post")):
            with self.subTest(path):
                body = self.paths[f"{admin}/{path}/"][method]["requestBody"]["content"]
                self.assertEqual(list(body), ["multipart/form-data"])
        parameters = self.paths["/api/v1/projects/"]["get"]["parameters"]
        self.assertEqual(
            {parameter["name"] for parameter in parameters},
            {"search", "ordering", "featured", "page", "page_size"},
        )
        self.assertNotIn("parameters", self.paths["/api/v1/projects/featured/"]["get"])

    def test_it_says_which_endpoints_need_a_token(self):
        public = {path for name, path in api_addresses() if name in PUBLIC_URL_NAMES}

        for path, operations in self.paths.items():
            for method, operation in operations.items():
                with self.subTest(path=path, method=method):
                    needs_a_token = {"jwtAuth": []} in operation.get("security", [])

                    self.assertEqual(
                        needs_a_token, re.sub(r"\{\w+\}", "1", path) not in public
                    )
                    self.assertEqual(needs_a_token, "403" in operation["responses"])


# Password hashing is slow on purpose, so a fast hasher keeps the logins quick.
@override_settings(PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"])
@use_memory_storage
class WholeApiTests(APITestCase):
    """Real requests to every endpoint. Each answer is compared with the documentation."""

    @classmethod
    def setUpTestData(cls):
        cls.owner = get_user_model().objects.create_superuser(**LOGIN)
        cls.schema = build_schema()
        # A field that is not documented is a mistake too. Only an error may say more.
        cls.components = deepcopy(cls.schema["components"])
        for name, component in cls.components["schemas"].items():
            if "properties" in component and name != "Detail":
                component["additionalProperties"] = False

    def setUp(self):
        self.called = set()

    def call(self, method, path, expected, data=None, **extra):
        """Send a request, and check it and the answer against the documentation."""
        response = getattr(self.client, method)(path, data, **extra)
        self.assertEqual(response.status_code, expected, getattr(response, "data", ""))

        # "/projects/featured/" comes before "/projects/{slug}/".
        templates = sorted(self.schema["paths"], key=lambda template: template.count("{"))
        template = next(
            t for t in templates if re.fullmatch(re.sub(r"\{\w+\}", "[^/]+", t), path)
        )
        self.called.add((method, template))
        operation = self.schema["paths"][template][method]
        answers = operation["responses"]
        self.assertIn(str(expected), answers, f"{method} {path} does not document this status.")
        body = operation.get("requestBody", {"content": {}})["content"].get("application/json")
        if body and expected < 300:
            self.compare(data, body["schema"], f"body of {method} {path}")

        content = answers[str(expected)].get("content", {})
        kind = response.get("Content-Type", "")
        if kind == "application/json":
            nothing = {"schema": {"maxProperties": 0}}
            self.compare(
                response.json(), content.get(kind, nothing)["schema"], f"{method} {path}"
            )
        elif content:
            self.assertIn(kind, content)
        return response

    def compare(self, value, schema, where):
        validator = Draft202012Validator(
            {**schema, "components": self.components}, format_checker=formats
        )
        self.assertEqual([error.message for error in validator.iter_errors(value)], [], where)

    def log_in(self):
        tokens = self.call("post", "/api/v1/auth/login/", 200, LOGIN).json()
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
        return tokens

    def create_and_edit(self, path, new, change):
        """The endpoints that a ModelViewSet has. Returns the address of the new record."""
        created = self.call("post", path, 201, new).json()
        address = f"{path}{created.get('slug') or created['id']}/"
        self.call("get", path, 200)
        self.call("get", address, 200)
        self.call("put", address, 200, new)
        self.call("patch", address, 200, change)
        return address

    def test_every_endpoint_answers_the_way_it_is_documented(self):
        call, v1 = self.call, "/api/v1"
        call("get", "/api/health/", 200)
        call("get", f"{v1}/profile/", 404)
        call("get", f"{v1}/profile/photo/", 404)
        Profile.objects.create(
            owner=self.owner,
            full_name="Owner",
            professional_title="Backend Engineer",
            email="owner@example.com",
        )
        tokens = self.log_in()
        call("get", f"{v1}/auth/me/", 200)

        call("get", f"{v1}/admin/profile/", 200)
        call("patch", f"{v1}/admin/profile/", 200, {"location": "Gujranwala"})
        photo = {"photo": make_upload()}
        call("put", f"{v1}/admin/profile/photo/", 200, photo, format="multipart")
        call("get", f"{v1}/profile/", 200)
        call("get", f"{v1}/profile/photo/", 200)
        call("delete", f"{v1}/admin/profile/photo/", 204)

        education = self.create_and_edit(
            f"{v1}/admin/education/", EDUCATION, {"cgpa": "3.50", "cgpa_scale": "4.00"}
        )
        call("get", f"{v1}/education/", 200)
        category = self.create_and_edit(
            f"{v1}/admin/skill-categories/", {"name": "Backend"}, {"display_order": 1}
        )
        category_id = int(category.split("/")[-2])
        skill = self.create_and_edit(
            f"{v1}/admin/skills/", {"name": "Kafka", "category": category_id}, {"description": "x"}
        )
        call("get", f"{v1}/skills/", 200)
        call("delete", category, 409)

        project = self.create_and_edit(
            f"{v1}/admin/projects/",
            {**CASE_STUDY, "technologies": [int(skill.split("/")[-2])]},
            {"github_url": "https://github.com/owner/trackpulse"},
        )
        call("delete", skill, 409)
        call("post", f"{project}publish/", 200)
        call("patch", project, 200, {"is_featured": True})
        # Without a screenshot, the card has no cover.
        call("get", f"{v1}/projects/", 200)
        upload = {"image": make_upload(), "alt_text": "The live map"}
        shot = call("post", f"{project}images/", 201, upload, format="multipart").json()
        image = f"{project}images/{shot['id']}/"
        call("get", image, 200)
        call("patch", image, 200, {"caption": "Every rider on one map."})
        call("get", f"{v1}/projects/", 200, {"search": "kafka", "ordering": "title"})
        call("get", f"{v1}/projects/", 400, {"search": "k" * 101})
        call("get", f"{v1}/projects/", 404, {"page": 9})
        call("get", f"{v1}/projects/featured/", 200)
        card = call("get", f"{v1}/projects/trackpulse/", 200).json()
        public_image = card["images"][0]["url"].removeprefix("http://testserver")
        etag = call("get", public_image, 200)["ETag"]
        call("get", public_image, 304, HTTP_IF_NONE_MATCH=etag)

        call("post", f"{v1}/contact/", 201, MESSAGE)
        call("post", f"{v1}/contact/", 400, {**MESSAGE, "email": "no address"})
        call("post", f"{v1}/contact/", 413, {**MESSAGE, "message": "m" * 300_000})
        with patch.dict(SimpleRateThrottle.THROTTLE_RATES, {"contact": "1/day", "login": "1/day"}):
            call("post", f"{v1}/contact/", 429, MESSAGE)
            call("post", f"{v1}/auth/login/", 429, LOGIN)
        inbox = call("get", f"{v1}/admin/messages/", 200, {"status": "NEW"}).json()
        message = f"{v1}/admin/messages/{inbox['results'][0]['id']}/"
        call("get", message, 200)
        call("post", f"{message}mark-read/", 200)
        call("post", f"{message}archive/", 200)
        call("post", f"{message}unarchive/", 200)
        call("get", f"{v1}/admin/messages/", 400, {"status": "SPAM"})

        call("post", f"{project}unpublish/", 200)
        call("patch", project, 200, {"solution": ""})
        call("post", f"{project}publish/", 400)
        for address in (image, project, skill, category, education):
            call("delete", address, 204)
            call("delete", address, 404)

        self.client.credentials()
        call("get", f"{v1}/admin/projects/", 401)
        self.client.force_authenticate(get_user_model().objects.create_user("visitor"))
        call("get", f"{v1}/admin/projects/", 403)
        self.client.force_authenticate()
        newer = call("post", f"{v1}/auth/refresh/", 200, {"refresh": tokens["refresh"]}).json()
        call("post", f"{v1}/auth/refresh/", 401, {"refresh": tokens["refresh"]})
        call("post", f"{v1}/auth/logout/", 200, {"refresh": newer["refresh"]})
        call("post", f"{v1}/auth/logout/", 401, {"refresh": newer["refresh"]})

        # A new endpoint has to be called here as well.
        documented = {
            (method, path)
            for path, operations in self.schema["paths"].items()
            for method in operations
        }
        self.assertEqual(documented - self.called, set())

    def test_the_story_of_the_specification(self):
        """Section 18: from the first login to the archived message."""
        v1, recruiter = "/api/v1", APIClient()
        category = SkillCategory.objects.create(name="Backend")
        self.log_in()
        skills = [
            self.call(
                "post", f"{v1}/admin/skills/", 201, {"name": name, "category": category.pk}
            ).json()["id"]
            for name in ("Django", "PostgreSQL", "Kafka")
        ]

        # The owner writes the case study. Nobody else can see it yet.
        draft = self.call("post", f"{v1}/admin/projects/", 201, {"title": "TrackPulse"}).json()
        self.assertEqual(draft["status"], "DRAFT")
        project = f"{v1}/admin/projects/trackpulse/"
        incomplete = self.call("post", f"{project}publish/", 400).json()
        self.assertIn("problem_statement", incomplete)
        self.call("patch", project, 200, {**CASE_STUDY, "technologies": skills})
        for alt_text in ("The dispatch map", "The rider app"):
            upload = {"image": make_upload(), "alt_text": alt_text}
            self.call("post", f"{project}images/", 201, upload, format="multipart")
        self.assertEqual(recruiter.get(f"{v1}/projects/trackpulse/").status_code, 404)

        # She publishes it and puts it on the homepage.
        self.call("patch", project, 400, {"is_featured": True})
        self.assertEqual(self.call("post", f"{project}publish/", 200).json()["status"], "PUBLISHED")
        self.call("patch", project, 200, {"is_featured": True})

        # A recruiter finds it, reads it and writes to her.
        cards = recruiter.get(f"{v1}/projects/featured/").json()
        self.assertEqual([card["slug"] for card in cards], ["trackpulse"])
        self.assertEqual(cards[0]["cover_image"]["alt_text"], "The dispatch map")
        case_study = recruiter.get(f"{v1}/projects/{cards[0]['slug']}/").json()
        self.assertEqual(case_study["architecture"], CASE_STUDY["architecture"])
        self.assertEqual(
            {technology["name"] for technology in case_study["technologies"]},
            {"Django", "PostgreSQL", "Kafka"},
        )
        self.assertEqual(recruiter.get(case_study["images"][1]["url"]).status_code, 200)
        self.assertEqual(recruiter.post(f"{v1}/contact/", MESSAGE).status_code, 201)
        self.assertEqual(recruiter.get(f"{v1}/admin/messages/").status_code, 401)

        # She reads the message and puts it away.
        inbox = self.call("get", f"{v1}/admin/messages/", 200, {"status": "NEW"}).json()
        self.assertEqual(inbox["count"], 1)
        message = f"{v1}/admin/messages/{inbox['results'][0]['id']}/"
        self.assertEqual(self.call("get", message, 200).json()["message"], MESSAGE["message"])
        self.assertEqual(self.call("post", f"{message}mark-read/", 200).json()["status"], "READ")
        self.assertEqual(self.call("post", f"{message}archive/", 200).json()["status"], "ARCHIVED")
