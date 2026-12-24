from rest_framework import serializers

from .models import User


class AdministratorSerializer(serializers.ModelSerializer):
    """What the API tells an administrator about their own account."""

    class Meta:
        model = User
        fields = ["id", "username", "email"]
