import logging

from django.db import transaction
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.generics import CreateAPIView
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.viewsets import ReadOnlyModelViewSet

from common.pagination import StandardPagination
from common.schema import DetailSerializer
from common.throttles import AddressRateThrottle, JSONPostThrottleMixin
from common.views import ListFiltersMixin

from .emails import notify_owner
from .models import ContactMessage
from .serializers import (
    ContactFormSerializer,
    ContactMessageSerializer,
    ContactMessageSummarySerializer,
)
from .throttles import InboxLimitThrottle

logger = logging.getLogger(__name__)


@extend_schema(responses={201: DetailSerializer, 429: DetailSerializer})
class ContactView(JSONPostThrottleMixin, CreateAPIView):
    """
    Send a message to the owner of the portfolio.

    One address may send 10 a day, and the inbox takes 100 a day from everyone.
    """

    # No authentication either: a stale token must not turn the form into a 401.
    authentication_classes = []
    permission_classes = [AllowAny]
    # The first limit counts per address, the second one for all senders together.
    throttle_classes = [AddressRateThrottle, InboxLimitThrottle]
    throttle_scope = "contact"
    serializer_class = ContactFormSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        self.perform_create(serializer)
        # The same answer whether the message was stored or dropped, and nothing
        # about the stored row, not even its id.
        return Response(
            {"detail": "Thank you. Your message has been sent."},
            status=status.HTTP_201_CREATED,
        )

    def perform_create(self, serializer):
        if serializer.validated_data.pop("website", ""):
            # Only that it happened. What was sent stays out of the log.
            logger.warning(
                "Contact form: the hidden field was filled in. Nothing was stored."
            )
            return
        notify_owner(serializer.save())


class AdminMessageViewSet(ListFiltersMixin, ReadOnlyModelViewSet):
    """The inbox. A message is read and archived here, never written or edited."""

    pagination_class = StandardPagination
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["status"]

    def get_queryset(self):
        messages = ContactMessage.objects.all()
        if self.action in {"mark_read", "archive", "unarchive"}:
            # Each action reads the row first and saves it afterwards. Without the
            # lock, one that arrives in between would be working on an old copy.
            messages = messages.select_for_update()
        return messages

    def get_serializer_class(self):
        if self.action == "list":
            return ContactMessageSummarySerializer
        return ContactMessageSerializer

    @extend_schema(request=None)
    @action(detail=True, methods=["post"], url_path="mark-read")
    @transaction.atomic
    def mark_read(self, request, pk=None):
        """Mark a new message as read. Any other one stays as it is."""
        message = self.get_object()
        message.mark_read()
        return Response(self.get_serializer(message).data)

    @extend_schema(request=None)
    @action(detail=True, methods=["post"])
    @transaction.atomic
    def archive(self, request, pk=None):
        """Put a message away. It is kept."""
        message = self.get_object()
        message.archive()
        return Response(self.get_serializer(message).data)

    @extend_schema(request=None)
    @action(detail=True, methods=["post"])
    @transaction.atomic
    def unarchive(self, request, pk=None):
        """Take a message out of the archive. It is new or read again, as before."""
        message = self.get_object()
        message.unarchive()
        return Response(self.get_serializer(message).data)
