from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken

from .models import User

# Nobody needs these two pages, and on one of them a blocked token could be unblocked.
admin.site.unregister([BlacklistedToken, OutstandingToken])


@admin.register(User)
class AdministratorAdmin(UserAdmin):
    """
    Shows the one administrator. Only `manage.py createsuperuser` makes one.

    Whoever gets hold of an open session of Django admin shall not turn it into a login
    of their own.
    """

    # Without the password: its line has a button to a page that is refused below.
    fieldsets = [(None, {"fields": ["username"]}), *UserAdmin.fieldsets[1:]]

    def has_add_permission(self, request):
        # A second account would survive a new password of the first one, unnoticed.
        return False

    def has_change_permission(self, request, obj=None):
        # Its page for a new password does not ask for the old one. The link "Change
        # password" at the top of Django admin does.
        return False

    def has_delete_permission(self, request, obj=None):
        # After that nobody could log in, until somebody makes an account on the host.
        return False
