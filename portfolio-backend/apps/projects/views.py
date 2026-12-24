from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.viewsets import ModelViewSet, ReadOnlyModelViewSet

from .models import Project, ProjectStatus
from .serializers import (
    ProjectSerializer,
    ProjectSummarySerializer,
    PublicProjectSerializer,
    PublicProjectSummarySerializer,
)

# The characters a slug can have. Without this pattern a NUL byte in the URL would
# reach PostgreSQL, which refuses it, and the visitor would get a 500.
SLUG_PATTERN = "[-a-zA-Z0-9_]+"


class PublicProjectViewSet(ReadOnlyModelViewSet):
    """Published projects only, so a draft is a 404 even for its exact slug."""

    # No authentication either: a stale token must not turn a public page into a 401.
    authentication_classes = []
    permission_classes = [AllowAny]
    # Two queries in total: one for the projects, one for all their technologies.
    queryset = Project.objects.filter(status=ProjectStatus.PUBLISHED).prefetch_related(
        "technologies"
    )
    lookup_field = "slug"
    lookup_value_regex = SLUG_PATTERN

    def get_serializer_class(self):
        if self.action == "retrieve":
            return PublicProjectSerializer
        return PublicProjectSummarySerializer

    @action(detail=False)
    def featured(self, request):
        projects = self.get_queryset().filter(is_featured=True)
        return Response(self.get_serializer(projects, many=True).data)


class AdminProjectViewSet(ModelViewSet):
    """All projects, drafts included."""

    lookup_field = "slug"
    lookup_value_regex = SLUG_PATTERN

    def get_queryset(self):
        projects = Project.objects.all()
        if self.action in {"update", "partial_update", "publish", "unpublish"}:
            # An update writes every column. Without the lock, saving an edit could
            # undo an unpublish that arrived after the edit had read the project.
            projects = projects.select_for_update()
        return projects

    def get_serializer_class(self):
        if self.action == "list":
            return ProjectSummarySerializer
        return ProjectSerializer

    # DRF saves the project and its technologies one after the other. In a
    # transaction either both are saved or neither.
    @transaction.atomic
    def create(self, request, *args, **kwargs):
        return super().create(request, *args, **kwargs)

    # PATCH ends up here too.
    @transaction.atomic
    def update(self, request, *args, **kwargs):
        return super().update(request, *args, **kwargs)

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def publish(self, request, slug=None):
        project = self.get_object()
        try:
            project.publish()
        except DjangoValidationError as error:
            # DRF turns only its own ValidationError into a 400.
            raise ValidationError(error.message_dict) from error
        return Response(self.get_serializer(project).data)

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def unpublish(self, request, slug=None):
        project = self.get_object()
        project.unpublish()
        return Response(self.get_serializer(project).data)
