"""Zmiana kluczy wierszy tabeli adresacji IPv4 (Projects.ipv4) na angielskie snake_case."""
import json

from django.db import migrations

KEY_MAP = {
    "Numer": "number",
    "Hosty": "hosts",
    "Adres sieci": "network",
    "Pierwszy host": "first_host",
    "Ostatni host": "last_host",
    "Broadcast": "broadcast",
    "Maska": "mask",
    "Prefiks": "prefix",
    "VLAN": "vlan",
}


def _convert(apps, mapping):
    Projects = apps.get_model("api", "Projects")
    for project in Projects.objects.exclude(ipv4=None):
        rows = project.ipv4
        if isinstance(rows, str):
            try:
                rows = json.loads(rows)
            except json.JSONDecodeError:
                continue
        if not isinstance(rows, list):
            continue

        project.ipv4 = [
            {mapping.get(key, key): value for key, value in row.items()} if isinstance(row, dict) else row
            for row in rows
        ]
        project.save(update_fields=["ipv4"])


def forwards(apps, schema_editor):
    _convert(apps, KEY_MAP)


def backwards(apps, schema_editor):
    _convert(apps, {new: old for old, new in KEY_MAP.items()})


class Migration(migrations.Migration):

    dependencies = [
        ("api", "0023_projectshare"),
    ]

    operations = [
        migrations.RunPython(forwards, backwards),
    ]
