"""Checks uploaded images and saves them again as WebP."""
from io import BytesIO
from uuid import uuid4

from django.conf import settings
from django.core.files.base import ContentFile
from PIL import Image, ImageOps
from rest_framework import serializers

WEBP_MAX_HEIGHT = 16383  # a limit of the file format


class ImageUploadField(serializers.FileField):
    """
    Takes a JPEG, PNG or WebP image and returns a new WebP copy of it.

    The file's name and content type come from the client and prove nothing, so
    Pillow has to read the whole image. Only the copy is kept. It leaves out
    everything else in the file, such as the place where a photo was taken.
    """

    default_error_messages = {
        "too_large": "The file is larger than {megabytes:g} MB.",
        "too_many_pixels": (
            "The image has more than {megapixels:g} megapixels. Make it smaller first."
        ),
        "invalid_image": (
            "Upload a JPEG, PNG or WebP image. This file is something else or is damaged."
        ),
    }

    def __init__(self, *, max_width, **kwargs):
        self.max_width = max_width
        super().__init__(**kwargs)

    def to_internal_value(self, data):
        upload = super().to_internal_value(data)
        if upload.size > settings.IMAGE_MAX_BYTES:
            self.fail("too_large", megabytes=settings.IMAGE_MAX_BYTES / 1024**2)
        try:
            content = convert_to_webp(upload, self.max_width)
        except Image.DecompressionBombError:
            self.fail("too_many_pixels", megapixels=settings.IMAGE_MAX_PIXELS / 1_000_000)
        except Exception:
            # A damaged file makes Pillow raise almost anything: OSError, SyntaxError,
            # TypeError, struct.error. Django's own ImageField catches them all too.
            self.fail("invalid_image")
        # A new name, so the client's file name never reaches the disk.
        return ContentFile(content, name=f"{uuid4().hex}.webp")


def convert_to_webp(upload, max_width):
    """Return the image as WebP, upright, without metadata, at most max_width wide."""
    with Image.open(upload, formats=["JPEG", "PNG", "WEBP"]) as picture:
        # Only the header has been read so far. Decoding takes four bytes per pixel,
        # so a tiny file with huge dimensions has to be refused before that.
        if picture.width * picture.height > settings.IMAGE_MAX_PIXELS:
            raise Image.DecompressionBombError

        # Lets a large JPEG be decoded at half its size or less. Does nothing otherwise.
        picture.draft(None, (max_width, max_width))
        # The profile keeps the colours right, but it only fits these two modes.
        profile = picture.info.get("icc_profile") if picture.mode in ("RGB", "RGBA") else None
        mode = "RGBA" if picture.has_transparency_data else "RGB"
        if picture.mode != mode:
            # Pillow cannot shrink an image with a colour palette smoothly.
            picture = picture.convert(mode)
        # A phone stores the rotation as metadata, which the copy will not have. This
        # comes before shrinking, because the limit is for the width when upright.
        ImageOps.exif_transpose(picture, in_place=True)
        picture.thumbnail((max_width, WEBP_MAX_HEIGHT))

        output = BytesIO()
        picture.save(output, "WEBP", quality=85, icc_profile=profile)
        return output.getvalue()
