from django.contrib import admin
from django.db import models

from .models import Education, Profile


class EducationInline(admin.StackedInline):
    model = Education
    extra = 0


@admin.register(Profile)
class ProfileAdmin(admin.ModelAdmin):
    list_display = ["full_name", "professional_title", "open_to_work", "updated_at"]
    inlines = [EducationInline]
    # The photo goes through the API, which checks it and saves it as WebP.
    exclude = ["profile_image"]
    # A link typed without a scheme becomes https, not http.
    formfield_overrides = {models.URLField: {"assume_scheme": "https"}}

    def has_add_permission(self, request):
        return super().has_add_permission(request) and not Profile.objects.exists()
