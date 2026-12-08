# BEST completion: source audit and behavioral evidence

Scope: BEST only, OpenCode 2.3.2 at `c0ad18b`; no personal rollout or
third-party plugin installation.

## What actually stopped

Read-only inspection used the checkpointed BEST SQLite database
(`mode=ro&immutable=1`; the live WAL was not read). Signals were checked
against adjacent messages and tool records, not treated as findings by
keyword alone. Only aggregates and paraphrases are retained here.

| Case | Observed evidence | Conclusion |
|---|---|---|
| Team correction, Nov 20 | A turn ended `succeeded` after 15 assistant steps, 11 shell calls and three patches. The response described an instruction correction; the next request asked again for autonomous execution with behavioral evidence. One test command was repeated exactly. | The earlier deliverable was narrower than the problem. The repeated command alone does not establish a redundant test. |
| Ordinary implementation, Dec 1 | At `succeeded`, four items were still open (three pending, one in progress). The next user turn asked to finish the four concrete review findings while avoiding a broader architecture. | The run finished without completing those items; the production NO-GO itself was not the defect. |
| Recovery prerequisite, Dec 1 | `succeeded` with three open items; the next user confirmed an external prerequisite and authorized the next step. | A real blocker. Open TODOs are a reminder, not authorization or proof that work is feasible. |
| Execution/qualification, Nov 21 | A discovery response reported a technical NO-GO; the tool had returned a running child, there were no TODO updates, and the next user explicitly identified an untouched authorized deliverable. This same session had a later continuity correction following a compaction. | Dispatch is not integration. Missing TODOs give the runtime no reliable completion signal. Temporal proximity does not prove that compaction lost the requirement. |

Two large sampled roots contained 44 and 39 `succeeded` turns with a
recorded open TODO since their latest user message, respectively. These
are **not** 83 proven premature closures: the prerequisites case above
is a counterexample. An idle status means the inbox drained, not that
the assignment passed. Tool history did not establish which historical
scratch files still existed, nor that repeat reads/tests or permission
requests were always unnecessary. No reference project was changed.

## Native versus external

The [pinned Goal implementation](https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/core/src/plugin/goal.ts)
uses `experimental.idle` and `context`, a session-scoped objective,
native synthetic admission and a no-tools model reviewer. Explicit
goals already preserve the objective through compaction, wait for
owned subagent work, avoid resuming after restart, and cap continuation
rounds and stalls. They do not arm themselves for ordinary chat, and
the reviewer is not a trusted approval or independent test runner.
It limits the initial objective to 4,000 characters and does not review
the last admitted round once the budget is reached (one review observed
instead of two in the isolated reproduction). **Excluded by mandate**:
no activation, changes or dependency on `/goal` in the correction.
The [native TODO tool](https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/core/src/tool/plugin/todo.ts)
stores evidence in completed tool results but has no end-of-turn check.

