from django.contrib.auth.models import AbstractUser


class User(AbstractUser):
    """
    The portfolio administrator's account.

    It adds nothing to Django's own user yet. It exists from the first migration
    because swapping AUTH_USER_MODEL later means repairing the schema by hand.
    """
