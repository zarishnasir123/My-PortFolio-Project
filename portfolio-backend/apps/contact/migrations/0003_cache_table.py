from django.conf import settings
from django.core.management import call_command
from django.db import migrations


def create_cache_table(apps, schema_editor):
    call_command("createcachetable", database=schema_editor.connection.alias, verbosity=0)


def drop_cache_table(apps, schema_editor):
    for cache in settings.CACHES.values():
        if cache["BACKEND"].endswith("DatabaseCache"):
            table = schema_editor.quote_name(cache["LOCATION"])
            schema_editor.execute(f"DROP TABLE IF EXISTS {table}")


class Migration(migrations.Migration):
    """
    Creates the table of Django's database cache. It holds the counters of the
    rate limits for the contact form and the login.

    This does what "manage.py createcachetable" does. As a migration, a plain
    "migrate" is enough, and the step cannot be forgotten on a new database.
    """

    dependencies = [
        ("contact", "0002_dates_match_status"),
    ]

    operations = [
        migrations.RunPython(create_cache_table, drop_cache_table),
    ]
