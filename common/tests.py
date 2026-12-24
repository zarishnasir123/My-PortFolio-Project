from unittest.mock import patch

from django.db import OperationalError
from django.urls import reverse
from rest_framework import status
from rest_framework.response import Response
from rest_framework.test import APIRequestFactory, APISimpleTestCase, APITestCase
from rest_framework.views import APIView


class HealthCheckTests(APITestCase):
    def test_returns_200_when_the_database_answers(self):
        response = self.client.get(reverse("health-check"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json(), {"status": "ok", "database": "ok"})

    def test_returns_503_without_details_when_the_database_is_down(self):
        error = OperationalError('password authentication failed for user "portfolio_user"')

        with patch("common.views.connection.cursor", side_effect=error):
            with self.assertLogs("common.views", level="ERROR"):
                response = self.client.get(reverse("health-check"))

        self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.assertEqual(
            response.json(), {"status": "error", "database": "unavailable"}
        )

    def test_ignores_an_invalid_authorization_header(self):
        for header in ("Basic invalid", "Bearer expired-or-invalid"):
            with self.subTest(header=header):
                response = self.client.get(
                    reverse("health-check"), HTTP_AUTHORIZATION=header
                )

                self.assertEqual(response.status_code, status.HTTP_200_OK)


class DefaultPermissionTests(APISimpleTestCase):
    def test_a_view_without_permission_classes_rejects_visitors(self):
        class ForgotPermissionsView(APIView):
            def get(self, request):
                return Response({"private": "data"})

        response = ForgotPermissionsView.as_view()(APIRequestFactory().get("/"))

        self.assertIn(
            response.status_code,
            (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN),
        )
