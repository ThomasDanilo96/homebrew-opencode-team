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
