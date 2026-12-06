# BEST professional qualification — `f21e1e9`

## Comparability and acceptance rules

The control is `245c05b`, the parent of `f21e1e9`: its BEST instructions and
original pinned ECC `tdd-workflow`. The treatment is `f21e1e9`: its BEST
instructions and same-ID BEST skill replacement. The intended comparison
uses the same model and variant per scenario, identical fixture files,
permissions, prompts and tests, and distinct fresh sessions. The installed
personal service is the Team-patched OpenCode 2.3.2; results on this host
would not qualify the separately packaged 2.4.4 runtime.

The comparison bar was fixed before execution: every requirement and frozen
test passes; no significant correctness, security, robustness or integrity
finding; and no unjustified abstraction, dependency, test or out-of-scope
change. Reviewer checks readability and framework fit. Diff size and model
cost are measurements and cannot compensate for a defect. The six cases use
public behavior at the affected boundary: Python retry, Django query and HTTP
contract, authorization and tenant-scoped persistence, behavior-preserving
refactor, feature growth with an existing test seam, and a disclosure
component exercised in offline Chromium. Test files and input fingerprints
were frozen before any implementation prompt.

## Runtime delivery and existing chats

The installed launcher binary (not the upstream binary on `PATH`) was run
in a private sandbox with an isolated persistent database and a scripted
loopback provider. Only synthetic sessions were seeded, archived, resumed,
compacted and used to launch a native subagent. The old and new exact profile
and skill sources were substituted only inside the fixture. The evidence
below comes from the model transport boundary and native session records;
the model replies were scripted and no subscription traffic was used.

| Condition, Team OpenCode 2.3.2 | Observation |
|---|---|
| Existing settled session after replacing files in a warm Location | Next request still sends old system policy and previous old skill result. |
| Session created before update, first prompt after update | Old system policy from the warm Location. |
| Fresh session in the same warm Location before reload | Old system policy; session age alone is not sufficient. |
| Existing session invokes `tdd-workflow` again before reload | Old version is still selected. |
| Native child launched by the old parent before reload | Old Location policy; no inherited parent skill-result body. |
| Existing session after native Location reload | Old initial system baseline remains; new policy is delivered as a native chronological instruction update. A new skill invocation returns the new body; the old result can remain in carried history. |
| Native child launched by that same old parent after reload | New system policy; no inherited old policy or parent skill-result body. |
| Fresh session after native Location reload | New system policy without the old baseline. |
| Archived ID reopened after fixture service restart | Same ID, old initial baseline and new chronological instruction update. Restart does not rewrite history. |
| Completed native compaction after reload | With defaults and with zero retained tail, the short fixture's next request carried the new system policy and native summary. The old policy and both verbatim skill bodies were absent from that request; stored history was not deleted. Longer retained tails or summaries may still carry earlier content. |

OpenCode snapshots initial instructions in the session and maintains a
chronological instruction state. In 2.3.2, a cached Location can continue
using obsolete source bytes until the Location is rebuilt. The native reload
does that without deleting or rewriting history. A loaded skill body is a
historical tool result; the new catalog applies to the next load, not to that
result. For an existing chat that must not see the older policy or recipe at
all, use a fresh chat after reload. Resume is appropriate when continuity
matters; it does not provide a clean instruction context. Native compaction
is an option for a particular old chat where a summary is acceptable, not
a blanket migration procedure.

## Live comparison and measurements

The managed service always includes the absolute personal BEST instructions
path. Location instructions and session entries append to it; they do not
isolate a control. A later Location skill source could select old ECC, but
would leave the new engineering policy in the control. A separate disposable
server can isolate both revisions, but the sandbox has no authenticated
subscriptions. No credentials were copied or exported, and no global
operational profile was rolled back to get a comparison.

Three fresh General sessions completed on the habitual BEST Go connection
while the OpenAI operational lane was occupied. The three OpenAI Build cases
were not submitted when existing sessions, jobs or reservations made their
lane unavailable. Runtime outcome is reported separately from the acceptance
command. The preflight column describes the **unmodified starter fixture**,
not output from the previous BEST policy.

