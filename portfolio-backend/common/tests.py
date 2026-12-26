import json
from io import BytesIO
from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from django.contrib.auth import get_user_model
from django.db import OperationalError
from django.test import RequestFactory, override_settings
from django.urls import get_resolver, reverse
from PIL import ExifTags, Image, ImageCms, ImageFile
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.test import (
    APIClient,
    APIRequestFactory,
    APISimpleTestCase,
    APITestCase,
)
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenRefreshView

from .errors import server_error
from .images import ImageUploadField
from .testing import expect_crash, make_upload
from .views import HealthCheckView


class HealthCheckTests(APITestCase):
    def test_returns_200_when_the_database_answers(self):
        response = self.client.get(reverse("health-check"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json(), {"status": "ok", "database": "ok"})

    def test_returns_503_without_details_when_the_database_is_down(self):
        error = OperationalError('password authentication failed for user "portfolio_user"')

        with patch("common.views.connection.cursor", side_effect=error):
            # Our own line with the reason, and Django's line for the 503.
            with self.assertLogs("common.views", level="ERROR"):
                with self.assertLogs("django.request", level="ERROR"):
                    response = self.client.get(reverse("health-check"))

        self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.assertEqual(
            response.json(), {"status": "error", "database": "unavailable"}
        )

    def test_ignores_an_invalid_authorization_header(self):
        for header in ("Basic invalid", "Bearer expired-or-invalid"):
            with self.subTest(header=header):
                response = self.client.get(
                    reverse("health-check"), HTTP_AUTHORIZATION=header
                )

                self.assertEqual(response.status_code, status.HTTP_200_OK)


class DefaultPermissionTests(APISimpleTestCase):
    def test_a_view_without_permission_classes_rejects_visitors(self):
        class ForgotPermissionsView(APIView):
            def get(self, request):
                return Response({"private": "data"})

        response = ForgotPermissionsView.as_view()(APIRequestFactory().get("/"))

        self.assertIn(
            response.status_code,
            (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN),
        )


class ImageUploadFieldTests(APISimpleTestCase):
    def convert(self, upload, max_width=100):
        return ImageUploadField(max_width=max_width).run_validation(upload)

    def assert_refused(self, upload, code):
        with self.assertRaises(ValidationError) as raised:
            self.convert(upload)
        self.assertEqual(raised.exception.get_codes(), [code])

    def test_every_supported_format_becomes_a_webp_with_a_new_name(self):
        for image_format in ("JPEG", "PNG", "WEBP"):
            with self.subTest(image_format):
                file = self.convert(make_upload(image_format=image_format))

                self.assertRegex(file.name, r"^[0-9a-f]{32}\.webp$")
                with Image.open(file) as picture:
                    self.assertEqual(picture.format, "WEBP")

    def test_other_files_are_refused_whatever_they_are_called(self):
        png = make_upload().read()
        for label, content in (
            ("gif", make_upload(image_format="GIF").read()),
            ("svg", b'<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
            ("script", b"<script>alert(1)</script>"),
            ("cut off", png[: len(png) // 2]),
            # Pillow answers this one with a SyntaxError, and the one above with an OSError.
            ("broken metadata", make_upload(exif=b"broken").read()),
        ):
            with self.subTest(label):
                upload = SimpleUploadedFile("photo.png", content, "image/png")

                self.assert_refused(upload, "invalid_image")

    def test_the_limits_are_exact(self):
        upload = make_upload(size=(40, 30))

        with self.settings(IMAGE_MAX_BYTES=upload.size, IMAGE_MAX_PIXELS=1200):
            self.convert(upload)
        with self.settings(IMAGE_MAX_BYTES=upload.size - 1):
            self.assert_refused(upload, "too_large")
        with self.settings(IMAGE_MAX_PIXELS=1199):
            self.assert_refused(upload, "too_many_pixels")

    def test_huge_dimensions_are_refused_before_the_image_is_decoded(self):
        with self.settings(IMAGE_MAX_PIXELS=1199):
            with patch.object(ImageFile.ImageFile, "load", side_effect=MemoryError):
                self.assert_refused(make_upload(size=(40, 30)), "too_many_pixels")

        # Pillow has a limit of its own, far above ours. It means the same thing.
        with patch.object(Image, "MAX_IMAGE_PIXELS", 100):
            self.assert_refused(make_upload(size=(40, 30)), "too_many_pixels")

    def test_a_phone_photo_comes_out_upright_and_without_metadata(self):
        exif = Image.Exif()
        exif[ExifTags.Base.Orientation] = 6  # The phone was held upright.
        exif[ExifTags.Base.Make] = "SomePhone"
        exif.get_ifd(ExifTags.IFD.GPSInfo)[ExifTags.GPS.GPSLatitude] = (32.0, 9.0, 40.0)
        upload = make_upload(size=(200, 160), image_format="JPEG", exif=exif)
        self.assertIn(b"SomePhone", upload.read())

        file = self.convert(upload)

        self.assertNotIn(b"SomePhone", file.read())
        with Image.open(file) as picture:
            # Upright it is 160 wide and 200 high, and then it shrinks to the limit.
            self.assertEqual(picture.size, (100, 125))
            self.assertEqual(dict(picture.getexif()), {})

    def test_only_an_image_that_is_too_wide_shrinks(self):
        for size, expected in (
            ((200, 80), (100, 40)),
            ((100, 80), (100, 80)),
            # A screenshot of a whole page stays readable.
            ((60, 900), (60, 900)),
        ):
            with self.subTest(size=size):
                with Image.open(self.convert(make_upload(size=size))) as picture:
                    self.assertEqual(picture.size, expected)

    def test_an_image_with_a_palette_shrinks_smoothly(self):
        # Black and white columns, one pixel wide. Tools that compress a PNG give it
        # a palette, and then Pillow drops every second column instead of mixing them.
        columns = Image.frombytes("P", (200, 10), bytes([0, 1] * 1000))
        columns.putpalette([0, 0, 0, 255, 255, 255])
        content = BytesIO()
        columns.save(content, "PNG")

        file = self.convert(SimpleUploadedFile("columns.png", content.getvalue()))

        with Image.open(file) as picture:
            self.assertIn(picture.getpixel((50, 2))[0], range(100, 156))  # grey

    def test_transparency_and_the_right_colour_profile_are_kept(self):
        srgb = ImageCms.ImageCmsProfile(ImageCms.createProfile("sRGB")).tobytes()

        clear = self.convert(make_upload(mode="RGBA", color=(0, 0, 0, 0), icc_profile=srgb))
        printed = self.convert(
            make_upload(mode="CMYK", color=0, image_format="JPEG", icc_profile=srgb)
        )

        with Image.open(clear) as picture:
            self.assertEqual(picture.getpixel((0, 0))[3], 0)
            self.assertEqual(picture.info["icc_profile"], srgb)
        # The colours were converted from CMYK, so the old profile no longer fits.
        with Image.open(printed) as picture:
            self.assertNotIn("icc_profile", picture.info)


@override_settings(ALLOWED_HOSTS=["testserver"])
class ErrorResponseTests(APITestCase):
    """Under /api/ every error is a JSON object, also where no API view answers."""

    def test_an_unknown_address_under_the_api_is_a_404_like_every_other(self):
        # A server checks the CSRF token of a POST, which the usual test client
        # skips. The 404 must not turn into Django's page for a missing token.
        client = APIClient(enforce_csrf_checks=True)
        answers = set()

        # Without its last slash an address is unknown too. No redirect, which would
        # turn a POST into a GET.
        for path in ("/api/v1/nothing/", "/api/", "/api/v1/projects"):
            for method in ("get", "post", "delete"):
                with self.subTest(path=path, method=method):
                    response = getattr(client, method)(path)

                    self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
                    answers.add(response.content)
        # A real address with nothing behind it.
        for path in (
            "/api/v1/projects/no-such-project/",
            "/api/v1/projects/no-such-project/images/1/",
            "/api/v1/profile/",
        ):
            with self.subTest(path=path):
                response = client.get(path)

                self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
                answers.add(response.content)

        # Not a word more for a missing project than for a mistyped address.
        self.assertEqual(answers, {b'{"detail":"Not found."}'})

    def test_outside_the_api_django_answers_with_its_own_pages(self):
        with self.assertLogs("django.security.DisallowedHost"):
            refused = self.client.get(reverse("admin:login"), HTTP_HOST="evil.example")
        answers = {
            404: self.client.get("/nothing/"),
            400: refused,
            500: server_error(RequestFactory().get("/admin/")),
        }

        for expected, response in answers.items():
            with self.subTest(expected):
                self.assertEqual(response.status_code, expected)
                self.assertEqual(response["Content-Type"], "text/html; charset=utf-8")

    def test_the_api_is_recognised_under_the_url_prefix_of_the_host(self):
        request = RequestFactory().get("/api/health/", SCRIPT_NAME="/portfolio")

        self.assertEqual(server_error(request)["Content-Type"], "application/json")

    def test_a_body_that_is_too_large_is_refused_before_it_is_read(self):
        # The limit is 256 KB. The longest real body, a whole case study, is far below.
        too_large = json.dumps({"message": "m" * 300_000})
        large = json.dumps({"message": "m" * 200_000})

        for name in ("contact", "auth-login", "auth-refresh"):
            with self.subTest(name):
                response = self.client.post(
                    reverse(name), too_large, content_type="application/json"
                )

                self.assertEqual(
                    response.status_code, status.HTTP_413_REQUEST_ENTITY_TOO_LARGE
                )
                self.assertEqual(
                    response.json(), {"detail": "The request body is too large."}
                )
        # Below the limit the body is read, and the serializer refuses the long text.
        read = self.client.post(reverse("contact"), large, content_type="application/json")
        self.assertEqual(read.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("message", read.json())

    def test_json_that_is_nested_too_deeply_is_a_400(self):
        for name, body in (("contact", "[" * 100_000), ("auth-login", '{"a":' * 40_000)):
            with self.subTest(name):
                response = self.client.post(
                    reverse(name), body, content_type="application/json"
                )

                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertIn("nested too deeply", response.json()["detail"])

    def test_an_endless_recursion_of_our_own_is_a_crash_and_not_the_clients_fault(self):
        with patch.object(TokenRefreshView, "post", side_effect=RecursionError):
            with expect_crash(self, RecursionError):
                self.client.post(reverse("auth-refresh"), {"refresh": "x"})

    def test_a_visitor_who_hangs_up_while_sending_is_no_crash(self):
        class LostConnection(BytesIO):
            def read(self, *args):
                raise OSError("The connection is gone.")

        with self.assertNoLogs("django.request", level="ERROR"):
            response = self.client.post(
                reverse("auth-refresh"), {"refresh": "x"}, **{"wsgi.input": LostConnection()}
            )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.json(), {"detail": "The request body could not be read."})

    def test_the_answer_is_json_whatever_the_client_asks_for(self):
        for accept in (
            "text/html",
            "application/xml",
            # Python cannot read these two parameters, and DRF would crash.
            "*/*; a*=1; a*0=2",
            "*/*; x=\"; a*=y''z\"",
        ):
            with self.subTest(accept):
                response = self.client.get(reverse("health-check"), HTTP_ACCEPT=accept)

                self.assertEqual(response.status_code, status.HTTP_200_OK)
                self.assertEqual(response["Content-Type"], "application/json")

    def test_too_many_parameters_are_a_400(self):
        url = reverse("project-list")

        with self.assertLogs("django.security.TooManyFieldsSent"):
            refused = self.client.get(url + "?" + "&".join("a" * 1001))
        allowed = self.client.get(url + "?" + "&".join("a" * 1000))

        self.assertEqual(refused.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(refused.json(), {"detail": "Bad request."})
        self.assertEqual(allowed.status_code, status.HTTP_200_OK)

    def test_a_crash_answers_in_json_without_its_reason_and_goes_to_the_log(self):
        client = APIClient(raise_request_exception=False)

        with patch.object(HealthCheckView, "get", side_effect=RuntimeError("the reason")):
            with self.assertLogs("django.request", level="ERROR") as logs:
                response = client.get(reverse("health-check"))

        self.assertEqual(response.status_code, status.HTTP_500_INTERNAL_SERVER_ERROR)
        self.assertEqual(response.json(), {"detail": "A server error occurred."})
        # The traceback is in the log, where only the owner reads it.
        self.assertIn("RuntimeError: the reason", logs.output[0])

    def test_a_host_header_that_is_not_ours_is_a_400(self):
        with self.assertLogs("django.security.DisallowedHost"):
            response = self.client.get(reverse("health-check"), HTTP_HOST="evil.example")

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.json(), {"detail": "Bad request."})


class SecurityHeaderTests(APISimpleTestCase):
    def test_every_answer_tells_a_browser_to_be_careful_with_it(self):
        response = self.client.get("/api/no-such-address/")

        # Django adds these by default. An uploaded image must not be read as
        # anything but an image, and no page may show an answer in a frame.
        self.assertEqual(response["X-Content-Type-Options"], "nosniff")
        self.assertEqual(response["X-Frame-Options"], "DENY")
        self.assertEqual(response["Referrer-Policy"], "same-origin")
        self.assertEqual(response["Cross-Origin-Opener-Policy"], "same-origin")


@override_settings(CORS_ALLOWED_ORIGINS=["https://portfolio.example"])
class OtherSitesTests(APITestCase):
    """What a browser on another site is told (CORS)."""

    def test_a_page_of_the_allowed_site_may_read_the_answer(self):
        response = self.client.get(
            reverse("health-check"), HTTP_ORIGIN="https://portfolio.example"
        )

        self.assertEqual(
            response["Access-Control-Allow-Origin"], "https://portfolio.example"
        )
        # So that the contact form can tell a visitor how long to wait after a 429.
        self.assertEqual(response["Access-Control-Expose-Headers"], "Retry-After")
        # The API uses Bearer tokens, so no cookie has to cross sites.
        self.assertNotIn("Access-Control-Allow-Credentials", response)

    def test_any_other_site_gets_the_answer_without_the_permission_to_read_it(self):
        for origin in (
            "https://evil.example",
            "http://portfolio.example",
            "https://portfolio.example.evil.example",
            "null",
        ):
            with self.subTest(origin):
                response = self.client.get(reverse("health-check"), HTTP_ORIGIN=origin)

                # The view still ran: this is a rule for browsers, not a lock.
                self.assertEqual(response.status_code, status.HTTP_200_OK)
                self.assertNotIn("Access-Control-Allow-Origin", response)
                # A cache has to keep this answer apart from the one for our site.
                self.assertIn("origin", response["Vary"])

    def test_the_question_before_a_request_is_answered_for_the_api_only(self):
        ask = {
            "HTTP_ORIGIN": "https://portfolio.example",
            "HTTP_ACCESS_CONTROL_REQUEST_METHOD": "PATCH",
        }

        api = self.client.options(reverse("admin-profile"), **ask)
        django_admin = self.client.options(reverse("admin:login"), **ask)

        # No token was needed: a browser asks without one.
        self.assertEqual(api.status_code, status.HTTP_200_OK)
        # Everything the dashboard sends: its methods, its token and JSON.
        for method in ("POST", "PUT", "PATCH", "DELETE"):
            self.assertIn(method, api["Access-Control-Allow-Methods"])
        for header in ("authorization", "content-type"):
            self.assertIn(header, api["Access-Control-Allow-Headers"])
        self.assertNotIn("Access-Control-Allow-Origin", django_admin)


# Every address of the API that answers without a login. A new one has to be added
# here on purpose. Anything else has to refuse a visitor, whatever its own code says.
PUBLIC_URL_NAMES = {
    "health-check",
    "schema",
    "docs",
    "redoc",
    "auth-login",
    "auth-refresh",
    "auth-logout",
    "profile",
    "profile-photo",
    "education",
    "skills",
    "project-list",
    "project-featured",
    "project-detail",
    "project-image",
    "contact",
}


def api_addresses():
    """Every named address under /api/, with 1 in the place of each id or slug."""
    resolver = get_resolver()
    for name in resolver.reverse_dict:
        if not isinstance(name, str):
            continue
        for possibilities, _pattern, _defaults, _converters in resolver.reverse_dict.getlist(name):
            for template, parameters in possibilities:
                path = "/" + template % {parameter: "1" for parameter in parameters}
                if path.startswith("/api/"):
                    yield name, path


class AccessReviewTests(APITestCase):
    def test_every_address_that_is_not_listed_as_public_refuses_a_visitor(self):
        visitor = get_user_model().objects.create_user("visitor")
        checked = set()

        for name, path in api_addresses():
            if name in PUBLIC_URL_NAMES:
                continue
            checked.add(name)
            for method in ("get", "post", "put", "patch", "delete", "head", "options"):
                with self.subTest(path=path, method=method):
                    self.client.force_authenticate(None)
                    anonymous = getattr(self.client, method)(path)
                    self.client.force_authenticate(visitor)
                    not_staff = getattr(self.client, method)(path)

                    self.assertEqual(anonymous.status_code, status.HTTP_401_UNAUTHORIZED)
                    self.assertEqual(not_staff.status_code, status.HTTP_403_FORBIDDEN)

        # The loop above did find the administrator's addresses.
        self.assertLessEqual(
            {"auth-me", "admin-profile", "admin-project-image", "admin-message-archive"},
            checked,
        )

    def test_a_public_address_that_only_shows_something_takes_no_changes(self):
        takes_a_post = {"auth-login", "auth-refresh", "auth-logout", "contact"}

        for name, path in api_addresses():
            if name in PUBLIC_URL_NAMES - takes_a_post:
                for method in ("post", "put", "patch", "delete"):
                    with self.subTest(path=path, method=method):
                        response = getattr(self.client, method)(path)

                        self.assertEqual(
                            response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED
                        )

    def test_no_address_hides_from_this_review(self):
        resolver = get_resolver()
        named, every = set(), set()
        for key in resolver.reverse_dict:
            for _possibilities, pattern, *_ in resolver.reverse_dict.getlist(key):
                every.add(pattern)
                if isinstance(key, str):
                    named.add(pattern)

        # api_addresses() goes by name. Only the last pattern, the 404, has none.
        self.assertEqual(every - named, {"api/"})
        # It does not see what stands behind a namespace either.
        self.assertEqual(set(resolver.namespace_dict), {"admin"})
        # And it asks only the addresses below /api/. DRF protects no other one.
        self.assertEqual({pattern for pattern in named if not pattern.startswith("api/")}, set())

    def test_the_public_list_names_only_addresses_that_exist(self):
        self.assertLessEqual(PUBLIC_URL_NAMES, {name for name, _ in api_addresses()})
