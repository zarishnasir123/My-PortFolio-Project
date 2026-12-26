import logging

from django.contrib.auth.signals import user_logged_in, user_login_failed
from django.db.models.signals import pre_save
from django.dispatch import receiver

from common.throttles import AddressRateThrottle

logger = logging.getLogger(__name__)


@receiver(pre_save, sender="token_blacklist.OutstandingToken")
def store_no_token(sender, instance, **kwargs):
    """
    SimpleJWT writes every refresh token into this table, word for word.

    Its id is enough to block it. The text would let in whoever reads the table or a backup.
    """
    instance.token = ""


@receiver(user_logged_in)
def log_login(sender, request, **kwargs):
    """One line for every login, through the API and through Django admin."""
    logger.info("Login from %s.", AddressRateThrottle().get_ident(request))


@receiver(user_login_failed)
def log_refused_login(sender, request=None, **kwargs):
    """One line for a wrong password. Not the name: some people type the password there."""
    if request is not None:
        logger.info("Login refused for %s.", AddressRateThrottle().get_ident(request))
