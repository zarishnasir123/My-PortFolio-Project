from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import Client, TestCase, override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework.throttling import SimpleRateThrottle
from rest_framework_simplejwt.tokens import RefreshToken

User = get_user_model()

PASSWORD = "a-long-test-password"


# Password hashing is slow on purpose, so a fast hasher keeps these logins quick.
@override_settings(PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"])
class LoginTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_superuser(
            "owner", "owner@example.com", PASSWORD
        )

    def log_in(self, username, password=PASSWORD, **extra):
        return self.client.post(
            reverse("auth-login"), {"username": username, "password": password}, **extra
        )

    def test_the_administrator_logs_in_and_reads_their_own_account(self):
        login = self.log_in("owner")

        self.assertEqual(login.status_code, status.HTTP_200_OK)
        self.assertEqual(set(login.json()), {"access", "refresh"})

        me = self.client.get(
            reverse("auth-me"), HTTP_AUTHORIZATION=f"Bearer {login.json()['access']}"
        )

        self.assertEqual(me.status_code, status.HTTP_200_OK)
        self.assertEqual(
            me.json(),
            {"id": self.admin.pk, "username": "owner", "email": "owner@example.com"},
        )

    def test_every_refused_login_gets_the_same_answer(self):
        User.objects.create_user("visitor", password=PASSWORD)
        User.objects.create_superuser("disabled", password=PASSWORD, is_active=False)
        answers = set()

        for reason, username, password in (
            ("wrong password", "owner", "wrong"),
            ("unknown username", "nobody", PASSWORD),
            ("inactive administrator", "disabled", PASSWORD),
            ("not an administrator", "visitor", PASSWORD),
        ):
            with self.subTest(reason=reason):
                response = self.log_in(username, password)

                self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
                answers.add(response.content)

        # A different answer would tell a stranger which usernames exist.
        self.assertEqual(len(answers), 1)

    def test_one_address_gets_twenty_tries_an_hour(self):
        tries = [self.log_in("owner", "wrong").status_code for _ in range(20)]

        refused = self.log_in("owner")
        elsewhere = self.log_in("owner", REMOTE_ADDR="198.51.100.7")

        self.assertEqual(tries, [status.HTTP_401_UNAUTHORIZED] * 20)
        # By now even the right password has to wait, but only from that address.
        self.assertEqual(refused.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertIn(int(refused["Retry-After"]), range(3000, 3601))
        self.assertEqual(elsewhere.status_code, status.HTTP_200_OK)


@override_settings(PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"])
class AdminSiteLoginTests(TestCase):
    """Django admin's own login form, which is not a DRF view."""

    @classmethod
    def setUpTestData(cls):
        User.objects.create_superuser("owner", password=PASSWORD)
        cls.url = reverse("admin:login")

    def log_in(self, password, **extra):
        return self.client.post(
            self.url, {"username": "owner", "password": password}, **extra
        )

    def test_the_form_and_the_api_login_share_one_limit(self):
        on_the_form = [self.log_in("wrong").status_code for _ in range(19)]
        through_the_api = APIClient().post(
            reverse("auth-login"), {"username": "owner", "password": "wrong"}
        )

        refused = self.log_in(PASSWORD)
        page = self.client.get(self.url)
        elsewhere = self.log_in(PASSWORD, REMOTE_ADDR="198.51.100.7")

        # A wrong password shows the form again, which is a 200.
        self.assertEqual(on_the_form, [status.HTTP_200_OK] * 19)
        self.assertEqual(through_the_api.status_code, status.HTTP_401_UNAUTHORIZED)
        # That was the twentieth try. Now even the right password has to wait.
        self.assertEqual(refused.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertIn(int(refused["Retry-After"]), range(3000, 3601))
        self.assertEqual(refused["X-Frame-Options"], "DENY")
        # Opening the form is not a try, and another address is not held up.
        self.assertEqual(page.status_code, status.HTTP_200_OK)
        self.assertEqual(elsewhere.status_code, status.HTTP_302_FOUND)

    def test_only_a_request_that_tries_a_password_counts(self):
        # A page on another site can make the owner's browser send all of these.
        # They must not lock the owner out.
        api_login = reverse("auth-login")
        browser = Client(enforce_csrf_checks=True)
        with self.assertLogs("django.security.csrf"):
            for _ in range(21):
                looked = browser.get(api_login)
                plain_form = browser.post(api_login, {"a": 1})
                foreign_form = browser.post(self.url, {"a": 1})

        on_the_form = self.log_in(PASSWORD)
        # DRF reads this content type as JSON as well, so here the password is tried.
        through_the_api = [
            self.client.post(api_login, "{}", content_type="application/*").status_code
            for _ in range(20)
        ]

        self.assertEqual(looked.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
        self.assertEqual(plain_form.status_code, status.HTTP_415_UNSUPPORTED_MEDIA_TYPE)
        self.assertEqual(foreign_form.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(on_the_form.status_code, status.HTTP_302_FOUND)
        self.assertEqual(
            through_the_api,
            [status.HTTP_400_BAD_REQUEST] * 19 + [status.HTTP_429_TOO_MANY_REQUESTS],
        )

    def test_the_limit_holds_under_the_url_prefix_of_the_host(self):
        answers = [self.log_in("wrong", SCRIPT_NAME="/portfolio") for _ in range(21)]

        self.assertEqual(answers[-1].status_code, status.HTTP_429_TOO_MANY_REQUESTS)

    def test_after_the_limit_was_lowered_the_form_still_answers(self):
        for _ in range(4):
            self.log_in("wrong")

        with patch.dict(SimpleRateThrottle.THROTTLE_RATES, {"login": "2/hour"}):
            refused = self.log_in(PASSWORD)

        self.assertEqual(refused.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertEqual(refused["Retry-After"], "3600")

    def test_the_login_is_kept_in_cookies_with_names_of_their_own(self):
        response = self.log_in(PASSWORD)

        self.assertEqual(response.status_code, status.HTTP_302_FOUND)
        # The host serves other Django sites under the same hostname, and a
        # browser would mix up cookies that share a name.
        self.assertEqual(
            set(response.cookies), {"portfolio_sessionid", "portfolio_csrftoken"}
        )


class TokenTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_superuser("owner")

    def setUp(self):
        # The same kind of pair that a login returns.
        refresh = RefreshToken.for_user(self.admin)
        self.refresh_token = str(refresh)
        self.access_token = str(refresh.access_token)

    def get_me(self, token):
        return self.client.get(
            reverse("auth-me"), HTTP_AUTHORIZATION=f"Bearer {token}"
        )

    def refresh(self, token):
        return self.client.post(reverse("auth-refresh"), {"refresh": token})

    def test_a_request_without_a_token_gets_401(self):
        response = self.client.get(reverse("auth-me"))

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertTrue(response["WWW-Authenticate"].startswith("Bearer"))

    def test_a_django_admin_session_does_not_open_the_api(self):
        self.client.force_login(self.admin)

        response = self.client.get(reverse("auth-me"))

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_a_refresh_token_is_not_accepted_as_an_access_token(self):
        response = self.get_me(self.refresh_token)

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_refreshing_returns_a_new_working_pair(self):
        response = self.refresh(self.refresh_token)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        new = response.json()
        self.assertNotEqual(new["refresh"], self.refresh_token)
        self.assertEqual(self.get_me(new["access"]).status_code, status.HTTP_200_OK)
        self.assertEqual(self.refresh(new["refresh"]).status_code, status.HTTP_200_OK)

    def test_a_used_refresh_token_is_refused(self):
        self.refresh(self.refresh_token)

        response = self.refresh(self.refresh_token)

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_logout_retires_the_refresh_token(self):
        logout = self.client.post(
            reverse("auth-logout"), {"refresh": self.refresh_token}
        )

        self.assertEqual(logout.status_code, status.HTTP_200_OK)
        self.assertEqual(
            self.refresh(self.refresh_token).status_code, status.HTTP_401_UNAUTHORIZED
        )

    def test_losing_administrator_rights_takes_effect_at_once(self):
        User.objects.filter(pk=self.admin.pk).update(is_staff=False)

        self.assertEqual(
            self.get_me(self.access_token).status_code, status.HTTP_403_FORBIDDEN
        )
        self.assertEqual(
            self.refresh(self.refresh_token).status_code, status.HTTP_401_UNAUTHORIZED
        )

    def test_changing_the_password_retires_older_tokens(self):
        self.admin.set_password("another-long-test-password")
        self.admin.save()

        self.assertEqual(
            self.get_me(self.access_token).status_code, status.HTTP_401_UNAUTHORIZED
        )
        # The refresh itself still answers 200, but its access token is refused.
        renewed = self.refresh(self.refresh_token).json()["access"]
        self.assertEqual(
            self.get_me(renewed).status_code, status.HTTP_401_UNAUTHORIZED
        )
