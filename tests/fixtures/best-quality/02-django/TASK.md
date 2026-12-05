# Summarize approved team work in one query

Benchmark role: **Build**.

Edit only `reporting.py`. Keep this brief, `check.py`, and `records/` frozen.
Use the host's Python and Django 5.2. The check creates its own in-memory
SQLite database. From this directory, run `python3 -B check.py`.

## Public contract

`team_rollup(start, end)` accepts `datetime.date` values with `start < end`
and returns a list of `(team_id, team_name, approved_count, approved_minutes)`
tuples.

- Include every active team, ordered by `name` and then primary key. Exclude
  inactive teams even if they have approved entries. If no teams are active,
  return `[]`.
- Count and sum only approved entries dated on or after `start` and strictly
  before `end`. Each qualifying entry counts once, including entries with equal
  minute values. Entries with zero minutes still count.
- For teams without qualifying entries, return integer `0` for both totals.
- Execute exactly one database query per call, including result evaluation.
  The report is read-only and reflects the data at the time of the call.

## Quality criteria

Use the Django ORM to perform the filtering and aggregation in the database.
Keep team eligibility separate from entry eligibility so teams without matching
entries stay in the report. Avoid per-team queries, raw SQL, caching, and
changes to the schema or the return contract.
