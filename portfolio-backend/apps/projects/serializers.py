from rest_framework import serializers

from apps.skills.models import Skill

from .models import REQUIRED_TO_PUBLISH, Project, ProjectStatus


class TechnologySerializer(serializers.ModelSerializer):
    class Meta:
        model = Skill
        fields = ["id", "name"]


class PublicProjectSummarySerializer(serializers.ModelSerializer):
    """What a project card shows."""

    technologies = TechnologySerializer(many=True, read_only=True)

    class Meta:
        model = Project
        fields = [
            "title",
            "slug",
            "short_description",
            "technologies",
            "github_url",
            "live_url",
            "published_at",
        ]


class PublicProjectSerializer(PublicProjectSummarySerializer):
    """The whole case study: everything on the card, and the long texts."""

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
