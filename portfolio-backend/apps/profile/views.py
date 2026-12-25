from django.db import transaction
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import status
from rest_framework.generics import ListAPIView, RetrieveAPIView, RetrieveUpdateAPIView
from rest_framework.parsers import MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.viewsets import ModelViewSet

from common.files import delete_after_commit, stored_file
from common.schema import IMAGE_RESPONSES, DetailSerializer
from common.views import ImageResponseMixin

from .models import Education, Profile
from .serializers import EducationSerializer, ProfilePhotoSerializer, ProfileSerializer


@extend_schema(responses={200: ProfileSerializer, 404: DetailSerializer})
class PublicProfileView(RetrieveAPIView):
    """Show the profile."""

    # No authentication either: a stale token must not turn a public page into a 401.
    authentication_classes = []
    permission_classes = [AllowAny]
    serializer_class = ProfileSerializer

    def get_object(self):
        return get_object_or_404(Profile)


@extend_schema(responses={**IMAGE_RESPONSES, 404: DetailSerializer})
class PublicProfilePhotoView(ImageResponseMixin, APIView):
    """Show the profile photo."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        return self.image_response(get_object_or_404(Profile).profile_image)


class PublicEducationView(ListAPIView):
    """List the education, in display order."""

    authentication_classes = []
    permission_classes = [AllowAny]
    serializer_class = EducationSerializer
    queryset = Education.objects.all()


@extend_schema_view(
    get=extend_schema(summary="Show the profile"),
    patch=extend_schema(summary="Change the profile"),
)
class AdminProfileView(RetrieveUpdateAPIView):
    """Edit the one profile. It is created in Django admin and never deleted."""

    # No PUT: a PATCH says exactly which fields change.
    http_method_names = ["get", "patch", "head", "options"]
    serializer_class = ProfileSerializer

    def get_object(self):
        profiles = Profile.objects.all()
        if self.request.method == "PATCH":
            # A PATCH writes every column. Without the lock it could put back the
            # name of a photo that was replaced after the PATCH had read the profile.
            profiles = profiles.select_for_update()
        return get_object_or_404(profiles)

    @transaction.atomic
    def update(self, request, *args, **kwargs):
        return super().update(request, *args, **kwargs)


class AdminProfilePhotoView(APIView):
    """PUT uploads or replaces the photo, DELETE removes it."""

    parser_classes = [MultiPartParser]

    @extend_schema(
        summary="Upload or replace the photo",
        request=ProfilePhotoSerializer,
        responses=ProfileSerializer,
    )
    def put(self, request):
        serializer = ProfilePhotoSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        field = Profile._meta.get_field("profile_image")
        with stored_file(field, serializer.validated_data["photo"]) as name:
            profile = self.change_photo(name)
        return Response(ProfileSerializer(profile, context={"request": request}).data)

    @extend_schema(summary="Remove the photo", responses={204: None})
    @transaction.atomic
    def delete(self, request):
        self.change_photo("")
        return Response(status=status.HTTP_204_NO_CONTENT)

    def change_photo(self, name):
        # Without the lock, two uploads at once would both replace the same old photo,
        # and the file of one of them would stay on the disk for good.
        profile = get_object_or_404(Profile.objects.select_for_update())
        delete_after_commit(profile.profile_image)
        profile.profile_image = name
        profile.save(update_fields=["profile_image", "updated_at"])
        return profile


class AdminEducationViewSet(ModelViewSet):
    serializer_class = EducationSerializer
    queryset = Education.objects.all()

    def perform_create(self, serializer):
        # There is only one profile, so the client does not have to name it.
        serializer.save(profile=get_object_or_404(Profile))
