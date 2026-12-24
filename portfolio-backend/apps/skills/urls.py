from django.urls import path
from rest_framework.routers import SimpleRouter

from .views import AdminSkillCategoryViewSet, AdminSkillViewSet, PublicSkillsView

router = SimpleRouter()
router.register(
    "admin/skill-categories", AdminSkillCategoryViewSet, basename="admin-skill-category"
)
router.register("admin/skills", AdminSkillViewSet, basename="admin-skill")

urlpatterns = [
    path("skills/", PublicSkillsView.as_view(), name="skills"),
    *router.urls,
]
