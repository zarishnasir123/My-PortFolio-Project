import os
from unittest.mock import patch

from django.core.exceptions import ImproperlyConfigured
from django.test import SimpleTestCase

from .env import env_bool, env_count, env_list, env_required


class EnvHelperTests(SimpleTestCase):
    def test_required_variable_that_is_missing_or_blank_stops_startup(self):
        for environ in ({}, {"DB_PASSWORD": "  "}):
            with self.subTest(environ=environ), patch.dict(os.environ, environ, clear=True):
                with self.assertRaisesMessage(ImproperlyConfigured, "DB_PASSWORD"):
                    env_required("DB_PASSWORD")

    def test_bool_is_true_only_for_the_exact_word_true(self):
        cases = {"True": True, "False": False, "true": False, "1": False, "": False}
        for value, expected in cases.items():
            with self.subTest(value=value), patch.dict(os.environ, {"FLAG": value}):
                self.assertIs(env_bool("FLAG"), expected)

    def test_list_ignores_spaces_and_empty_items(self):
        with patch.dict(os.environ, {"HOSTS": " a.com, b.com ,,"}):
            self.assertEqual(env_list("HOSTS"), ["a.com", "b.com"])

    def test_count_is_a_whole_number_or_the_default(self):
        for value, expected in {"": 0, "  ": 0, "0": 0, " 2 ": 2}.items():
            with self.subTest(value=value), patch.dict(os.environ, {"NUM_PROXIES": value}):
                self.assertEqual(env_count("NUM_PROXIES", 0), expected)
        with patch.dict(os.environ, {}, clear=True):
            self.assertEqual(env_count("NUM_PROXIES", 0), 0)

    def test_count_that_is_not_a_whole_number_stops_startup(self):
        for value in ("-1", "1.5", "one", "\u0661"):
            with self.subTest(value=value), patch.dict(os.environ, {"NUM_PROXIES": value}):
                with self.assertRaisesMessage(ImproperlyConfigured, "NUM_PROXIES"):
                    env_count("NUM_PROXIES", 0)
