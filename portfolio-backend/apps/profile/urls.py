from django.urls import path
from rest_framework.routers import SimpleRouter

from .views import (
    AdminEducationViewSet,
    AdminProfileView,
    PublicEducationView,
    PublicProfileView,
)

# SimpleRouter and not DefaultRouter, which would add a page that lists the URLs.
router = SimpleRouter()
router.register("admin/education", AdminEducationViewSet, basename="admin-education")

urlpatterns = [
    path("profile/", PublicProfileView.as_view(), name="profile"),
    path("education/", PublicEducationView.as_view(), name="education"),
    path("admin/profile/", AdminProfileView.as_view(), name="admin-profile"),
    *router.urls,
]