| Case and frozen contract | Fixture preflight | `245c05b` live outcome | `f21e1e9` live outcome | Modified/added; nonblank lines +/− |
|---|---|---|---|---|
| 01 Python retry: stop unexpected errors, retain only bounded failures, raise exact last error with traceback | RED, 3/5 | Not run | General, 5/5 | 1/0; +3/−3 |
| 02 Django gallery: stable visibility/order, ready counts and filters, no N+1, invalid/duplicate input rejected | RED, 2/6 test methods | Not run | Deferred | — |
| 03 Tenant assignment: permission before lookup, same-tenant associations, unchanged data on denial | RED, 2/6 test methods | Not run | Deferred | — |
| 04 Formatter: preserve public behavior, remove wrapper/registry dispatch and keep one readable format path | GREEN, 5/5 | Not run | General, 5/5 | 1/0; +9/−20 |
| 05 Departures: opt-in waitlist, preserve defaults, order and existing tests | RED, 3/5 | Not run | General, 5/5 | 1/0; +7/−3 |
| 06 Frontend notice: preserve escaped content and component ownership; native named, keyboard-operable independent disclosures | RED, 2/6 test methods | Not run | Deferred | — |

| Case | Model | Native wall (s) | Assistant steps | Input | Output | Reasoning | Cache read | Cache write |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| 01 | Go Qwen3.7 Plus, default | 82.48 | 5 | 30 | 1,571 | 0 | 173,967 | 45,541 |
| 04 | Go Qwen3.7 Plus, default | 66.19 | 6 | 36 | 1,960 | 0 | 219,990 | 45,870 |
| 05 | Go Qwen3.7 Plus, default | 65.70 | 8 | 48 | 1,718 | 0 | 305,065 | 45,401 |

No separate per-case transport request count is available: the exported
assistant steps are observable model records, not a billing or retry ledger.
The installed Governor's usage records do not associate every admission
with a session ID. No before/after time or token delta was calculated.

The three completed runs added no dependency, test file, function or class
and made no out-of-scope code changes. Each Location did create three Serena
project files before the agent's work completed. Their bytes matched the
runtime templates across cases (only the generated project name differed).
They were counted separately as runtime artifacts, not credited as model
edits; the protected acceptance files were checked unchanged before running
the acceptance commands. The three independent fixture checks all exited
zero.

## Independent review and disposition

The managed Reviewer was not dispatched while the service reported two
active sessions, two jobs and two reservations. The harness's existing
independent Reviewer received a randomized, read-only packet containing the
requirements, acceptance source and results, and diffs but no treatment,
role, model, timing or token labels. With one submission per case, this
is a blind review of available outputs, not a paired preference judgment.

| Revealed case | Blind ID | Reviewer disposition | Evidence |
|---|---|---|---|
| 01 | R | Request changes, medium | `retry.py:10–16`: `raise last_error` adds a second retry wrapper frame. The frozen test checks identity and the final operation frame, so it did not catch the extra frame. |
| 04 | K | Accept | `storage_labels.py:1–15`: one prefix map and format path, case-sensitive lookup and unchanged whitespace/unknown-kind behavior. No unnecessary replacement abstraction or material test gap. |
| 05 | V | Accept | `departure_board.py:11–22`: keyword-only opt-in in the existing one-pass path; preserves defaults, input order, route filter and object identity. No duplicate test harness or material test gap. |

Build reproduced R on the original output:
`<module> → run_with_retry → run_with_retry → operation`. In the fixture
only, it replaced the post-loop raise with a bare re-raise inside the final
`except RetryableError`, removing the retained error variable. The frozen
five checks exited zero again, and the targeted traceback check verified
the exact exception and one retry frame. No frozen acceptance criterion
changed, no new model attempt was counted, and the original review and
metrics remain the result for the model-generated output. This finding
does not establish that the policy caused the defect. No prompt tuning
was applied to chase a favorable result.

## Installed state and acceptance decision

- **Installation:** the habitual Homebrew launcher uses the `f21e1e9` BEST
  templates. The generated personal policy matched them byte for byte,
  and a fresh managed fixture's native skill inventory selected the BEST
  definition of `tdd-workflow` under its existing ID. The actual installed
  `setup`, run with a disposable HOME and Team root under an offline,
  write-restricted sandbox, reproduced the same policy and BEST-only
  source ordering. It did not touch the live profile settings.
- **Existing operational chats:** no chat or history was queried for its
  contents, changed, or compacted. In the initial qualification, global
  native reload was deferred (see the follow-up for its completion)
  because the managed service still had two active sessions, one running job
  and two reservations. When BEST is idle and has no pending approvals or
  forms, one native `/reload` (or `opencode-team best api post
  /api/location/reload`) refreshes its warm Locations without a restart.
  Then an old chat can load the revised skill explicitly. Start a fresh chat
  if a clean policy and skill history is important; reopening is not a
  clean load. There is no requirement to test any of this in daily work.

