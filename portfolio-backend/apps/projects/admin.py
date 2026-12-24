from django.contrib import admin
from django.db import models

from .models import Project, ProjectSkill


class ProjectSkillInline(admin.TabularInline):
    model = ProjectSkill
    extra = 1
    autocomplete_fields = ["skill"]


@admin.register(Project)
class ProjectAdmin(admin.ModelAdmin):
    list_display = ["title", "status", "is_featured", "display_order", "updated_at"]
    list_editable = ["display_order"]
    list_filter = ["status", "is_featured"]
    search_fields = ["title", "short_description"]
    # Publishing and featuring follow their own rules, so this form only shows them.
    readonly_fields = ["status", "is_featured", "published_at"]
    # cover_image is left out until uploaded files are validated.
    fieldsets = [
        (None, {"fields": ["title", "slug", "short_description", "display_order"]}),
        (
            "Case study",
            {
                "description": "Plain text or Markdown.",
                "fields": [
                    "full_description",
                    "problem_statement",
                    "solution",
                    "architecture",
                    "key_features",
                    "technical_challenges",
                    "personal_contributions",
                ],
            },
        ),
        ("Links", {"fields": ["github_url", "live_url", "api_docs_url"]}),
        ("Publication", {"fields": ["status", "is_featured", "published_at"]}),
    ]
    inlines = [ProjectSkillInline]
    # A link typed without a scheme becomes https, not http.
    formfield_overrides = {models.URLField: {"assume_scheme": "https"}}
