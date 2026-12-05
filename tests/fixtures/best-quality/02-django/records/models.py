from django.db import models


class Team(models.Model):
    name = models.CharField(max_length=60)
    active = models.BooleanField(default=True)


class Entry(models.Model):
    team = models.ForeignKey(Team, on_delete=models.CASCADE, related_name="entries")
    work_date = models.DateField()
    approved = models.BooleanField(default=False)
    minutes = models.PositiveIntegerField()
