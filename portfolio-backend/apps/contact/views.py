import logging

from django.db import transaction
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.generics import CreateAPIView
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.viewsets import ReadOnlyModelViewSet

from common.pagination import StandardPagination
from common.throttles import AddressRateThrottle, JSONPostThrottleMixin
from common.views import ListFiltersMixin

from .models import ContactMessage
from .serializers import (
    ContactFormSerializer,
    ContactMessageSerializer,
    ContactMessageSummarySerializer,
)
from .throttles import InboxLimitThrottle

logger = logging.getLogger(__name__)


class ContactView(JSONPostThrottleMixin, CreateAPIView):
    """The contact form. Anyone may send a message, and nobody reads one here."""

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
        serializer.save()


class AdminMessageViewSet(ListFiltersMixin, ReadOnlyModelViewSet):
    """The inbox. A message is read and archived here, never written or edited."""

    pagination_class = StandardPagination
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["status"]

    def get_queryset(self):
        messages = ContactMessage.objects.all()
        if self.action in {"mark_read", "archive"}:
            # Each action reads the row first and saves it afterwards. Without the
            # lock, one that arrives in between would be working on an old copy.
            messages = messages.select_for_update()
        return messages

    def get_serializer_class(self):
        if self.action == "list":
            return ContactMessageSummarySerializer
        return ContactMessageSerializer

    @action(detail=True, methods=["post"], url_path="mark-read")
    @transaction.atomic
    def mark_read(self, request, pk=None):
        message = self.get_object()
        message.mark_read()
        return Response(self.get_serializer(message).data)

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def archive(self, request, pk=None):
        message = self.get_object()
        message.archive()
        return Response(self.get_serializer(message).data)
