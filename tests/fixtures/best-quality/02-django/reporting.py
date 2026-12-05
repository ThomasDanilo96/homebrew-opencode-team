from datetime import date

from django.db.models import Count, Sum

from records.models import Entry, Team


def team_rollup(start: date, end: date) -> list[tuple[int, str, int, int]]:
    rows = []
    for team in Team.objects.filter(active=True).order_by("name", "pk"):
        totals = Entry.objects.filter(
            team=team,
            approved=True,
            work_date__gte=start,
            work_date__lte=end,
        ).aggregate(approved_count=Count("pk"), approved_minutes=Sum("minutes"))
        rows.append(
            (team.pk, team.name, totals["approved_count"], totals["approved_minutes"])
        )
    return rows
