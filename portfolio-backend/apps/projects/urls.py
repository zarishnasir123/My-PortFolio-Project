from django.urls import path
from rest_framework.routers import SimpleRouter

from .views import (
    AdminProjectImageUploadView,
    AdminProjectImageView,
    AdminProjectViewSet,
    PublicProjectImageView,
    PublicProjectViewSet,
)

router = SimpleRouter()
router.register("projects", PublicProjectViewSet, basename="project")
router.register("admin/projects", AdminProjectViewSet, basename="admin-project")

urlpatterns = [
    path(
        "projects/<slug:slug>/images/<int:pk>/",
        PublicProjectImageView.as_view(),
        name="project-image",
    ),
    path(
        "admin/projects/<slug:slug>/images/",
        AdminProjectImageUploadView.as_view(),
        name="admin-project-image-upload",
    ),
    path(
        "admin/projects/<slug:slug>/images/<int:pk>/",
        AdminProjectImageView.as_view(),
        name="admin-project-image",
    ),
    *router.urls,
]
