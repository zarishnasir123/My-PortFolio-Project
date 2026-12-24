from rest_framework import serializers

from .models import Skill, SkillCategory


class PublicSkillSerializer(serializers.ModelSerializer):
    class Meta:
        model = Skill
        fields = ["id", "name", "description"]


class PublicSkillCategorySerializer(serializers.ModelSerializer):
    """A category with its skills inside, the way the skills page shows them."""

    skills = PublicSkillSerializer(many=True, read_only=True)

    class Meta:
        model = SkillCategory
        fields = ["id", "name", "skills"]


class SkillCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = SkillCategory
        fields = ["id", "name", "display_order"]


class SkillSerializer(serializers.ModelSerializer):
    class Meta:
        model = Skill
        fields = ["id", "category", "name", "description", "display_order"]

    def validate(self, attrs):
        # ModelSerializer cannot check this rule itself, because the constraint is
        # built on Lower("name"). Both values are required on create. A PATCH may
        # leave them out, and then the saved ones count.
        name = attrs.get("name") or self.instance.name
        category = attrs.get("category") or self.instance.category

        same_name = Skill.objects.filter(category=category, name__iexact=name)
        if self.instance:
            same_name = same_name.exclude(pk=self.instance.pk)
        if same_name.exists():
            raise serializers.ValidationError(
                {"name": "This category already has a skill with this name."}
            )
        return attrs
