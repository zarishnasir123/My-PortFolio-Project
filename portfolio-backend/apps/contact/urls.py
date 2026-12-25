from django.urls import path
from rest_framework.routers import SimpleRouter

from .views import AdminMessageViewSet, ContactView

router = SimpleRouter()
router.register("admin/messages", AdminMessageViewSet, basename="admin-message")

urlpatterns = [
    path("contact/", ContactView.as_view(), name="contact"),
    *router.urls,
]
