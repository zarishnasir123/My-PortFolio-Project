from django.contrib import admin

from .models import Skill, SkillCategory


@admin.register(SkillCategory)
class SkillCategoryAdmin(admin.ModelAdmin):
    list_display = ["name", "display_order"]
    list_editable = ["display_order"]


@admin.register(Skill)
class SkillAdmin(admin.ModelAdmin):
    list_display = ["name", "category", "display_order"]
    list_editable = ["display_order"]
    list_filter = ["category"]
    list_select_related = ["category"]
    # Also powers the skill search box in the project form.
    search_fields = ["name"]
