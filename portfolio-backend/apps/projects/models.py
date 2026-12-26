from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q
from django.db.models.signals import post_delete
from django.dispatch import receiver
from django.utils import timezone
from django.utils.text import slugify

from common.files import delete_after_commit
from common.models import TimeStampedModel

# No project may use these. /projects/featured/ is an endpoint of its own, and in the
# dashboard /admin/projects/new is the form for the next project.
RESERVED_SLUGS = {"featured", "new"}

# The texts that every published case study has. The title is required anyway, and
# the other texts stay optional, because not every project needs them.
REQUIRED_TO_PUBLISH = [
    "short_description",
    "full_description",
    "problem_statement",
    "solution",
    "personal_contributions",
]


def validate_slug_not_reserved(value):
    if value in RESERVED_SLUGS:
        raise ValidationError(f'"{value}" is reserved. Choose another slug.', code="reserved")


class ProjectStatus(models.TextChoices):
    DRAFT = "DRAFT", "Draft"
    PUBLISHED = "PUBLISHED", "Published"


class Project(TimeStampedModel):
    """
    A technical case study.

    Almost every field is optional, because a draft may be incomplete. Publishing
    is where completeness gets checked.
    """

    title = models.CharField(max_length=120)
    slug = models.SlugField(
        max_length=140,
        unique=True,
        blank=True,
        validators=[validate_slug_not_reserved],
        help_text="Leave it blank to build it from the title. Changing it breaks shared links.",
    )
    short_description = models.CharField(max_length=300, blank=True)
    full_description = models.TextField(blank=True)
    problem_statement = models.TextField(blank=True)
    solution = models.TextField(blank=True)
    architecture = models.TextField(blank=True)
    key_features = models.TextField(blank=True)
    technical_challenges = models.TextField(blank=True)
    personal_contributions = models.TextField(blank=True)
    technologies = models.ManyToManyField(
        "skills.Skill", through="ProjectSkill", related_name="projects", blank=True
    )
    github_url = models.URLField("GitHub URL", blank=True)
    live_url = models.URLField("live URL", blank=True)
    api_docs_url = models.URLField("API docs URL", blank=True)
    status = models.CharField(
        max_length=9, choices=ProjectStatus.choices, default=ProjectStatus.DRAFT
    )
    is_featured = models.BooleanField("featured", default=False)
    display_order = models.PositiveSmallIntegerField(default=0)
    published_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["display_order", "-id"]
        constraints = [
            # choices is only checked by forms and serializers, not by PostgreSQL.
            models.CheckConstraint(
                condition=Q(status__in=ProjectStatus.values),
                name="project_status_valid",
            ),
            models.CheckConstraint(
                condition=Q(is_featured=False) | Q(status=ProjectStatus.PUBLISHED),
                name="project_featured_must_be_published",
                violation_error_message="Only a published project can be featured.",
            ),
            models.CheckConstraint(
                condition=Q(status=ProjectStatus.DRAFT) | Q(published_at__isnull=False),
                name="project_published_has_date",
                violation_error_message="A published project needs a publication date.",
            ),
        ]

    def __str__(self):
        return self.title

    @property
    def cover_image(self):
        """The image on the project's card: its first screenshot, or None."""
        return self.images.first()

    def save(self, **kwargs):
        # Only an empty slug is filled in. Renaming a project keeps its slug,
        # so links that were already shared still work.
        if not self.slug:
            self.slug = self._build_unique_slug()
        super().save(**kwargs)

    def clean_fields(self, exclude=None):
        """
        Also refuse a published project that lacks a required text.

        publish() and Django admin run this. The API has the same check in its
        serializer, because DRF does not run a model's validation.
        """
        super().clean_fields(exclude=exclude)
        if self.status != ProjectStatus.PUBLISHED:
            return
        missing = [
            name
            for name in REQUIRED_TO_PUBLISH
            # A form without the field has no place to show the error. The list page
            # of Django admin is such a form: it edits only the display order.
            if name not in (exclude or []) and not getattr(self, name).strip()
        ]
        if missing:
            raise ValidationError(
                {name: "A published project needs this text." for name in missing}
            )

    def publish(self):
        """
        Show the project to visitors. Publishing it again changes nothing.

        Raises ValidationError, and saves nothing, when a required text is missing or
        a link is not a valid URL.
        """
        if self.status == ProjectStatus.PUBLISHED:
            return
        self.status = ProjectStatus.PUBLISHED
        self.published_at = timezone.now()
        self.full_clean()
        self.save(update_fields=["status", "published_at", "updated_at"])

    def unpublish(self):
        """Hide the project from visitors. Its content stays as it is."""
        if self.status == ProjectStatus.DRAFT:
            return
        self.status = ProjectStatus.DRAFT
        self.is_featured = False
        self.published_at = None
        self.save(update_fields=["status", "is_featured", "published_at", "updated_at"])

    def _build_unique_slug(self):
        """Return "trackpulse", or "trackpulse-2" and so on when that is taken."""
        base = slugify(self.title)[:120] or "project"
        others = Project.objects.exclude(pk=self.pk)
        slug = base
        number = 2
        while slug in RESERVED_SLUGS or others.filter(slug=slug).exists():
            slug = f"{base}-{number}"
            number += 1
        return slug


class ProjectSkill(models.Model):
    """
    Links a project to one of its technologies.

    A plain ManyToManyField would drop the links silently when a skill is deleted.
    PROTECT blocks that until the skill has been removed from every project.
    """

    project = models.ForeignKey(
        Project, on_delete=models.CASCADE, related_name="project_skills"
    )
    skill = models.ForeignKey(
        "skills.Skill", on_delete=models.PROTECT, related_name="project_skills"
    )

    class Meta:
        verbose_name = "technology"
        verbose_name_plural = "technologies"
        constraints = [
            models.UniqueConstraint(
                fields=["project", "skill"], name="project_skill_unique_pair"
            ),
        ]

    def __str__(self):
        return f"{self.skill} in {self.project}"


class ProjectImage(models.Model):
    """A screenshot in a project's case study."""

    project = models.ForeignKey(
        Project, on_delete=models.CASCADE, related_name="images"
    )
    image = models.ImageField(upload_to="projects/")
    caption = models.CharField(max_length=200, blank=True)
    alt_text = models.CharField("alternative text", max_length=200)
    display_order = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["display_order", "id"]

    def __str__(self):
        return self.alt_text


# Deleting a project removes its screenshots without calling their delete(), and
# so does a bulk delete in Django admin. The signal comes every time.
@receiver(post_delete, sender=ProjectImage)
def delete_screenshot_file(instance, **kwargs):
    delete_after_commit(instance.image)
