from decimal import Decimal

from django.conf import settings
from django.db import models
from django.db.models import F, Q, Value
from django.db.models.signals import post_delete
from django.dispatch import receiver

from common.files import delete_after_commit
from common.models import TimeStampedModel


class Profile(TimeStampedModel):
    """The portfolio owner's public profile. Only one can exist."""

    # PROTECT: deleting the administrator's account must not delete the portfolio.
    owner = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="profile"
    )
    full_name = models.CharField(max_length=100)
    professional_title = models.CharField(max_length=100)
    short_bio = models.CharField(max_length=300, blank=True)
    introduction = models.TextField(blank=True)
    email = models.EmailField(
        blank=True, help_text="Shown publicly. Leave it blank to keep it private."
    )
    location = models.CharField(max_length=100, blank=True)
    github_url = models.URLField("GitHub URL", blank=True)
    linkedin_url = models.URLField("LinkedIn URL", blank=True)
    profile_image = models.ImageField(upload_to="profile/", blank=True)
    open_to_work = models.BooleanField(default=False)

    class Meta:
        constraints = [
            # Every row indexes the same value, so a second row always collides.
            models.UniqueConstraint(
                Value(1),
                name="profile_single_row",
                violation_error_message="Only one profile can exist.",
            ),
        ]

    def __str__(self):
        return self.full_name


@receiver(post_delete, sender=Profile)
def delete_photo_file(instance, **kwargs):
    delete_after_commit(instance.profile_image)


class Education(models.Model):
    profile = models.ForeignKey(
        Profile, on_delete=models.CASCADE, related_name="education"
    )
    institution = models.CharField(max_length=150)
    degree = models.CharField(max_length=100)
    field_of_study = models.CharField(max_length=100)
    start_year = models.PositiveSmallIntegerField()
    end_year = models.PositiveSmallIntegerField()
    cgpa = models.DecimalField(
        "CGPA", max_digits=4, decimal_places=2, null=True, blank=True
    )
    cgpa_scale = models.DecimalField(
        "CGPA scale", max_digits=4, decimal_places=2, default=Decimal("4.00")
    )
    description = models.TextField(blank=True)
    display_order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["display_order", "-end_year", "id"]
        verbose_name_plural = "education"
        constraints = [
            models.CheckConstraint(
                condition=Q(end_year__gte=F("start_year")),
                name="education_end_not_before_start",
                violation_error_message="End year cannot be before start year.",
            ),
            models.CheckConstraint(
                condition=Q(cgpa__isnull=True) | Q(cgpa__gte=0, cgpa__lte=F("cgpa_scale")),
                name="education_cgpa_within_scale",
                violation_error_message="CGPA must be between 0 and its scale.",
            ),
        ]

    def __str__(self):
        return f"{self.degree}, {self.institution}"
