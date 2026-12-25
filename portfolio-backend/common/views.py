import logging

from django.db import InterfaceError, OperationalError, connection
from django.http import FileResponse
from rest_framework import status
from rest_framework.exceptions import NotFound
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

logger = logging.getLogger(__name__)


class HealthCheckView(APIView):
    """Report whether the API is running and can reach PostgreSQL."""

    # No authentication either: a stale token must not turn a health check into a 401.
    authentication_classes = []
    permission_classes = [AllowAny]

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


class ImageResponseMixin:
    """For views that answer a GET with a stored image instead of JSON."""

    def perform_content_negotiation(self, request, force=False):
        # DRF only knows how to write JSON here, so it would answer 406 to a client
        # that sends "Accept: image/webp". With force it carries on.
        return super().perform_content_negotiation(request, force=True)

    def image_response(self, file):
        if not file:
            raise NotFound
        try:
            content = file.open()
        except FileNotFoundError as error:
            logger.error("The stored file %s is missing.", file.name)
            raise NotFound from error
        # Every stored image is a WebP. Without this, Windows would not know the type.
        return FileResponse(content, content_type="image/webp")
