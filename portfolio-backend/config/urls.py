from django.contrib import admin
from django.urls import include, path, re_path
from drf_spectacular.views import (
    SpectacularJSONAPIView,
    SpectacularRedocView,
    SpectacularSwaggerView,
)

from common.views import HealthCheckView, NotFoundView

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", HealthCheckView.as_view(), name="health-check"),
    path("api/schema/", SpectacularJSONAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(), name="docs"),
    path("api/redoc/", SpectacularRedocView.as_view(), name="redoc"),
    path("api/v1/auth/", include("apps.accounts.urls")),
    path("api/v1/", include("apps.profile.urls")),
    path("api/v1/", include("apps.skills.urls")),
    path("api/v1/", include("apps.projects.urls")),
    path("api/v1/", include("apps.contact.urls")),
    # Anything else under /api/ is a 404 in JSON, like every other answer of the API.
    re_path(r"^api/", NotFoundView.as_view()),
]

# For errors that no view answers. Under /api/ they are JSON as well.
handler400 = "common.errors.bad_request"
handler500 = "common.errors.server_error"
