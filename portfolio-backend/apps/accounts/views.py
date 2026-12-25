from rest_framework.generics import RetrieveAPIView
from rest_framework_simplejwt.views import TokenObtainPairView

from common.throttles import AddressRateThrottle, JSONPostThrottleMixin

from .serializers import AdministratorSerializer


class LoginView(JSONPostThrottleMixin, TokenObtainPairView):
    """SimpleJWT's login, limited per address, so that a password cannot be guessed at speed."""

    throttle_classes = [AddressRateThrottle]
    throttle_scope = "login"


class MeView(RetrieveAPIView):
    """Return the administrator the access token belongs to."""

    serializer_class = AdministratorSerializer

    def get_object(self):
        # JWTAuthentication has already loaded this user from the database.
        return self.request.user
