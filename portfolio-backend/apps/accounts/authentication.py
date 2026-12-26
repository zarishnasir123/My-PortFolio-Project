from django.utils.crypto import constant_time_compare
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import AuthenticationFailed


def is_active_administrator(user):
    """
    Decide who gets tokens. SimpleJWT asks this at login and at every refresh.

    At login, user is None when the username or the password was wrong.
    """
    return user is not None and user.is_active and user.is_staff


class TokenAuthentication(JWTAuthentication):
    """
    Finds the user of a token, and refuses a token from before the last new password.

    Every token carries a fingerprint, the one that Django also uses for its own sessions.
    It is made of the stored password hash and of SECRET_KEY, so it changes with every new
    password, and it tells nobody anything about it.
    """

    def get_user(self, validated_token):
        user = super().get_user(validated_token)
        fingerprint = validated_token.get("fingerprint", "")
        if not constant_time_compare(fingerprint, user.get_session_auth_hash()):
            raise AuthenticationFailed("The password has been changed.", code="password_changed")
        return user
