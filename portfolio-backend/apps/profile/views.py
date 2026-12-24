from django.shortcuts import get_object_or_404
from rest_framework.generics import ListAPIView, RetrieveAPIView, RetrieveUpdateAPIView
from rest_framework.permissions import AllowAny
from rest_framework.viewsets import ModelViewSet

from .models import Education, Profile
from .serializers import EducationSerializer, ProfileSerializer


class PublicProfileView(RetrieveAPIView):
    # No authentication either: a stale token must not turn a public page into a 401.
    authentication_classes = []
    permission_classes = [AllowAny]
    serializer_class = ProfileSerializer

    def get_object(self):
        return get_object_or_404(Profile)


class PublicEducationView(ListAPIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    serializer_class = EducationSerializer
    queryset = Education.objects.all()


class AdminProfileView(RetrieveUpdateAPIView):
    """Edit the one profile. It is created in Django admin and never deleted."""

    # No PUT: a PATCH says exactly which fields change.
    http_method_names = ["get", "patch", "head", "options"]
    serializer_class = ProfileSerializer

    def get_object(self):
        return get_object_or_404(Profile)


class AdminEducationViewSet(ModelViewSet):
    serializer_class = EducationSerializer
    queryset = Education.objects.all()

    def perform_create(self, serializer):
        # There is only one profile, so the client does not have to name it.
        serializer.save(profile=get_object_or_404(Profile))
