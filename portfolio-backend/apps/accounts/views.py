from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework.generics import RetrieveAPIView
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer, TokenRefreshSerializer
from rest_framework_simplejwt.views import (
    TokenBlacklistView,
    TokenObtainPairView,
    TokenRefreshView,
)

from common.schema import DetailSerializer
from common.throttles import AddressRateThrottle, JSONPostThrottleMixin

from .serializers import AdministratorSerializer


@extend_schema(
    responses={
        200: TokenObtainPairSerializer,
        401: DetailSerializer,
        429: DetailSerializer,
    }
)
class LoginView(JSONPostThrottleMixin, TokenObtainPairView):
    """
    Log in with username and password.

    The access token works for 15 minutes, the refresh token for 24 hours. One address
    has 20 tries an hour, so that a password cannot be guessed at speed.
    """

    throttle_classes = [AddressRateThrottle]
    throttle_scope = "login"


@extend_schema(responses={200: TokenRefreshSerializer, 401: DetailSerializer})
class RefreshView(TokenRefreshView):
    """
    Get a new pair of tokens.

    The refresh token that was sent stops working, so keep the new one.
    """


@extend_schema(
    responses={200: inline_serializer("LoggedOut", {}), 401: DetailSerializer}
)
class LogoutView(TokenBlacklistView):
    """
    Log out.

    The refresh token stops working at once, the access token within 15 minutes.
    """


class MeView(RetrieveAPIView):
    """Return the administrator the access token belongs to."""

    serializer_class = AdministratorSerializer

    def get_object(self):
        # JWTAuthentication has already loaded this user from the database.
        return self.request.user
