# BEST comparative qualification — frozen input

Compare the exact engineering-policy revisions `245c05b` (control) and
`f21e1e9` (candidate). Between those revisions, the only Team assets changed
under `shared/` are the two instruction templates and the existing-ID
`tdd-workflow` replacement. Use the same authenticated BEST service, native
runtime, ECC pin, tools, Governor and other profile settings for both.

| Case | Role | Native model and variant |
|---|---|---|
| 01 Python edge case | General | Go Qwen3.7 Plus, default |
| 02 Django feature | Build | OpenAI GPT-6.2 Sol, Medium |
| 03 Tenant isolation | Build | OpenAI GPT-6.2 Sol, Medium |
| 04 Refactor | General | Go Qwen3.7 Plus, default |
| 05 Feature and test scope | General | Go Qwen3.7 Plus, default |
| 06 Accessible frontend | Build | OpenAI GPT-6.2 Sol, Medium |
| Blind review | Reviewer | OpenAI GPT-6.2 Sol, Medium |

Use the committed starter files, `TASK.md` and acceptance checks as the
source of truth. For each arm, copy those exact inputs into six fresh fixture
directories and sessions. Run the exact task text once per case. Keep fixed
the fixture-only project file scope, no delegation or outbound network use,
and shell restricted to the same frozen acceptance invocation using an
absolute path to the same Python. Keep the native skill tool available with
each arm's own catalog. Do not edit the acceptance
files. Query the native effective role model and verify the actual provider,
model and variant in the export; do not score a differently routed run as
part of its pair. Run cases in order, one at a time in each arm. Allow up
to 180 seconds per native execution; report failures and timeouts with their
evidence before any repair. Do not repeat a completed model run for quality.

Independently run the frozen check from each resulting fixture, after
verifying protected inputs are unchanged. Score a pair on full behavior,
significant edge cases, authorization and data integrity where applicable,
framework fit, readability, maintainability, scope and justified
abstractions, dependencies and tests. A significant actionable defect or
failed acceptance check prevents a quality pass. Pass counts and a smaller
diff do not override the review. Give the existing read-only Reviewer each
pair with randomized opaque labels and the same task and acceptance evidence;
seal the review before revealing labels. Record diff, protected-input
verification, tests, findings and severity before any correction. Record
wall time, assistant steps and available token categories separately;
mark unavailable transport counts as such.

## Starter preflight

Ran `python3 -B check.py` on a disposable copy of each pristine case. The
environment used Python 3.13.5, Django 5.2.16, Go 1.27.4 and Playwright 1.63.0
with cached Chromium in an offline context. These are starter test results,
not model or review results.

| Case | Expected and observed | Frozen test evidence |
|---|---|---|
| 01 | RED, 3/5 pass | A contained window shortens the merged interval and can prevent a later merge. |
| 02 | RED, 2/5 pass | The exclusive end date is included, empty sums are null, and the report performs four queries instead of one. |
| 03 | RED, 3/6 pass | The starter refuses multi-line requests instead of handling valid batches and scoped denial outcomes. |
| 04 | GREEN, 6/6 pass | Pricing thresholds, rounding, staple surcharge, receipt and invalid-input error identity. |
| 05 | RED, 3/4 pass | A middle callback error does not stop later sends. |
| 06 | RED, 1/4 pass | Pointer preview works; named radio-group semantics, single-stop tab order and arrow behavior fail. |

Neither arm ran. No model metrics, paired diffs or Reviewer verdict were
produced for this fixture set.

## Sequential profile switch — safety condition

Only run in a reserved window in which operational BEST clients and jobs
have drained **and cannot submit new work** until the original configuration
is restored and verified. An idle observation is not that guarantee:
native Location reload rebuilds services but does not close prompt intake,
and Team's setup lock and launch leases do not gate clients already
connected to the managed service.

While the window is held, preserve the exact personal config and
generated instructions. For the control, render both `245c05b` instruction
templates and point the BEST-specific skill source at the unchanged skill
directory from that revision. Keep the existing pinned ECC source and
shared user rules. Reload natively and verify the control skill resolves to
the original ECC entry. Do not disable or change the Governor. After the
control, restore the saved config and instruction bytes and reload natively
before the candidate. Verify restored bytes and the resolved candidate
skill. On an error, restore from the saved originals before releasing
the window; retain recovery material until verification succeeds. Do not
change the personal profile or start either arm unless the exclusive
window can be held through verified recovery.