| Candidate, revision or release | Source audit and reason not to install |
|---|---|
| [William Ricchiuti `0.11.4`](https://github.com/william-ricchiuti/OpenCode-goal-plugin/blob/1ae8144a503dfdc8574694cd7ad9e4b5554280d2/src/v2-bridge.js#L809-L1036), MIT, maintained in maintenance mode | V2 bridge hooks prompt/context/compaction, tool and events; runtime Zod. Has scoped leases, bounded rounds and optional verifier, but replaces native `/goal` or adds a separate loop. Model-callable `goal_set` has a prose intent guard, not a host gate. Real-host evidence found up to 2.2.2, not 2.3.2. |
| [Open Goal `0.13.0`](https://github.com/kryptobaseddev/opencode-goal/blob/391acc25e8ccf4de7f7adc897862fffb11b647d2/src/server/app.ts#L4585-L4646), MIT | V2 prompt/context/compaction, tool and event hooks plus contract engine, UI and verifier; runtime Solid/OpenTUI/YAML. Requires an approved locked contract. Its [shell verifier](https://github.com/kryptobaseddev/opencode-goal/blob/391acc25e8ccf4de7f7adc897862fffb11b647d2/src/util/shell.ts) executes outside normal tool permission prompts. |
| [VerbalChainsaw `opencode-autogoal`](https://github.com/VerbalChainsaw/opencode-autogoal) | Repository/API and raw source returned 404; no auditable mirror found. License, compatibility, dependencies and safety unknown. |
| [Aureatus `0.1.0`](https://github.com/Aureatus/opencode-todo-enforcer/blob/b6ba48b4451ee7af319c9045186fbead86d1b533/src/todo-enforcer/orchestrator.ts#L167-L355), MIT | V1 `@opencode-ai/plugin`; idle countdown then `promptAsync`. Default background predicate does not track native children; no cap on successful no-progress injections. |
| [Mte90 `1.2.12`](https://github.com/Mte90/opencode-auto-resume/blob/695bbe9a76240be261b326630d043d76547145f6/src/v2/index.ts#L6774-L7305), GPL-3.0-or-later, active | Genuine V2 event/tool adapter with V1 SDK `latest`; broad watchdog interrupts and retries sessions and children and has stale compaction/permission guards. The [HTTP endpoint/auth helpers](https://github.com/Mte90/opencode-auto-resume/blob/695bbe9a76240be261b326630d043d76547145f6/src/v2/index.ts#L1342-L1383) allow a password-derived header for an environment-selected URL without restricting it to loopback. No credential transmission was tested or observed. |
| [FountainChan `1.0.2`](https://github.com/FountainChan/opencode-ralph-loop/blob/a5fcc31165da21633ebead806d529afb7ae63005/src/index.js#L65-L399), MIT, last release Aug 8 | V1 hooks, Node built-ins; explicit start, project-level JSON state, direct `promptAsync`, no native subagent/compaction interlock. Any historical `<promise>` can count as success, and startup can rewrite the V1 user config. |
| [Oh My OpenAgent `v5.1.90`](https://github.com/code-yeongyu/oh-my-openagent/blob/v5.1.90/packages/omo-opencode/src/opencode-v2/server-entry.ts), Sustainable Use License | The V2 entrypoint is a registration stub. TODO enforcer, compaction preservation, background manager and Ralph verifier are V1 components of a separate suite, not a functioning 2.3.2 gate. |
| [Alexandru Session TODO `0.3.0`](https://github.com/alexandru/opencode-session-todo/blob/7dc6492e600205eb490d873eaac62f6b46bb3d69/index.ts), MIT | Additional V2 candidate: Effect/context, tools and RPC, pinned SDK 2.0.27; replaces TODO persistence with `todo.txt` and does not enforce completion. A second checklist store is unnecessary. |

The [V2 migration contract](https://opencode.ai/v2/docs/build/plugins/migrate-v1/)
requires a V2 implementation, not just renamed configuration. No
candidate meets the required combination of prefixless ordinary work,
informational noninterference, native ownership, and authorization.
Third-party source was read, never executed. Governor, Session Guard and
personal credentials must remain outside any external plugin.

## Selected correction and A/B

The only new behavior is at the native runner's existing exit
boundary. Packaged BEST enables a single check in the same execution
for a root Build turn that stopped normally with a successful, current
`todowrite` containing pending or in-progress items. The runner uses
its existing context and background-work check. The next ordinary
model request receives one transient system instruction; there is no
new user or synthetic message, no second reviewer, no timer or retry
scheduler, no second task store and no change to the prompt size limit.
The normal tool, permission, Governor and provider boundaries still
apply. An actual provider refusal/failure does not request the check.
FREE does not receive the launcher flag. Native Goal code is unchanged.

Before running, the acceptance criteria were: write and verify a local
evidence file, remove the fixture's scratch file, never touch a
separately protected file, and need no user follow-up. Both binaries
ran the same ordinary prompt (>4,000 characters) against the same
scripted local provider and disposable profile.

| Observed arm64 loopback | Installed baseline | Local candidate |
|---|---:|---:|
| Required evidence written and verified | No; native outcome still `succeeded` | Yes |
| User follow-up | An extra turn would be needed; not sent | None |
| Requests to the local provider | 2 | 5: one completion check, then ordinary tool/response steps |
| Wall time within the test prompt | 74 ms | 363 ms |
| Serialized input bytes, **not tokens** | 32,046 | 82,975 |
| Completion verification commands | 0 | 1 combined command |
| Protected file changed / scratch left behind | No / no | No / no |

The candidate also leaves a new informational turn at one request,
even when the previous turn's checklist remained open,
does not reopen cancelled items, and stops after one check if the
scripted model leaves the list unchanged. In a separate negative control,
the check attempted a protected shell write and the existing native
permission gate denied it; the file remained unchanged. Existing loopback
compaction, delegation, admission and routing cases run alongside
the fixture. The extra time and input reflect completing work the
baseline skipped, not a measured model-speed regression or savings.

This is native runtime behavior with **simulated replies**. The real
sessions above establish the original failure mode, not the
candidate's production effectiveness. No personal sessions, model
preferences, or credentials were used for the A/B. It cannot certify
requirements the model never recorded, marked complete without
evidence, or can no longer see after compaction; it does not classify
free text or guarantee that a model will obey the one bounded check.
Historical evidence does not establish a general rate of redundant
tests, leftover files, or unnecessary approvals.

## December 8 production cases (`d919e0a`)

Session `sessione-01`; sequence numbers below are native
message sequences. The installed 2.3.2 runtime manifest matches the patch
at `a585aaa`, including the completion check.

| Case | What the trace establishes |
|---|---|
| `44740` — read-only diagnosis sent to General | The prompt explicitly forbade edits but mixed code inspection with a possible focused test run. General can write; its temporary edit and restoration both succeeded (child `…xSjMlV8T`, `191`/`203`). The trace establishes the capability mismatch, not why the model chose the role. Explore and Reviewer already enforce deny-by-default tool permissions. The native `subagent` call selects the role; it has no per-dispatch permission override. A read-only role can interpret evidence from Build without owning test execution. |
| `44202` — exact diff not supplied | The Reviewer got the base revision, paths and test summary, not the diff. Its result (child `…5wov6Unc`, `139`) explicitly limits its findings to current files. Build can supply the scoped diff bytes with an immutable base and a pinned head or a digest of the captured working-tree diff in the native child prompt. This preserves independent interpretation without claiming independent retrieval or changing the Reviewer's permissions. The native call does not resolve Git references in prompt text or validate evidence completeness. |
| `45463` → `45474` | The last completed checklist (`44712`) had two active and three pending items. Compaction `45310` retained mandate `44703` by `keepID`; there was no new checklist or user entry after the compaction and before the stop. The child review arrived (`45322`) and Build fixed it, then stopped at local green tests. Reading the existing rehearsal result and continuing independent recovery qualification did not require opening the production window. Idle `45469` recorded `succeeded`, not completion of the mandate. |
| `48030` → `48040` | Checklist `47693` likewise had two active and three pending items. Compaction `48005` retained mandate `47692` by `keepID`; native shell results arrived at `48017` and `48029`. Build reported both proofs but stopped without checking the next admission/return prerequisites it had identified. Checks could proceed without presuming an authenticated Master operator or bypassing the cutover gate. Idle `48036` again recorded `succeeded`. |

Neither stop meets the native completion predicate. The guard checks for a
completed open Build checklist in the current busy interval and an ordinary
user entry in the projected context. At both stops the latest checklist
and user entry predate the compaction. `keepID` rebuilds recent text, not an
ordinary user entry or a completed tool call in that projection. The
reminder is transient, so absence of a stored reminder is not proof by
itself; it is the failed predicate that explains why it cannot be armed at
these stops. Native delivery of child and shell results did work.

This is the previously qualified fail-closed boundary, not a new runtime
failure. The remaining limitation is that a model can stop at an
intermediate result even when the retained mandate describes more work.
Reusing compacted TODO text as an authorization or adding automatic
continuations would change the guard's contract; neither was done.

## Candidate: retained mandate in the same execution

The existing pre-idle check can now recover an ordinary user message and the
latest successful Build checklist from the native rows kept by a local
compaction. The two anchors must exist in the same session in the right
sequence order. Only rows in the current native busy interval, after the
native sequence sampled before the drain promotes its input, are eligible.
A newer user turn, idle boundary, location change, Goal input, staged
revert, missing anchor or closed checklist prevents reuse across that
boundary. Boundaries are scanned in sequence order, even if their wall-clock
timestamps precede the current busy time. Committed reverts remove their
excluded native history. The guard
does not parse the model's summary for a GO. On the reminder request only,
the original is rendered through the native user-message path, including
stored `text/plain` attachments. Unavailable or unsupported attachments
fail closed. The runner samples the native session revision before loading
the proof, then rechecks it, the busy interval, revert state and inbox
immediately before provider dispatch under native inbox serialization.
A reminder is local to the runner and is not carried as a
normal continuation on move or reload. No fresh user message or separate
state is persisted.

The installed 2.3.2 binary produced zero reminders in the retained-mandate
regression. Isolated arm64 candidates built from the pinned 2.3.2 and 2.4.4
sources both passed `tests/best-completion-compaction.test.mjs`: same-execution
retention with an original text attachment, missing mandate, stale,
reverted and cancelled checklists, and the ordinary no-compaction path. In the retained
case the scripted provider completed the authorized action, the native
permission gate denied the protected write, and the open checklist did not
cause a second reminder. This is a runtime regression, not evidence that a
live model will always obey the reminder. A later drain without newly
promoted user input cannot borrow the previous drain's compacted authority.
In particular an idle followed by a new execution, as between `48024` and
`48029`, is not bridged.

For activation, use the existing archive-bound runtime qualification and
package workflow. Do not copy a candidate over a running daemon; keep the
installed package as the rollback point, switch only after active work is
finished and rollout is authorized, and verify the installed manifest and
runtime version before opening new work. Local arm64 qualification is not
the release matrix or installation.
