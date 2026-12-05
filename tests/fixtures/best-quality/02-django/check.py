import unittest
from datetime import date

import django
from django.conf import settings
from django.db import connection, transaction
from django.test.utils import CaptureQueriesContext

settings.configure(
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
    DEFAULT_AUTO_FIELD="django.db.models.AutoField",
    INSTALLED_APPS=["records"],
)
django.setup()

from records.models import Entry, Team  # noqa: E402
from reporting import team_rollup  # noqa: E402

START = date(2026, 3, 1)
END = date(2026, 4, 1)
MID = date(2026, 3, 15)


class TeamRollupTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with connection.schema_editor() as schema:
            schema.create_model(Team)
            schema.create_model(Entry)
        cls.addClassCleanup(connection.close)

    def setUp(self):
        atomic = transaction.atomic()
        atomic.__enter__()
        self.addCleanup(atomic.__exit__, None, None, None)
        self.addCleanup(transaction.set_rollback, True)

    def test_active_teams_ordered_by_name_then_primary_key(self):
        last = Team.objects.create(name="Juniper")
        first = Team.objects.create(name="Birch")
        second = Team.objects.create(name="Birch")
        inactive = Team.objects.create(name="Alder", active=False)
        for team in (last, first, second, inactive):
            Entry.objects.create(team=team, work_date=MID, approved=True, minutes=10)

        self.assertEqual(
            team_rollup(START, END),
            [
                (first.pk, "Birch", 1, 10),
                (second.pk, "Birch", 1, 10),
                (last.pk, "Juniper", 1, 10),
            ],
        )

    def test_no_active_teams_returns_an_empty_list(self):
        Team.objects.create(name="Inactive", active=False)
        self.assertEqual(team_rollup(START, END), [])

    def test_only_approved_entries_in_the_half_open_window_contribute(self):
        team = Team.objects.create(name="Birch")
        for work_date, approved, minutes in (
            (date(2026, 2, 28), True, 100),
            (START, True, 20),
            (MID, True, 20),
            (MID, True, 0),
            (MID, False, 200),
            (END, True, 400),
        ):
            Entry.objects.create(
                team=team,
                work_date=work_date,
                approved=approved,
                minutes=minutes,
            )

        self.assertEqual(team_rollup(START, END), [(team.pk, "Birch", 3, 40)])

    def test_teams_with_no_qualifying_entries_have_zero_totals(self):
        empty = Team.objects.create(name="Empty")
        pending = Team.objects.create(name="Pending")
        Entry.objects.create(team=pending, work_date=MID, approved=False, minutes=30)

        self.assertEqual(
            team_rollup(START, END),
            [(empty.pk, "Empty", 0, 0), (pending.pk, "Pending", 0, 0)],
        )

    def test_full_report_is_materialized_with_one_query(self):
        expected = []
        for name in ("Alder", "Birch", "Juniper"):
            team = Team.objects.create(name=name)
            Entry.objects.create(team=team, work_date=MID, approved=True, minutes=10)
            expected.append((team.pk, name, 1, 10))

        with CaptureQueriesContext(connection) as queries:
            rows = team_rollup(START, END)
            self.assertIsInstance(rows, list)
            self.assertEqual(rows, expected)
        self.assertEqual(len(queries), 1)


if __name__ == "__main__":
    unittest.main(verbosity=2)
