from django.urls import path

from .views import LoginView, LogoutView, MeView, RefreshView

# SimpleJWT's three views switch off the admin-only default themselves:
# someone who is logging in or refreshing has no valid access token to show.
urlpatterns = [
    path("login/", LoginView.as_view(), name="auth-login"),
    path("refresh/", RefreshView.as_view(), name="auth-refresh"),
    path("logout/", LogoutView.as_view(), name="auth-logout"),
    path("me/", MeView.as_view(), name="auth-me"),
]
