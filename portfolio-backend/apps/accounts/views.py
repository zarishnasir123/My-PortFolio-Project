from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework.generics import RetrieveAPIView
from rest_framework_simplejwt.serializers import (
    TokenBlacklistSerializer,
    TokenObtainPairSerializer,
    TokenRefreshSerializer,
)
from rest_framework_simplejwt.views import (
    TokenBlacklistView,
    TokenObtainPairView,
    TokenRefreshView,
)

from common.schema import DetailSerializer
from common.throttles import AddressRateThrottle, JSONPostThrottleMixin

from .serializers import (
    AdministratorSerializer,
    LoginSerializer,
    LogoutSerializer,
    RefreshSerializer,
)


@extend_schema(
    request=TokenObtainPairSerializer,
    responses={
        200: TokenObtainPairSerializer,
        401: DetailSerializer,
        429: DetailSerializer,
    }
)
class LoginView(JSONPostThrottleMixin, TokenObtainPairView):
    """
    Log in with username and password.

    The access token works for 15 minutes. The refresh token brings new ones, until 24
    hours after the login. One address has 20 tries an hour, so that a password cannot
    be guessed at speed.
    """

    serializer_class = LoginSerializer
    throttle_classes = [AddressRateThrottle]
    throttle_scope = "login"


@extend_schema(
    request=TokenRefreshSerializer,
    responses={200: TokenRefreshSerializer, 401: DetailSerializer},
)
class RefreshView(TokenRefreshView):
    """
    Get a new pair of tokens.

    The refresh token that was sent stops working, so keep the new one. Whoever sends the
    old one again later ends the whole session, because then somebody has a copy.
    """

    serializer_class = RefreshSerializer


@extend_schema(
    request=TokenBlacklistSerializer,
    responses={200: inline_serializer("LoggedOut", {}), 401: DetailSerializer},
)
class LogoutView(TokenBlacklistView):
    """
    Log out.

    The refresh token stops working at once, the access token within 15 minutes.
    """

    serializer_class = LogoutSerializer


class MeView(RetrieveAPIView):
    """Return the administrator the access token belongs to."""

    serializer_class = AdministratorSerializer

    def get_object(self):
        # TokenAuthentication has already loaded this user from the database.
        return self.request.user