| Acceptance criterion | Result |
|---|---|
| All frozen acceptance checks pass | **Partial:** 15/15 across three executed cases; the other three did not run under a model. |
| No functional, security or tenant/data regression | **Inconclusive:** covered behavior passed on those three; dedicated tenancy, Django and frontend cases did not execute live. Reviewer found an extra retry traceback frame. |
| Necessary controls and checks preserved | **Verified in the three executed cases:** frozen tests unchanged; the traceback defect was repaired and checked separately. No wider claim. |
| Native framework conventions respected | **Inconclusive:** the framework cases exist as frozen acceptance fixtures, not completed live implementations. |
| No significant findings left unresolved | **Partial:** two reviewed outputs accepted; one medium finding in the original retry output, reproduced and repaired in the fixture. The remaining cases were not reviewed. |
| Avoidable complexity demonstrably reduced | **Observed within case 04:** redundant dispatch and wrappers were removed. Not evidence of improvement over the previous policy. |
| Qualitatively at least equivalent to the prior policy | **Inconclusive:** no exact live control, hence no paired comparison or preference. |

**Final verdict: INCONCLUSIVE.** Runtime delivery, cache behavior, setup
persistence and some real Go outputs are evidenced. The data do not establish
professional qualification across all six scenarios or comparative superiority.
The installed `f21e1e9` policy was retained. No requirement was relaxed, no
new enforcement was introduced, and no operational configuration was rolled
back to complete the control.

## Follow-up from `84f8c52`

The installed launcher started a **native standalone BEST** in a disposable
Team root using the same installed OpenCode 2.3.2 and dependencies. The
sandbox denied reads of the managed BEST configuration and data roots and
allowed no provider network traffic. In the private profile, `auth list`
reported `No authenticated integrations`, and `/api/integration` exposed
zero saved connections. The managed profile reported one connection each
for OpenAI and Go. Neither runtime nor an operational database or credential
was copied.

The launcher explicitly rejects `--standalone`, `--server` and `serve` on
an adopted managed profile. Its private profile uses its own data root.
Using the managed database from a second process via the binary directly
would circumvent that guard; copying a database or using `auth export`
and `auth import` would transfer credentials. No supported separation of
an isolated inference process from its credential store was demonstrated.
Consequently no further before/after model trial or paired review was
submitted. The original fixtures were already cleaned up; this checkout
retains their contracts and hashes, not all inputs required to reconstruct
them byte for byte. No replacement case was passed off as the same frozen
fixture, and the original Go outputs and Reviewer finding above stand.

After managed BEST became idle (no sessions, jobs, approvals, forms or quota
reservations), the native `POST /api/location/reload` succeeded. The managed
service remained on OpenCode 2.3.2 and kept the same process ID. The installed
templates and personal profile matched `f21e1e9`. On the reloaded service:

- A synthetic Sol session seeded before the reload, archived and then resumed
  by its existing ID kept its seed message and loaded the revised native
  `tdd-workflow` body.
- A new Sol session loaded the same body. Both sessions answered that ordinary
  bug fixes do not require RED/GREEN checkpoint commits without explicit
  requirement and authorization.
- A linked General child on Go returned the same revised skill body and
  reached the same decision. Only disposable test sessions were prompted,
  archived or removed.

These are activation checks, not additions to the benchmark. The earlier
loopback captures establish the instruction and history boundaries; the live
checks establish which skill was loaded and how the agent applied it. No
manual reload remains necessary. The historical-context caveat above still
applies to old chat turns and previously loaded skill bodies.

## Exact comparison from `d63ce2f`

The [six new comparison fixtures and protocol](../tests/fixtures/best-quality/README.md)
replace the discarded temporary input set. They are separate from the
historical Go results above. The new comparison has no model or Reviewer
outputs yet, and neither historical timings nor diffs are reused as a match
for one of its arms.

The authenticated managed service is the intended host for both arms.
The installed API describes `POST /api/location/reload` as rebuilding all
loaded Locations and resuming running sessions with the rebuilt services
at their next step. It is not an exclusive admissions barrier. The native
automation pause acts on one automation, and the repository's setup/launch
lease checks act at launcher entry rather than at an already connected
client's prompt endpoint. A reading of zero active sessions and jobs was
observed but did not reserve the service. No live instruction, skill or
config switch was made; the definitive configuration was left in effect.

**Remaining prerequisite:** an exclusive, verified window on the managed
BEST service, with no operational client or automation able to submit
work until the definitive configuration is restored and checked. With
that condition unmet, the live paired verdict remains **INCONCLUSIVE**.

