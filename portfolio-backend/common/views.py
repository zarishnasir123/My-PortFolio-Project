import logging
from pathlib import PurePosixPath

from django.db import InterfaceError, OperationalError, connection
from django.http import FileResponse
from django.utils.cache import get_conditional_response
from django.utils.http import quote_etag
from drf_spectacular.utils import extend_schema, inline_serializer
from drf_spectacular.views import SpectacularJSONAPIView
from rest_framework import serializers, status
from rest_framework.exceptions import NotFound
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .throttles import AddressRateThrottle

logger = logging.getLogger(__name__)


class HealthCheckView(APIView):
    """Report whether the API is running and can reach PostgreSQL."""

    # No authentication either: a stale token must not turn a health check into a 401.
    authentication_classes = []
    permission_classes = [AllowAny]
    health = inline_serializer(
        "Health", {"status": serializers.CharField(), "database": serializers.CharField()}
    )

    @extend_schema(responses={200: health, 503: health})
    def get(self, request):
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
        except (OperationalError, InterfaceError):
            # The reason goes to the server log only; the public response stays generic.
            logger.exception("Health check could not reach the database.")
            return Response(
                {"status": "error", "database": "unavailable"},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        return Response({"status": "ok", "database": "ok"})


class SchemaView(SpectacularJSONAPIView):
    """The description of the API. It has a limit, because every request builds it anew."""

    throttle_classes = [AddressRateThrottle]
    throttle_scope = "docs"


class NotFoundView(APIView):
    """
    The last URL pattern: any address under /api/ that no other view answers.

    Without it Django would answer with an HTML page, and it would send an
    address without its last slash on to the one with it. That turns a POST
    into a GET.
    """

    authentication_classes = []
    permission_classes = [AllowAny]

    def initial(self, request, *args, **kwargs):
        # Before DRF looks at the method, so that each one gets the same answer.
        raise NotFound


class ListFiltersMixin:
    """
    Keeps ?search=, ?status= and the other list parameters to the list.

    DRF runs the filters for a single object too. Without this,
    /projects/trackpulse/?search=zzz would be a 404.
    """

    def filter_queryset(self, queryset):
        if self.action != "list":
            return queryset
        return super().filter_queryset(queryset)


class ImageResponseMixin:
    """For views that answer a GET with a stored image instead of JSON."""

    def image_response(self, file, cache_control="no-cache"):
        """
        Answer with the image, or with 304 when the browser already has this file.

        no-cache lets a browser keep its copy but makes it ask every time. So a
        picture is downloaded once, and a replaced photo or the screenshot of an
        unpublished project is gone at the next request.
        """
        if not file:
            raise NotFound
        # Every upload gets a new random name, so the name says which file this is.
        etag = quote_etag(PurePosixPath(file.name).stem)
        response = get_conditional_response(self.request, etag=etag)
        if response is None:
            try:
                content = file.open()
            except FileNotFoundError as error:
                logger.error("The stored file %s is missing.", file.name)
                raise NotFound from error
            # Every stored image is a WebP. Without this, Windows would not know the type.
            response = FileResponse(content, content_type="image/webp")
        response["ETag"] = etag
        response["Cache-Control"] = cache_control
        return response
