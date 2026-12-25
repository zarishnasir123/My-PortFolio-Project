from rest_framework import serializers
from rest_framework.reverse import reverse

from common.images import ImageUploadField

from .models import Education, Profile


class ProfileSerializer(serializers.ModelSerializer):
    """
    The profile as visitors read it and as the administrator edits it.

    The owner is left out on purpose, so nothing about the login account gets out.
    """

    photo_url = serializers.SerializerMethodField()

    class Meta:
        model = Profile
        fields = [
            "full_name",
            "professional_title",
            "short_bio",
            "introduction",
            "email",
            "location",
            "github_url",
            "linkedin_url",
            "open_to_work",
            "photo_url",
        ]

    def get_photo_url(self, profile) -> str | None:
        if not profile.profile_image:
            return None
        return reverse("profile-photo", request=self.context["request"])


class ProfilePhotoSerializer(serializers.Serializer):
    photo = ImageUploadField(max_width=1200)


class EducationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Education
        fields = [
            "id",
            "institution",
            "degree",
            "field_of_study",
            "start_year",
            "end_year",
            "cgpa",
            "cgpa_scale",
            "description",
            "display_order",
        ]

    def validate(self, attrs):
        # A PATCH carries only the changed fields. The others come from the saved
        # record, or from the model's defaults when the record is new.
        saved = self.instance or Education()
        start_year = attrs.get("start_year", saved.start_year)
        end_year = attrs.get("end_year", saved.end_year)
        cgpa = attrs.get("cgpa", saved.cgpa)
        cgpa_scale = attrs.get("cgpa_scale", saved.cgpa_scale)

        errors = {}
        if end_year < start_year:
            errors["end_year"] = "End year cannot be before start year."
        if cgpa is not None and not 0 <= cgpa <= cgpa_scale:
            errors["cgpa"] = f"CGPA must be between 0 and {cgpa_scale}."
        if errors:
            raise serializers.ValidationError(errors)
        return attrs
