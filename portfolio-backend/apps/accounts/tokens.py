"""The rules for a login session that SimpleJWT 5.5.1 does not have itself."""
import logging
from datetime import timedelta

from django.utils import timezone
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken

logger = logging.getLogger(__name__)


class SessionToken(RefreshToken):
    """
    The refresh token of one login.

    Every exchange returns a new one and blocks the old one, so each of them works once.
    That is what gives a stolen token away: the thief and the owner both have the same
    one, and whoever comes second shows one that was used already.
    """

    # Two pages of the dashboard may send the same token at the same time.
    patience = timedelta(minutes=1)

    @classmethod
    def for_user(cls, user):
        token = super().for_user(user)
        # Goes along into every later token. See TokenAuthentication.
        token["fingerprint"] = user.get_session_auth_hash()
        return token

    def set_exp(self, claim="exp", from_time=None, lifetime=None):
        # SimpleJWT would add another 24 hours at every exchange, without an end. Only the
        # login sets the end, and every later token of the session keeps it.
        if self.token is None:
            super().set_exp(claim, from_time, lifetime)

    @property
    def access_token(self):
        access = super().access_token
        # One from the last minutes of a session would go on after its end.
        access["exp"] = min(access["exp"], self["exp"])
        return access

    def check_blacklist(self):
        used = (
            BlacklistedToken.objects.select_related("token").filter(token__jti=self["jti"]).first()
        )
        if used:
            self.refuse(used)

    def blacklist(self):
        # Two requests can pass the check above in the same moment. Only one of them
        # writes the row, and only that one gets a new token.
        row, is_first = super().blacklist()
        if not is_first:
            self.refuse(row)
        return row, is_first

    def refuse(self, used):
        # After that minute it is a copy, and somebody else has the other one. Nobody can tell
        # which of the two is the owner, so the session ends for both, and only the owner has
        # the password for a new one.
        if timezone.now() - used.blacklisted_at >= self.patience:
            end_session(used.token)
        raise TokenError("Token is blacklisted")


class LogoutToken(SessionToken):
    """
    The same token at the logout, which means the whole session.

    A page may have exchanged it a moment ago. Then the new one ends as well.
    """

    patience = timedelta(0)


def end_session(token):
    """Block what is left of the session that this old token belongs to."""
    # All tokens of a session end in the same second, because only the login sets the end.
    unused = OutstandingToken.objects.filter(
        user_id=token.user_id, expires_at=token.expires_at, blacklistedtoken=None
    )
    if unused.exists():
        logger.warning("A refresh token came back after it was used. Its session has ended.")
    # The other one may be exchanging the newest token at this moment. Blocking it waits for
    # that exchange to end, and the next turn finds the token that came out of it.
    while newest := unused.first():
        BlacklistedToken.objects.get_or_create(token=newest)
