from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.db.models import ProtectedError
from django.test import TestCase

from .models import Skill, SkillCategory


class SkillRulesTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.category = SkillCategory.objects.create(name="Databases")
        Skill.objects.create(category=cls.category, name="PostgreSQL")

    def test_a_category_rejects_the_same_skill_in_other_letter_case(self):
        duplicate = Skill(category=self.category, name="postgresql")

        with self.assertRaisesMessage(ValidationError, "already has a skill with this name"):
            duplicate.full_clean()
        with self.assertRaisesMessage(IntegrityError, "skill_unique_name_in_category"):
            with transaction.atomic():
                duplicate.save()

    def test_another_category_may_use_the_same_name(self):
        tools = SkillCategory.objects.create(name="Tools")

        skill = Skill(category=tools, name="PostgreSQL")
        skill.full_clean()
        skill.save()

        self.assertEqual(Skill.objects.filter(name="PostgreSQL").count(), 2)

    def test_a_category_with_skills_cannot_be_deleted(self):
        with self.assertRaises(ProtectedError):
            self.category.delete()
