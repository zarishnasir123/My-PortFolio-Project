from rest_framework.generics import RetrieveAPIView

from .serializers import AdministratorSerializer


class MeView(RetrieveAPIView):
    """Return the administrator the access token belongs to."""

    serializer_class = AdministratorSerializer

    def get_object(self):
        # JWTAuthentication has already loaded this user from the database.
        return self.request.user
