from django.contrib import admin
from django.urls import include, path

from common.views import HealthCheckView

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", HealthCheckView.as_view(), name="health-check"),
    path("api/v1/auth/", include("apps.accounts.urls")),
    path("api/v1/", include("apps.profile.urls")),
    path("api/v1/", include("apps.skills.urls")),
    path("api/v1/", include("apps.projects.urls")),
    path("api/v1/", include("apps.contact.urls")),
]
