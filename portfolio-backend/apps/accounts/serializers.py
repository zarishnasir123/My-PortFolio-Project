from django.contrib.auth.signals import user_logged_in
from django.db import transaction
from rest_framework import serializers
from rest_framework_simplejwt.serializers import (
    TokenBlacklistSerializer,
    TokenObtainPairSerializer,
    TokenRefreshSerializer,
)

from .authentication import TokenAuthentication
from .models import User
from .tokens import LogoutToken, SessionToken


class AdministratorSerializer(serializers.ModelSerializer):
    """What the API tells an administrator about their own account."""

    class Meta:
        model = User
        fields = ["id", "username", "email"]


class LoginSerializer(TokenObtainPairSerializer):
    token_class = SessionToken

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        # A password may start or end with a space, and DRF would cut it off.
        self.fields["password"].trim_whitespace = False

    def validate(self, attrs):
        tokens = super().validate(attrs)
        # Django sends this after its own login form, and sets last_login when it arrives.
        user_logged_in.send(sender=User, request=self.context["request"], user=self.user)
        return tokens


class RefreshSerializer(TokenRefreshSerializer):
    token_class = SessionToken

    def validate(self, attrs):
        # SimpleJWT asks this only for access tokens: is the account still there, and is
        # the token from after the last new password? This stands above the transaction,
        # because a stolen token ends its session here, and the refusal must not undo that.
        TokenAuthentication().get_user(self.token_class(attrs["refresh"]))
        # The old token is blocked and the new one written in one step. Between the two
        # end_session would find nothing to block.
        with transaction.atomic():
            return super().validate(attrs)


class LogoutSerializer(TokenBlacklistSerializer):
    token_class = LogoutToken
