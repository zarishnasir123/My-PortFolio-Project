from rest_framework import serializers

from apps.skills.models import Skill
from common.images import ImageUploadField

from .models import REQUIRED_TO_PUBLISH, Project, ProjectImage, ProjectStatus


class TechnologySerializer(serializers.ModelSerializer):
    class Meta:
        model = Skill
        fields = ["id", "name"]


class ProjectImageURLField(serializers.HyperlinkedIdentityField):
    """The address of a screenshot. It needs the project's slug and the image's id."""

    def get_url(self, obj, view_name, request, format):
        return self.reverse(view_name, args=[obj.project.slug, obj.pk], request=request)


class PublicProjectImageSerializer(serializers.ModelSerializer):
    url = ProjectImageURLField(view_name="project-image")

    class Meta:
        model = ProjectImage
        fields = ["url", "caption", "alt_text"]


class ProjectImageSerializer(serializers.ModelSerializer):
    """A screenshot, the way the administrator uploads and edits it."""

    # The administrator's own address, because the public one hides drafts.
    url = ProjectImageURLField(view_name="admin-project-image")
    image = ImageUploadField(max_width=1920, write_only=True)

    class Meta:
        model = ProjectImage
        fields = ["id", "url", "image", "caption", "alt_text", "display_order"]


class ProjectImageTextsSerializer(ProjectImageSerializer):
    """What can still change after the upload."""

    image = None

    class Meta(ProjectImageSerializer.Meta):
        fields = ["id", "url", "caption", "alt_text", "display_order"]


class PublicProjectSummarySerializer(serializers.ModelSerializer):
    """What a project card shows."""

    technologies = TechnologySerializer(many=True, read_only=True)
    # None as long as the project has no screenshot.
    cover_image = PublicProjectImageSerializer(read_only=True, allow_null=True)

    class Meta:
        model = Project
        fields = [
            "title",
            "slug",
            "short_description",
            "cover_image",
            "technologies",
            "github_url",
            "live_url",
            "published_at",
        ]


class PublicProjectSerializer(PublicProjectSummarySerializer):
    """The whole case study: the card, the long texts and all screenshots."""

    images = PublicProjectImageSerializer(many=True, read_only=True)

    class Meta(PublicProjectSummarySerializer.Meta):
        fields = [
            *PublicProjectSummarySerializer.Meta.fields,
            "full_description",
            "problem_statement",
            "solution",
            "architecture",
            "key_features",
            "technical_challenges",
            "personal_contributions",
            "api_docs_url",
            "images",
        ]


class ProjectSummarySerializer(serializers.ModelSerializer):
    """One row in the administrator's list of projects."""

    class Meta:
        model = Project
        fields = [
            "id",
            "title",
            "slug",
            "status",
            "is_featured",
            "display_order",
            "published_at",
            "updated_at",
        ]


class ProjectSerializer(serializers.ModelSerializer):
    """A whole project, the way the administrator edits it."""

    # DRF makes this field read-only by itself, because the link goes through
    # ProjectSkill. Declared here, it takes a list of skill ids and returns one.
    technologies = serializers.PrimaryKeyRelatedField(
        many=True, queryset=Skill.objects.all(), required=False
    )
    # Screenshots have their own endpoints. Here they are only listed.
    images = ProjectImageSerializer(many=True, read_only=True)

    class Meta:
        model = Project
        fields = [
            "id",
            "title",
            "slug",
            "short_description",
            "full_description",
            "problem_statement",
            "solution",
            "architecture",
            "key_features",
            "technical_challenges",
            "personal_contributions",
            "technologies",
            "images",
            "github_url",
            "live_url",
            "api_docs_url",
            "status",
            "is_featured",
            "display_order",
            "published_at",
            "created_at",
            "updated_at",
        ]
        # Only the publish and unpublish actions change these two.
        read_only_fields = ["status", "published_at"]

    def validate(self, attrs):
        project = self.instance or Project()  # a new project is a draft

        if project.status == ProjectStatus.DRAFT:
            if attrs.get("is_featured"):
                raise serializers.ValidationError(
                    {"is_featured": "Only a published project can be featured."}
                )
            return attrs

        # A published project is complete, so only this request can empty a text.
        emptied = [name for name in REQUIRED_TO_PUBLISH if attrs.get(name) == ""]
        if emptied:
            raise serializers.ValidationError(
                {name: "A published project needs this text." for name in emptied}
            )
        return attrs
