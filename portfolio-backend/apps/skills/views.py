from django.db.models import ProtectedError
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import status
from rest_framework.exceptions import APIException
from rest_framework.generics import ListAPIView
from rest_framework.permissions import AllowAny
from rest_framework.viewsets import ModelViewSet

from common.schema import DetailSerializer

from .models import Skill, SkillCategory
from .serializers import (
    PublicSkillCategorySerializer,
    SkillCategorySerializer,
    SkillSerializer,
)


class StillInUse(APIException):
    """A record cannot be deleted while other records depend on it."""

    status_code = status.HTTP_409_CONFLICT
    default_code = "in_use"


# For both viewsets below: what is still in use is not deleted.
still_in_use = extend_schema_view(
    destroy=extend_schema(responses={204: None, 409: DetailSerializer})
)


class PublicSkillsView(ListAPIView):
    """List the skill categories, each with its skills."""

    # No authentication either: a stale token must not turn a public page into a 401.
    authentication_classes = []
    permission_classes = [AllowAny]
    serializer_class = PublicSkillCategorySerializer
    # Two queries in total: one for the categories, one for all their skills.
    queryset = SkillCategory.objects.prefetch_related("skills")


@still_in_use
class AdminSkillCategoryViewSet(ModelViewSet):
    serializer_class = SkillCategorySerializer
    queryset = SkillCategory.objects.all()

    def perform_destroy(self, instance):
        try:
            instance.delete()
        except ProtectedError as error:
            raise StillInUse(
                "This category still has skills. Move or delete them first."
            ) from error


@still_in_use
class AdminSkillViewSet(ModelViewSet):
    serializer_class = SkillSerializer
    queryset = Skill.objects.all()

    def perform_destroy(self, instance):
        try:
            instance.delete()
        except ProtectedError as error:
            titles = ", ".join(instance.projects.values_list("title", flat=True))
            raise StillInUse(
                f"This skill is used by: {titles}. Remove it from them first."
            ) from error
