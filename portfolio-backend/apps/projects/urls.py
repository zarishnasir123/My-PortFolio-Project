from rest_framework.routers import SimpleRouter

from .views import AdminProjectViewSet, PublicProjectViewSet

router = SimpleRouter()
router.register("projects", PublicProjectViewSet, basename="project")
router.register("admin/projects", AdminProjectViewSet, basename="admin-project")

urlpatterns = router.urls