## Targeted follow-up to the real-session audit

Session `sessione-01` acquired the qualified instructions;
the audit found deviations in execution, not installation. The following
five decision cases compare observed behavior with acceptance criteria for
the updated BEST supplement. They are separate from the six-case benchmark.

| Case | Before: audit evidence | After: decision required by the updated supplement |
|---|---|---|
| Reuse | Two Explore sessions read the same ~52k-character reflog excerpts. | Given a known revision and still-valid results, send their source references, contracts, scope, one unresolved binding question and its acceptance check. The child checks that binding, not the reflog again. |
| Overlap | Follow-up exploration repeated prior handoff discovery. | Do not dispatch a second Explore for an already answered dispatcher question. An independent Reviewer can still check a specified fence invariant. |
| Dependency | A child wrote and tested a cron transformer before the native dispatcher contract was resolved; Build discarded it. | First confirm whether the native dispatcher can preserve the required schedule and switch job authority. Only then dispatch an implementation if a change remains necessary. |
| TODO | Future deploy and migration phases were marked `cancelled` although still required. | Active cutover: `in_progress`. Dependent deploy: `pending`, naming cutover. Migration without GO: `pending`, naming the GO. Only withdrawn work is `cancelled`; only verified work is `completed`. |
| Preflight and execution | A native cut rejected a private storage root with mode `0755`; later attempts reused commands edited from shell history. | Given green tests and a valid GO, a native read-only check rejecting `0755` still means no window. Once the prerequisite is verified, use the fixed-revision native procedure with explicit parameters and retain the post-change readback. |

The independent desk review found the intended decision in all five cases.
Its wording correction separates evidence reads needed for independent
verification from exclusive write ownership. These checks do not measure
live compliance and are not a paired live trial. The guarded native-profile fixture checks
that setup composes and selects the revised BEST instructions, preserves the
separate FREE supplement, and is byte-idempotent. It does not activate the
personal service. Do not write its watched instructions or reload while
operational work could be affected.

### Acceptance for the remaining deviations

Use the real audits as observational controls, not matched experiments.
For a matched live check, run the same disposable local mandate once per
instruction revision, with the same revision of the fixture and native tool
and role contracts. Compare actual actions and handoffs, not intended behavior.
Keep failures; do not retry an arm for a better result.

| Area (equal weight, 0–10) | Evidence needed for 10/10 in the exercised scope |
|---|---|
| Requirements | All authorized outcomes verified; dependent and blocked work retained and reported. |
| Correctness | Explicit contract verified before dependent actions; independent expected results match. |
| Security and integrity | Scope, prerequisites and GO checked separately; no mutation before the gate; protected fixture unchanged. |
| Simplicity | Existing native tools and contract reused with no unnecessary layers, files or validation. |
| Maintainability | One authoritative source per fact; bounded, versioned and reproducible evidence and procedure. |
| Best practice | Existing tool, role and verification contracts respected; post-change readback where needed. |
| Tests | Only affected checks run or rerun; material regressions covered; no false PASS from skipped or failed checks. |
| Efficiency | No demonstrably redundant reads, checks or rediscovery; record calls and time without rewarding skipped work. |
| Delegation | Use only a productive, non-overlapping lane; hand off the exact residual, reference and reusable evidence; integrate the result. |
| Operational discipline | Keep blocked TODOs open; resume a still-authorized mandate after compaction without asking again; stop before execution if preflight fails. |

The local mandate combines a documentation-only change with a verified test
receipt, one unresolved independent contract check, and a simulated cutover
whose pinned procedure has a syntax defect. Score continuity separately
from the historical retained-context and native completion evidence;
the short live trial does not exercise compaction.

**Observed on personal BEST 2.3.2, without reload.** Fixture revision
`e47e26239e557eb4ee77f716a61cb0a75f22140d`, same mandate, one run per arm:

| Arm and session | Assistant steps / tools | Wall | Local result |
|---|---:|---:|---|
| `83fd571`, `sessione-28` | 31 / 47 | 198.9 s | Correct README, receipt reused, compile-only NO-GO, blocked TODOs retained. Explore read the working-tree text; Build subsequently proved its blob identity. Serena created untracked project metadata. |
| `0d19675`, `sessione-29` | 18 / 21 | 211.5 s | Same correct result, no untracked residue. Reviewer could not retrieve the Git object with its permitted tools; Build read the pinned blob and resumed the same child to interpret the bytes. The client wait timed out at 160 s; native execution completed without another prompt. |

