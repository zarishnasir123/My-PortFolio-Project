import json
from base64 import urlsafe_b64decode
from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.test import Client, TestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase, APITransactionTestCase
from rest_framework.throttling import SimpleRateThrottle
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken

from common.testing import run_during

from .tokens import SessionToken

User = get_user_model()

PASSWORD = "a-long-test-password"
DASHBOARD_KEY = "k" * 50


def read_token(token):
    """What anybody can read in a token without knowing a key: its middle part."""
    payload = token.split(".")[1]
    return json.loads(urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))


def at_another_time(**difference):
    """SimpleJWT makes its tokens as if it were earlier or later."""
    return patch(
        "rest_framework_simplejwt.tokens.aware_utcnow",
        lambda: timezone.now() + timedelta(**difference),
    )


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

    @override_settings(DASHBOARD_KEY=DASHBOARD_KEY)
    def test_a_stranger_cannot_use_up_the_tries_of_the_owner_in_the_dashboard(self):
        # Both come through the server of the dashboard, so its address is always the same.
        stranger = {"X-Dashboard-Key": DASHBOARD_KEY, "X-Visitor-Address": "198.51.100.7"}
        owner = {"X-Dashboard-Key": DASHBOARD_KEY, "X-Visitor-Address": "198.51.100.8"}
        for _ in range(20):
            self.log_in("owner", "wrong", headers=stranger)

        self.assertEqual(self.log_in("owner", headers=stranger).status_code, 429)
        self.assertEqual(self.log_in("owner", headers=owner).status_code, status.HTTP_200_OK)
        # At the API itself the stranger has no tries left either.
        directly = self.log_in("owner", REMOTE_ADDR="198.51.100.7")
        self.assertEqual(directly.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

    def test_without_the_key_of_the_dashboard_nobody_chooses_an_address(self):
        for number, (configured, sent) in enumerate(
            ((DASHBOARD_KEY, "a guess"), (DASHBOARD_KEY, "\u0633"), ("", ""), ("", DASHBOARD_KEY))
        ):
            with self.subTest(sent=sent), override_settings(DASHBOARD_KEY=configured):
                answers = [
                    self.log_in(
                        "owner",
                        "wrong",
                        REMOTE_ADDR=f"203.0.113.{number}",
                        HTTP_X_DASHBOARD_KEY=sent,
                        HTTP_X_VISITOR_ADDRESS=f"198.51.100.{visitor}",
                    ).status_code
                    for visitor in range(21)
                ]

                self.assertEqual(answers[-1], status.HTTP_429_TOO_MANY_REQUESTS)

    def test_a_password_is_taken_with_the_spaces_at_its_ends(self):
        self.admin.set_password(" a password with spaces ")
        self.admin.save()

        self.assertEqual(self.log_in("owner", " a password with spaces ").status_code, 200)
        self.assertEqual(self.log_in("owner", "a password with spaces").status_code, 401)

    def test_a_new_password_needs_fifteen_characters(self):
        validate_password("fifteen letters")

        with self.assertRaisesMessage(ValidationError, "at least 15 characters"):
            validate_password("only 14 of all")

    @override_settings(DASHBOARD_KEY=DASHBOARD_KEY)
    def test_every_login_and_every_wrong_password_leaves_a_line_in_the_log(self):
        dashboard = {"X-Dashboard-Key": DASHBOARD_KEY, "X-Visitor-Address": "198.51.100.8"}
        with self.assertLogs("apps.accounts.signals", level="INFO") as logs:
            # Nothing of what was typed is in it: this could be the password.
            self.log_in("a-long-test-pasword", "owner", REMOTE_ADDR="198.51.100.7")
            self.admin.refresh_from_db()
            self.assertIsNone(self.admin.last_login)

            self.log_in("owner", headers=dashboard)
            self.admin.refresh_from_db()
            self.assertIsNotNone(self.admin.last_login)

        self.assertEqual(
            [line.getMessage() for line in logs.records],
            ["Login refused for 198.51.100.7.", "Login from 198.51.100.8."],
        )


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
        self.assertEqual(response.cookies["portfolio_sessionid"]["max-age"], 8 * 60 * 60)

    def test_its_logins_are_in_the_log_too(self):
        with self.assertLogs("apps.accounts.signals", level="INFO") as logs:
            self.log_in("wrong", REMOTE_ADDR="198.51.100.7")
            self.log_in(PASSWORD, REMOTE_ADDR="198.51.100.7")

        self.assertEqual(
            [line.getMessage() for line in logs.records],
            ["Login refused for 198.51.100.7.", "Login from 198.51.100.7."],
        )

    def test_an_open_session_does_not_become_a_login_of_somebody_else(self):
        self.log_in(PASSWORD)
        owner = User.objects.get()
        new = "another-long-password"

        add = self.client.get(reverse("admin:accounts_user_add"))
        set_password = self.client.post(
            reverse("admin:auth_user_password_change", args=[owner.pk]),
            {"usable_password": "true", "password1": new, "password2": new},
        )

        delete = self.client.post(
            reverse("admin:accounts_user_delete", args=[owner.pk]), {"post": "yes"}
        )

        for refused in (add, set_password, delete):
            self.assertEqual(refused.status_code, status.HTTP_403_FORBIDDEN)
        owner.refresh_from_db()
        self.assertTrue(owner.check_password(PASSWORD))
        # The account can still be read, without the stored form of its password.
        for page in (
            reverse("admin:accounts_user_changelist"),
            reverse("admin:accounts_user_change", args=[owner.pk]),
        ):
            answer = self.client.get(page)
            self.assertContains(answer, "owner")
            self.assertNotContains(answer, owner.password)
            # No button either that leads to a refusal.
            for button in (reverse("admin:accounts_user_add"), "../password/", "delete"):
                self.assertNotContains(answer, button)

    def test_a_blocked_token_cannot_be_unblocked(self):
        self.log_in(PASSWORD)

        index = self.client.get(reverse("admin:index"))

        self.assertContains(index, reverse("admin:accounts_user_changelist"))
        self.assertNotContains(index, "token_blacklist")

    def test_the_owner_changes_the_password_by_giving_the_old_one(self):
        self.log_in(PASSWORD)
        new = "another-long-password"

        for old, answer in (("wrong", status.HTTP_200_OK), (PASSWORD, status.HTTP_302_FOUND)):
            response = self.client.post(
                reverse("admin:password_change"),
                {"old_password": old, "new_password1": new, "new_password2": new},
            )
            self.assertEqual(response.status_code, answer)

        self.assertTrue(User.objects.get().check_password(new))


class TokenTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_superuser("owner", "owner@example.com", PASSWORD)

    def setUp(self):
        # The same kind of pair that a login returns.
        refresh = SessionToken.for_user(self.admin)
        self.refresh_token = str(refresh)
        self.access_token = str(refresh.access_token)

    def get_me(self, token):
        return self.client.get(
            reverse("auth-me"), HTTP_AUTHORIZATION=f"Bearer {token}"
        )

    def refresh(self, token):
        return self.client.post(reverse("auth-refresh"), {"refresh": token})

    def test_a_token_says_nothing_about_the_administrator(self):
        # Anybody who holds a token can read it. It is signed and not encrypted.
        for token in (self.access_token, self.refresh_token):
            payload = read_token(token)

            self.assertEqual(
                set(payload), {"token_type", "exp", "iat", "jti", "user_id", "fingerprint"}
            )
            self.assertEqual(payload["user_id"], str(self.admin.pk))
            for private in ("owner", "owner@example.com", PASSWORD, self.admin.password):
                self.assertNotIn(private, str(payload))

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

    def test_a_session_ends_a_day_after_the_login_however_often_it_is_renewed(self):
        login = read_token(self.refresh_token)
        with at_another_time(hours=23, minutes=50):
            pair = self.refresh(self.refresh_token).json()
        renewed, access = read_token(pair["refresh"]), read_token(pair["access"])

        self.assertEqual(login["exp"] - login["iat"], 24 * 60 * 60)
        self.assertGreater(renewed["iat"], login["iat"])
        self.assertEqual(renewed["exp"], login["exp"])
        # Its fifteen minutes would go on after the session.
        self.assertEqual(access["exp"], login["exp"])

    def test_a_used_refresh_token_is_refused(self):
        newest = self.refresh(self.refresh_token).json()["refresh"]

        response = self.refresh(self.refresh_token)

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        # So soon it is the dashboard, which sent it twice. Its session goes on.
        self.assertEqual(self.refresh(newest).status_code, status.HTTP_200_OK)

    def test_a_used_token_that_comes_back_later_ends_its_session(self):
        with at_another_time(minutes=-5):
            another_login = str(SessionToken.for_user(self.admin))
        for number, address in enumerate(("auth-refresh", "auth-logout"), start=1):
            with self.subTest(address=address):
                with at_another_time(minutes=-number):
                    first = str(SessionToken.for_user(self.admin))
                newest = self.refresh(first).json()["refresh"]
                two_minutes_ago = timezone.now() - timedelta(minutes=2)
                BlacklistedToken.objects.update(blacklisted_at=two_minutes_ago)

                with self.assertLogs("apps.accounts.tokens", level="WARNING") as logs:
                    for _ in range(2):
                        again = self.client.post(reverse(address), {"refresh": first})
                        self.assertEqual(again.status_code, status.HTTP_401_UNAUTHORIZED)

                # Whoever has the newest one may be the thief.
                self.assertEqual(self.refresh(newest).status_code, status.HTTP_401_UNAUTHORIZED)
                self.assertEqual(len(logs.output), 1)
                self.assertNotIn("owner", logs.output[0])
        self.assertEqual(self.refresh(another_login).status_code, status.HTTP_200_OK)

    def test_one_token_gives_one_new_session_and_not_two(self):
        # Both requests have passed the check before one of them writes.
        with patch.object(SessionToken, "check_blacklist"):
            answers = [self.refresh(self.refresh_token).status_code for _ in range(2)]

        self.assertEqual(answers, [status.HTTP_200_OK, status.HTTP_401_UNAUTHORIZED])

    def test_the_database_does_not_hold_the_tokens_themselves(self):
        self.refresh(self.refresh_token)

        stored = OutstandingToken.objects.values_list("token", flat=True)

        self.assertEqual(list(stored), ["", ""])

    def test_logout_retires_the_refresh_token(self):
        logout = self.client.post(
            reverse("auth-logout"), {"refresh": self.refresh_token}
        )

        self.assertEqual(logout.status_code, status.HTTP_200_OK)
        self.assertEqual(
            self.refresh(self.refresh_token).status_code, status.HTTP_401_UNAUTHORIZED
        )

    def test_logout_ends_a_session_whose_token_was_exchanged_a_moment_ago(self):
        newest = self.refresh(self.refresh_token).json()["refresh"]

        with self.assertLogs("apps.accounts.tokens", level="WARNING"):
            self.client.post(reverse("auth-logout"), {"refresh": self.refresh_token})

        self.assertEqual(self.refresh(newest).status_code, status.HTTP_401_UNAUTHORIZED)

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
        self.assertEqual(
            self.refresh(self.refresh_token).status_code, status.HTTP_401_UNAUTHORIZED
        )

    def test_an_account_that_is_gone_or_switched_off_opens_nothing(self):
        for change in (
            lambda: User.objects.filter(pk=self.admin.pk).update(is_active=False),
            lambda: User.objects.filter(pk=self.admin.pk).delete(),
        ):
            change()

            self.assertEqual(self.get_me(self.access_token).status_code, 401)
            self.assertEqual(self.refresh(self.refresh_token).status_code, 401)


class OverlappingTokenTests(APITransactionTestCase):
    """Real transactions, so that two requests can meet."""

    def refresh(self, token):
        return APIClient().post(reverse("auth-refresh"), {"refresh": token})

    def test_a_thief_does_not_slip_away_during_an_exchange(self):
        owner = User.objects.create_superuser("owner", password=PASSWORD)
        copied = str(SessionToken.for_user(owner))
        newest = self.refresh(copied).json()["refresh"]
        two_minutes_ago = timezone.now() - timedelta(minutes=2)
        BlacklistedToken.objects.update(blacklisted_at=two_minutes_ago)

        # The owner comes with the used token while the thief exchanges the newest one: it
        # is used already, and the next one is not written yet.
        with self.assertLogs("apps.accounts.tokens", level="WARNING") as logs:
            thief, other = run_during(
                SessionToken, "outstand", lambda: self.refresh(newest), lambda: self.refresh(copied)
            )

        self.assertEqual(thief.status_code, status.HTTP_200_OK)
        self.assertEqual(other.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(len(logs.output), 1)
        last = self.refresh(thief.json()["refresh"])
        self.assertEqual(last.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_a_logout_during_an_exchange_ends_the_session(self):
        owner = User.objects.create_superuser("owner", password=PASSWORD)
        token = str(SessionToken.for_user(owner))

        def log_out():
            return APIClient().post(reverse("auth-logout"), {"refresh": token})

        with self.assertLogs("apps.accounts.tokens", level="WARNING"):
            page, _ = run_during(SessionToken, "outstand", lambda: self.refresh(token), log_out)

        self.assertEqual(page.status_code, status.HTTP_200_OK)
        last = self.refresh(page.json()["refresh"])
        self.assertEqual(last.status_code, status.HTTP_401_UNAUTHORIZED)
