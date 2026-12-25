from io import BytesIO
from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import OperationalError
from django.urls import reverse
from PIL import ExifTags, Image, ImageCms, ImageFile
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.test import APIRequestFactory, APISimpleTestCase, APITestCase
from rest_framework.views import APIView

from .images import ImageUploadField
from .testing import make_upload


class HealthCheckTests(APITestCase):
    def test_returns_200_when_the_database_answers(self):
        response = self.client.get(reverse("health-check"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json(), {"status": "ok", "database": "ok"})

    def test_returns_503_without_details_when_the_database_is_down(self):
        error = OperationalError('password authentication failed for user "portfolio_user"')

        with patch("common.views.connection.cursor", side_effect=error):
            with self.assertLogs("common.views", level="ERROR"):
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