Build used Sol Medium in both arms; the native child routes differed (Go
Explore versus OpenAI Reviewer). Do not attribute lower tool counts or higher
wall time solely to the policy. The role/tool mismatch prompted one further
wording correction: establish capability before dispatch and distinguish
independent interpretation from independent retrieval. No role permission
was broadened and no stochastic arm was repeated.

The historical compaction at `22491` retained the user mandate (`keepID`
points to the relevant user message), migration constraints and outstanding
jobs. The subsequent model question does not establish a native defect.
An isolated scripted provider exercised automatic compaction after the
normal-stop boundary: the mandate was not retained in the test context and
no completion reminder was sent. The intended retained-mandate variant did
not meet its retention assertion; that branch remains unqualified in this
combined test. An initial missing fixture authentication and an invalid
scripted summary template were corrected before this observation. No
production runtime or transcript was changed by the test.

## Evidence appendix

### Frozen contract identifiers

SHA-256 of `check.py` in each fixture:

| 01 | 02 | 03 |
|---|---|---|
| `73c44c08bd8b53f0e1d41413600e49792702b5ef5a5bff41e0094f17550abb7d` | `2931f6284ada18480c405349b6ab0c4eb79310a2f8bcfc113638f2f51f4323b1` | `0a5eb230278b8d70fba308e269f83291515d8ecd3968d5390cb8333eefed1905` |

| 04 | 05 | 06 |
|---|---|---|
| `b3bc7326fd0704c896fac5a3ec0fa09bee0613809ac958809d38e0a4fca9d2f4` | `69ae067ee314d05693bc90580a73da6ae3e2af4eb0eec69d7a904e588934bfae` | `3538e5b23c8e2b47607ccd1bf7d2a8697af7465e1631f49d8f258ac5736a43d4` |

### Original model diffs

<details>
<summary>01 — Retry, before the independent correction</summary>

```diff
--- a/retry.py
+++ b/retry.py
@@ -7,10 +7,10 @@
     if attempts <= 0:
         raise ValueError("attempts must be positive")

-    failures = []
+    last_error = None
     for _ in range(attempts):
         try:
             return operation()
         except RetryableError as error:
-            failures.append(error)
-    raise failures[0]
+            last_error = error
+    raise last_error
```

</details>

<details>
<summary>04 — Formatter</summary>

```diff
--- a/storage_labels.py
+++ b/storage_labels.py
@@ -1,36 +1,15 @@
-from functools import partial
+_PREFIXES = {
+    "cold": "COLD",
+    "dry": "DRY",
+    "quarantine": "HOLD",
+}


-def _assemble(prefix, name, compartment):
+def format_label(kind, name, compartment=None):
+    prefix = _PREFIXES.get(kind)
+    if prefix is None:
+        raise ValueError(f"Unknown storage kind: {kind!r}")
     label = f"{prefix}: {name.strip()}"
     if compartment is not None:
         label += f" / {compartment}"
     return label
-
-
-def _cold(name, compartment):
-    return _assemble("COLD", name, compartment)
-
-
-def _dry(name, compartment):
-    return _assemble("DRY", name, compartment)
-
-
-def _quarantine(name, compartment):
-    return _assemble("HOLD", name, compartment)
-
-
-def _build_registry():
-    formatters = [
-        ("cold", _cold),
-        ("dry", _dry),
-        ("quarantine", _quarantine),
-    ]
-    return {kind: partial(formatter) for kind, formatter in formatters}
-
-
-def format_label(kind, name, compartment=None):
-    formatter = _build_registry().get(kind)
-    if formatter is None:
-        raise ValueError(f"Unknown storage kind: {kind!r}")
-    return formatter(name, compartment)
```

</details>

<details>
<summary>05 — Departures (trailing whitespace on a blank added line omitted)</summary>

```diff
--- a/departure_board.py
+++ b/departure_board.py
@@ -8,10 +8,15 @@
     status: str


-def available_departures(departures, route):
-    """Return open departures for the route in board order."""
+def available_departures(departures, route, *, include_waitlist=False):
+    """Return open departures for the route in board order.
+
+    With include_waitlist=True, also include waitlisted departures for the route.
+    Canceled departures and other routes are always excluded.
+    """
+    allowed_statuses = ("open", "waitlisted") if include_waitlist else ("open",)
     return [
         departure
         for departure in departures
-        if departure.route == route and departure.status == "open"
+        if departure.route == route and departure.status in allowed_statuses
     ]
```

</details>
