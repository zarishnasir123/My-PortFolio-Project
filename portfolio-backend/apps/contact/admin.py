from django.contrib import admin

from .models import ContactMessage


@admin.register(ContactMessage)
class ContactMessageAdmin(admin.ModelAdmin):
    """Messages can be read or deleted here, but not written or edited."""

    list_display = ["subject", "name", "email", "status", "created_at"]
    list_filter = ["status"]
    search_fields = ["subject", "name", "email"]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False
