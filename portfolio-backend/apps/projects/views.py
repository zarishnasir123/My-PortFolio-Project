from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.shortcuts import get_object_or_404
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import (
    OpenApiParameter,
    OpenApiResponse,
    extend_schema,
    extend_schema_view,
)
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.generics import (
    CreateAPIView,
    GenericAPIView,
    RetrieveUpdateDestroyAPIView,
)
from rest_framework.parsers import MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.viewsets import ModelViewSet, ReadOnlyModelViewSet

from common.files import stored_file
from common.pagination import StandardPagination
from common.schema import IMAGE_RESPONSES
from common.views import ImageResponseMixin, ListFiltersMixin

from .filters import PublicProjectFilter, StableOrderingFilter, WordSearchFilter
from .models import Project, ProjectImage, ProjectStatus
from .serializers import (
    ProjectImageSerializer,
    ProjectImageTextsSerializer,
    ProjectSerializer,
    ProjectSummarySerializer,
    PublicProjectSerializer,
    PublicProjectSummarySerializer,
)

# The characters a slug can have. Without this pattern a NUL byte in the URL would
# reach PostgreSQL, which refuses it, and the visitor would get a 500.
SLUG_PATTERN = "[-a-zA-Z0-9_]+"


@extend_schema_view(
    list=extend_schema(
        summary="List the published projects, with search, filter and order",
        parameters=[
            OpenApiParameter(
                "search",
                description=(
                    "Words to look for in the case study and in the names of its technologies. "
                    "Every word has to be found. At most 100 characters and 8 words."
                ),
            ),
            OpenApiParameter(
                "ordering",
                description=(
                    "`published_at`, `title` or `display_order`, with a minus sign for the "
                    "other way round. Any other field is ignored."
                ),
            ),
        ]
    ),
    retrieve=extend_schema(summary="Show a case study"),
)
class PublicProjectViewSet(ListFiltersMixin, ReadOnlyModelViewSet):
    """Published projects only, so a draft is a 404 even for its exact slug."""

    # No authentication either: a stale token must not turn a public page into a 401.
    authentication_classes = []
    permission_classes = [AllowAny]
    # A page costs four queries, however many projects it holds: the count, the
    # projects, their technologies and their screenshots.
    queryset = Project.objects.filter(status=ProjectStatus.PUBLISHED).prefetch_related(
        "technologies", "images"
    )
    pagination_class = StandardPagination
    # Every filter works on the queryset above, so none of them can reach a draft.
    filter_backends = [DjangoFilterBackend, WordSearchFilter, StableOrderingFilter]
    filterset_class = PublicProjectFilter
    # ?search= reads the whole case study and the names of the technologies.
    search_fields = [
        "title",
        "short_description",
        "full_description",
        "problem_statement",
        "solution",
        "architecture",
        "key_features",
        "technical_challenges",
        "personal_contributions",
        "technologies__name",
    ]
    ordering_fields = ["published_at", "title", "display_order"]
    lookup_field = "slug"
    lookup_value_regex = SLUG_PATTERN

    def get_serializer_class(self):
        if self.action == "retrieve":
            return PublicProjectSerializer
        return PublicProjectSummarySerializer

    @extend_schema(responses=PublicProjectSummarySerializer(many=True))
    @action(detail=False, pagination_class=None, filter_backends=[])
    def featured(self, request):
        """List the featured projects, for the homepage. Without pages."""
        projects = self.get_queryset().filter(is_featured=True)
        return Response(self.get_serializer(projects, many=True).data)


class AdminProjectViewSet(ModelViewSet):
    """All projects, drafts included."""

    pagination_class = StandardPagination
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

    @extend_schema(
        request=None,
        responses={
            200: ProjectSerializer,
            400: OpenApiResponse(
                OpenApiTypes.OBJECT, "The answer names every missing text and broken link."
            ),
        },
    )
    @action(detail=True, methods=["post"])
    @transaction.atomic
    def publish(self, request, slug=None):
        """Show the project to visitors, if it is complete."""
        project = self.get_object()
        try:
            project.publish()
        except DjangoValidationError as error:
            # DRF turns only its own ValidationError into a 400.
            raise ValidationError(error.message_dict) from error
        return Response(self.get_serializer(project).data)

    @extend_schema(request=None)
    @action(detail=True, methods=["post"])
    @transaction.atomic
    def unpublish(self, request, slug=None):
        """Turn the project back into a draft. Its content stays."""
        project = self.get_object()
        project.unpublish()
        return Response(self.get_serializer(project).data)


@extend_schema(responses=IMAGE_RESPONSES)
class PublicProjectImageView(ImageResponseMixin, GenericAPIView):
    """Show a screenshot of a published project. That of a draft is a 404."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def get_queryset(self):
        return ProjectImage.objects.filter(
            project__slug=self.kwargs["slug"], project__status=ProjectStatus.PUBLISHED
        )

    def get(self, request, *args, **kwargs):
        return self.image_response(self.get_object().image)


class AdminProjectImageUploadView(CreateAPIView):
    """Upload a screenshot. The first one in display order is the project's cover."""

    parser_classes = [MultiPartParser]
    serializer_class = ProjectImageSerializer

    def perform_create(self, serializer):
        project = get_object_or_404(Project, slug=self.kwargs["slug"])
        field = ProjectImage._meta.get_field("image")
        with stored_file(field, serializer.validated_data["image"]) as name:
            serializer.save(project=project, image=name)


@extend_schema_view(
    get=extend_schema(summary="Show a screenshot, of a draft too", responses=IMAGE_RESPONSES),
    patch=extend_schema(summary="Change its texts or its position"),
    delete=extend_schema(summary="Delete a screenshot"),
)
class AdminProjectImageView(ImageResponseMixin, RetrieveUpdateDestroyAPIView):
    """
    One screenshot, of a draft as well.

    GET answers with the image itself. PATCH changes the texts and the position. To
    replace the image, delete the screenshot and upload a new one.
    """

    http_method_names = ["get", "patch", "delete", "head", "options"]
    serializer_class = ProjectImageTextsSerializer

    def get_queryset(self):
        images = ProjectImage.objects.filter(project__slug=self.kwargs["slug"])
        if self.request.method == "PATCH":
            # Without the lock, saving an edit could bring back a screenshot that was
            # deleted after the edit had read it, and its file would be gone.
            images = images.select_for_update()
        return images

    def retrieve(self, request, *args, **kwargs):
        # private: only this administrator's browser may keep the picture of a draft.
        return self.image_response(self.get_object().image, "private, no-cache")

    @transaction.atomic
    def update(self, request, *args, **kwargs):
        return super().update(request, *args, **kwargs)
