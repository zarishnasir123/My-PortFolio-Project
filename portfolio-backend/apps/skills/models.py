from django.db import models
from django.db.models.functions import Lower

from common.models import TimeStampedModel


class SkillCategory(models.Model):
    name = models.CharField(max_length=60, unique=True)
    display_order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["display_order", "name"]
        verbose_name_plural = "skill categories"

    def __str__(self):
        return self.name


class Skill(TimeStampedModel):
    # PROTECT: a category cannot be deleted while it still has skills.
    category = models.ForeignKey(
        SkillCategory, on_delete=models.PROTECT, related_name="skills"
    )
    name = models.CharField(max_length=80)
    description = models.CharField(max_length=255, blank=True)
    display_order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["display_order", "name", "id"]
        constraints = [
            # Lower() makes "PostgreSQL" and "postgresql" the same name.
            models.UniqueConstraint(
                Lower("name"),
                "category",
                name="skill_unique_name_in_category",
                violation_error_message="This category already has a skill with this name.",
            ),
        ]

    def __str__(self):
        return self.name
