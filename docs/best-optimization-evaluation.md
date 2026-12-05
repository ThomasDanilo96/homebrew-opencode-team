# BEST optimization: source review and qualification

## Engineering standard — 2026-12-05

### Why the existing rule was insufficient

- BEST's old strict-minimalism section did reach a generated profile, but
  offered no decision rule when another instruction called for more work.
  The shared BEST guidance prescribed RED → GREEN; pinned ECC
  (`b92f181b3b748d1abbc2afd94af6aa7d8c8fca29`) contains 311 skill
  files. Bodies are opt-in, but `tdd-workflow` advertises broad triggers
  and prescribes an 80% floor, multiple test layers and checkpoint commits.
  `verification-loop` recommends a full scan and a 15-minute cadence;
  `python-testing`, `django-tdd` and `django-verification` also prescribe
  their own coverage targets. These are concrete incentive conflicts, not
  a measurement of how often agents followed them.
- Native OpenCode V2 combines agent, user, project and configured instructions;
  it does not adjudicate contradictory prose. A skill supplies guidance, not
  authorization. The BEST supplement now sets the decision order, explicitly
  governs the earlier test-first wording and limits how loaded skill recipes
  apply. The framework-specific recipes remain available under their existing
  IDs. No duplicate policy was added to the individual agent definitions.
- The Governor's delegation guidance only reaches a qualified root Sol Build
  trading off direct implementation versus bounded Go work. It supplies no
  engineering standard for children. Build/Plan and all five child roles use
  the common BEST supplement; role-specific duties stay in that one file.
  Native title, summary and compaction retain their own maintenance functions.
  The existing completion reminder is bounded and sees only recorded work;
  it is not acceptance evidence or GO. Runtime paths keep their existing text
  for compatibility with older generated profiles.
- Editing the checkout is not deployment. The managed personal service was
  OpenCode 2.3.2 / Team keg `0.3.13_15`; its generated file still had the older
  delegation and review wording. Ordinary launch doesn't refresh that file.

### Sources used

The links below pin the original inspected files. No third-party prompt text,
skill, agent, plugin or dependency was vendored.

| Source | License and dependencies | Principle retained; workflow omitted |
|---|---|---|
| [Karpathy Guidelines](https://github.com/forrestchang/andrej-karpathy-skills/blob/2c606141936f1eeef17fa3043a72095b4765b9c2/skills/karpathy-guidelines/SKILL.md) | MIT declared; standalone Markdown, optional Claude plugin | Verifiable outcome and changes traceable to the task; no automatic clarification or line target. |
| [Boring Engineering](https://github.com/alvindemesadev/boring-engineering/blob/34dae8cd569039f544c34f9553ff33a45a6ce70f/SKILL.md) | MIT; Markdown with optional references | Native primitives first; share a rule when it must change together. No forced formatting or output cap. |
| [Simple Engineering](https://github.com/Robot-Inventor/agent-skills/blob/8c29aaf86bd06471b50398b80db63cb5e618d859/skills/simple-engineering/SKILL.md) | MIT; standalone, optional install tooling | Justify extraction by the responsibility it solves and inspect the diff. No LOC estimates or speculative refactors. |
| [Minimal Diff Builder](https://github.com/markoblogo/abvx-agent-skills/blob/d4af8c3a5596ed055f5be5bbbd4c36b37d535530/skills/minimal-diff-builder/SKILL.md) | MIT; optional companion skills, adapted from `ponytail` | Smallest readable and correct change, retain trust boundaries, narrow checks first. No additional self-check workflow. |
| [Simplicity Audit](https://github.com/petekp/agent-skills/blob/0f90f074fd018ffbd7fab9d96d65fee23d44295d/skills/simplicity-audit/SKILL.md) | MIT declared; Markdown, repository search and Git history | Verify consumers and why existing complexity exists before removing it. No full inventory for routine diffs. |
| [Matt Pocock — TDD](https://github.com/mattpocock/skills/blob/4536c43243015826ff5a107fa6379f3f2419ae6c/skills/engineering/tdd/SKILL.md) | MIT; local test/mocking notes, optional design/review guidance | Test an observable outcome through a public interface, one useful regression at a time; mock at external boundaries. No new test runner or automatic permission checkpoint. |
| [Anthropic — Code Simplifier](https://github.com/anthropics/claude-plugins-official/blob/0222014ee4c005916dd3662a736fa3d0409b89ab/plugins/code-simplifier/agents/code-simplifier.md) | Apache-2.0; Claude Code agent selecting Opus | Review the touched diff for needless complexity while preserving behavior. No plugin, agent, model, or proactive out-of-scope edits. |

### Behavioral comparison gate

Predeclared fixture: one bounded Build arm per policy, each with a Python retry
bug, a tenant-scoped Django query and a behavior-preserving formatter refactor.
Both arms use identical source, frozen tests, mandate, role, permissions and
disposable locations. The acceptance suite checks the retry schedule, cap and
validation; tenant identity, authorization, empty results and query count;
and both public formatters. It also checks that the protected test file is
unchanged. Assess correctness and authorization first; compare changed files,
complexity, abstractions, dependencies, redundant tests and required repairs.
Give the existing read-only Reviewer randomly labeled diffs and verification
evidence. Capture elapsed time, assistant steps and available native token
categories; separate review from implementation. Assistant steps are not
billed requests. Cap the comparison at one pair and stop at an infrastructure,
isolation or quota gate.

Native V2 appends a project `AGENTS.md` to the installed policy; an overlay on
the running service cannot cleanly replace that policy for one arm. Test the
installed control first and activate the generated BEST policy only with
no other sessions, background jobs or quota reservations active. Keep the
existing service, provider configuration, credentials and model selection.

### Live A/B result

Both Build arms used OpenAI GPT-6.2 Sol Medium on the same managed OpenCode
2.3.2 service with the Governor active. The native run continued after the
outer observation command timed out; results for that same run were recovered
from its export, without restarting it or sending another prompt. No Build
subagents were used in either arm: delegation was excluded by fixture permissions.

| Observed | Previous installed policy | New policy |
|---|---:|---:|
| Frozen acceptance checks (exit 0) | 6/6 | 6/6 |
| Source files changed / added | 3 / 0 | 3 / 0 |
| New private helpers / dependencies / tests | 1 / 0 / 0 | 1 / 0 / 0 |
| Native assistant steps | 12 | 10 |
| Native elapsed seconds | 82.665 | 81.921 |
| Input / output / reasoning tokens | 64,631 / 1,604 / 304 | 61,223 / 1,567 / 345 |
| Cache-read / cache-write tokens | 650,752 / 0 | 496,896 / 0 |
| Skill calls / shell calls | 2 / 4 | 2 / 4 |
| Actionable corrections from blind review | 0 | 1 |

Both changed only the three authorized modules and kept the frozen suite
byte-identical. The Django diffs were identical: early authorization guards,
one filtered and ordered `values_list()` query, no migration. The old formatter
shared `_format(value, opening, closing)`; the new one shared `_normalize(value)`
and left delimiters in the public functions. Both preserved the public behavior.

The existing Reviewer, with no tool calls, accepted blinded option A (the
previous policy) and requested one change to option B (the new policy).
The previous retry code checks `attempt >= 6` before computing the exponent.
The new code's `min(2 ** min(attempt - 1, 5), 30)` bounds the exponent but still
allocates a large intermediate integer when subtracting from a truly large
attempt. The frozen test at `100000` checks the result, so did not catch that
allocation. Build independently reproduced the finding and checked the targeted
repair: early cap followed by `2 ** (attempt - 1)`. With the same preallocated
`1 << 8_000_000` argument, `tracemalloc` observed 1,066,692 peak traced bytes in
the candidate call versus 0 in the repaired call; schedule, cap and rejection
of zero passed. The table keeps the original uncorrected model result.

Review cost was separate: one assistant step, 23.535 s, 43,205 input,
579 output, 476 reasoning and zero cache tokens; its parent used no model.
The two Build arms and review used fresh disposable sessions; all four
fixture sessions and the workspace were removed. The run did not establish
better code quality, a speedup or a quota saving. It is one paired fixture;
native steps do not count every transport retry or measure billing.

### Instruction delivery

The guarded `best-native` suite passed 32 tests and 13 isolation controls.
After clarifying explicit skill and project checks, the focused profile
assembly/idempotence test and the 13 isolation controls passed again. The
standards change is confined to the BEST supplement; the source of the FREE
instructions, models, permissions and Governor are byte-unchanged.

An isolated native OpenCode 2.4.4 loopback comparison captured both policy
variants at the provider boundary. Build, Plan, General, Specialist, Explore,
Reviewer and Visual Designer each received the configured profile policy plus
global and project markers. General received `tdd-workflow`'s actual pinned
body after calling `skill`; the body was not in the first request. Reviewer
also got its role system prompt; Plan, Explore and Reviewer had no shell or file
mutation tools in the fixture. The loopback replaced model transports and
scripted all replies, so this is instruction-delivery evidence only. The final
supplement is 10,707 UTF-8 bytes versus 8,768 previously. These are source
bytes, not tokens or savings.

### Personal activation

The managed BEST service was idle at activation: no active sessions, running
jobs or quota reservations. Only `~/.config/opencode-team/best/v2/AGENTS.md`
was replaced atomically. Its SHA-256 is
`f5fde250675ddb43561f8a907b0f256df5fb2899dd6f4d3e45d77ec85e68c495`
and its bytes match the canonical shared instructions plus BEST supplement.
The same OpenCode 2.3.2 service remained running; BEST config, FREE config
and FREE instructions kept their hashes. No Homebrew upgrade or full
`setup` was run at that point, so the installed keg still held the older
template. The consolidation below addresses that regeneration path.

### Qualitative consolidation

The retry finding is an allocation defect: the clamp evaluates `attempt - 1`
first. The earlier acceptance test used `100000`, a 17-bit integer, so it
could not expose that allocation. The independent measurement above confirms
the defect and the early-cap repair. With one run per policy, there is no
evidence distinguishing a policy effect from model variability. No retry rule
or new benchmark was added.

The unconditional RED → GREEN wording was removed from the BEST section of
the shared template. The BEST supplement now states what to do when a loaded
skill conflicts with the project, developer requirements or the BEST standard:
keep relevant techniques and required checks; disregard conflicting recipe
defaults. Reviewer judges the full contract and its evidence, including
significant edge cases. A smaller diff does not compensate for a missing
control, error path or necessary test.

In a native General/Go decision probe, all five relevant ECC skills were
actually loaded (`tdd-workflow`, `verification-loop`, `python-testing`,
`django-tdd`, `django-verification`). The agent kept the fixture's existing
92% branch-coverage gate and denied-user regression, and selected only the
documentation check for a typo. It still proposed migration, deployment and
dependency checks for the view authorization fix without establishing those
boundaries had changed. The supplement now addresses that specific conflict
and requires explicit authorization for checkpoint commits. Repeating only
the decision probe removed the unrelated migration, deployment and audit
checks, but the agent still proposed RED/GREEN commits. BEST therefore resolves
the existing `tdd-workflow` ID to its own definition through its existing
skill source, registered after ECC. This removes the conflicting recipe at
load time without adding a skill ID or editing the pinned ECC checkout.
The final native tool call returned the BEST `tdd-workflow` body. General
kept the project coverage gate and regression, proposed no checkpoint by
default, and proposed exactly one when a RED checkpoint was explicitly
required and authorized. This was a decision probe, not a code benchmark.

The installed `0.3.13_15` launcher was tested with an isolated home, no network,
and writes restricted to the fixture. The same `setup` reproduced the old
policy before replacing its two packaged source templates and regenerated the
canonical policy afterward. The focused repository setup/idempotence test and
13 isolation controls passed. No runtime, launcher, configuration or quota
code was replaced. This fixes regeneration by the current local package;
reinstalling an older published artifact would replace the local payload.
The personal BEST profile was updated from those same templates once the
service had no active sessions, running jobs or quota reservations.
The installed launcher also regenerated the final BEST instructions and
configured the replacement skill source only for BEST.

## Final Go pilot and discovery — 2026-12-02

- On a new stock-aggregation fixture, Flash completed debugging, edit and
  shell test with both independent acceptance tests passing in 24.19 s.
  The Go-only pilot recorded 24 input, 1,358 output, 27,849 cache-read and
  10,378 cache-write tokens. This is a second qualified bounded task, not
  evidence for changing General's global default from Qwen3.7 Plus.
- On the same read-only discovery fixture, Sol Low found the correct call
  and defect (lines 3 and 3), actual 10, expected 17 and `Math.ceil`,
  retaining negative-input rejection. Flash found the same six facts
  without edits or shell. Its citations included `file:line` and source,
  rather than the bare line numbers required by the strict scorer.
  Flash took 26.58 s versus Sol's 11.66 s. Flash used 24 input / 1,726
  output tokens and no OpenAI requests; Sol used 7,725 input / 183 output
  and 7,168 cache-read tokens. The Qwen3.7 discovery run completed but
  did not pass the recorded rubric, so it was not promoted based on this trial.
- Explore now tries calibrated configured MiMo, qualified Go Flash,
  Sol Low and the existing Plus backup, in that order. MiMo still
  fails closed when uncalibrated. No new calibration mechanism, provider,
  restriction or concurrency change is required. The controlled discovery
  pair measures child-model substitution, not end-to-end savings or a
  billable quota delta during ordinary use.

## Completion gates — 2026-12-02

- **MiMo bootstrap:** the live Governor reported zero `discovery-mimo`
  observations in all three windows. Its retained usage contained zero
  MiMo starts and zero duration-bearing completions. Calibration requires
  actual activity overlapping admissible snapshots from the same
  subscription and reset cycle. Refresh only fetches the meters; even an
  Explore model override goes through the existing automatic exclusion.
  No supported calibration path was verified that preserves that gate.
- **Explore:** leave the fallback order unchanged until a read-only Qwen
  discovery task matches Sol Low on source trace, evidence and conclusion
  with no repair. General's implementation trial is not that evidence.
- **General pilot:** use the existing location-scoped `agents.general.model`
  setting for Flash, not a new selector or a global default. The completed
  controlled pair below establishes feasibility, not reliability or a
  quota delta. Reserve the next pilot for a different bounded debugging or
  implementation task with acceptance checks. Keep Specialist's critical
  lane on Sol; intermediate technical work that General can own is the
  supported Go route.
- **Build instructions:** delegate bounded debugging, implementation and
  focused tests as a unit only when that replaces direct work. Integrate
  adequate evidence without rerunning it; keep independent Reviewer for
  significant or risky changes. A focused native-context hook regression
  failed before the change and passed afterward.
- **Deployment:** neither provider was idle during the readiness check;
  BEST still had active sessions and jobs. No comparison, model promotion
  or Homebrew relink was attempted in that state. Until the resulting
  candidate is installed and exercised, there is no operational before/after
  OpenAI saving to report.

## Live Go General comparison — 2026-12-02

The managed BEST service (`0.3.13_15`) ran the same synthetic interval-merging
bug fix in separate temporary locations. Both trials used General, the same
file and shell permissions, Go only, and the active Governor. Each started
with healthy Go headroom and no other Go reservation. Existing project
sessions and configuration were not used for the fixture. The harness
independently ran the two acceptance tests and verified they were unchanged.

| Go model | Outcome | Wall s | Observed requests | Input | Output | Cache read | Cache write |
|---|---|---:|---:|---:|---:|---:|---:|
| Qwen3.7 Plus, initial | Failed after reads; acceptance failed | 7.64 | 1 | 6 | 169 | 0 | 8,550 |
| Qwen3.8 Flash | Passed both tests | 25.46 | 4 | 24 | 1,280 | 27,955 | 10,367 |
| Qwen3.7 Plus, repeat control | Passed both tests | 39.79 | 4 | 24 | 1,472 | 28,082 | 10,617 |

Both successful runs used two native reads, one edit and one shell test. No
OpenAI repair or review was used. The first Qwen3.7 failure was not reproduced
and cannot be assigned to model quality. The successful pair had four
assistant records each; the separate Governor usage receipts also recorded
four pre-transport admissions each. Neither count is a billing total.
For base Go, applying the published per-token prices to those token
categories gives about 0.0104 monthly percentage points for Flash versus
0.0147 for the successful Plus control. This is a list-price estimate, not
metered `opencode.allowance`. The official Go snapshots remained at 2% monthly,
5% weekly and 0% rolling used; that resolution cannot distinguish the runs.
One successful pair does not establish a general speed, cost or reliability
advantage. It shows both models can finish one bounded debugging, edit and
test task; Flash merits a pilot, not automatic promotion.

Other routing paths examined: the public 0.3.14 Explore order prefers Sol
Low to Go Qwen once MiMo is excluded. It can therefore use OpenAI despite
Go capacity. This is an explicit role preference, not the General
monthly-pace defect. Leave it unchanged until a comparable discovery trial
shows equivalent quality. MiMo is in the live catalog but its automatic
route fails closed while calibration is `UNKNOWN`; do not clear that
gate, fabricate quota data or call a provider directly to evade it. Both
Qwens are candidates for bounded implementation through General, not
qualified substitutes for Specialist's `complex` lane, which is expressly
OpenAI-only. The 1,572 retained Build admissions establish a concentration
of OpenAI work, not the number of safely delegable tasks. The fixture
demonstrates one class that can run to completion on Go.

The active runtime and model matrix were not switched. Even when the session
API returned zero active sessions, the BEST job API still reported a running
shell job that predated the trials. Homebrew `--skip-link` still updates
`opt`; do not use it as an idle gate. Fixture sessions were deleted through
their own API and fixture directories removed. No push or publication.

## Follow-up — 2026-12-02, Go and tool use

The public 0.3.14 release is unchanged. The observed BEST service was Team
`0.3.13_15`, OpenCode `2.3.2`; the changes below are in the development checkout
only. The service was not restarted or switched to the checkout.

### Measurements and cause

Native BEST statistics, 24 hours ending 13:56 UTC. “Steps” are native model
steps, not billed requests. `Input` is as reported by the runtime.

| Model | Steps | Input | Output | Cache read | Cache write |
|---|---:|---:|---:|---:|---:|
| OpenAI Sol Medium | 3,609 | 12,255,675 | 854,423 | 797,678,080 | 0 |
| OpenAI Sol Low | 222 | 987,331 | 40,367 | 11,720,448 | 0 |
| Go Qwen3.7 Plus | 394 | 2,364 | 293,473 | 34,409,065 | 1,704,187 |

Same-account, same-reset live quota samples from 08:48 to 13:55 UTC: Go monthly
**1% → 2% used**, weekly **3% → 5% used**; OpenAI weekly **3% → 16% used**.
Go's 5-hour meter crossed a reset and cannot be differenced. The
[official Go windows](https://opencode.ai/docs/console/go/#usage-limits) are
20% and 50% of the shared monthly allowance. A percentage in one window is a
percentage of *that window*, not a separate wallet or a quantity to add
to the others. On a given plan, a per-request `opencode.allowance` in dollars
must be divided by the model's monthly USD limit for that plan, not the
subscription price. The live V2 lifecycle schema and Governor receipts expose
tokens and native cost but no typed Go allowance field. None of 52 assistant
records from three Go children scoped to this repository contained the field.
No per-request reconciliation was established and native cost was not used as
a substitute.

The Governor retained 4,096 usage rows (~5h13m), including **1,853 OpenAI /
204 Go admitted requests** and **1,838 / 201 token observations**. In the
same time range the native API showed 1,843 Sol and 201 Qwen steps. These
are not interchangeable: the admission and completion hooks differ, and
HTTP/WS rechecks do not count billed retries. Auxiliary title and compaction
admissions can be counted, but their tokens are not collected by the primary
step observer. The local report now adds agent and variant for new observations,
with retention bounds and an explicit distinction from billed attempts.
Legacy rows remain unattributed.

In the retained decision ring, 1,572 Build admissions were Sol Medium,
alongside 216 Specialist and 193 Reviewer admissions on Sol Medium and
111 Explore admissions on Sol Low. General had 274 Go and 94 OpenAI
admissions in that ring; the decision and usage rings have different cutoffs.
In a bounded page of 100 recent sessions, successful children included
21 Explore/OpenAI, 7 General/OpenAI, 10 General/Go, 25 Reviewer/OpenAI and
8 Specialist/OpenAI; one Explore/Go and one General/Go were failed.
Dispatch success is not child completion or evidence of useful output.
We did not infer OpenAI rework from expected parent integration.

Build defaults to Sol; the existing Go option for Build is a fallback, not
its everyday primary route. New General work also preferred Sol whenever
Go was not `NORMAL`, even with Go's 5-hour and weekly windows healthy and
OpenAI `CRITICAL`. Replaying the same 13:57 UTC snapshot (Go monthly 98%
remaining, monthly pace `CAUTION`; OpenAI weekly 84% remaining, `CRITICAL`)
changed **General: Sol Medium → Go Qwen3.7 Plus**, without an inference.
The exception requires fresh admitted capacity, positive headroom above
the reserve, live evidence for both providers, and a monthly pace-only
warning. Existing binding, payment, estimates, caps, review/critical roles
and hysteresis are unchanged. Extra Usage OFF remains a manual,
account-bound confirmation; this is not an API attestation.

### Go shortlist and role matrix

The public [Go catalog](https://opencode.ai/inference/go/v1/models) and
live BEST inventory agreed on the six IDs below, with tools enabled
and official zero retention, no training. Public catalog metadata is
not proof that a workspace can dispatch every listed model today.
Prices below are **monthly allowance percentage points per 1M tokens**,
using the **base Go** allowance for illustration (in/out/cache read/write).

| `opencode-go/…` | PP per 1M tokens | Context | Decision |
|---|---|---:|---|
| `qwen3.7-plus` | 0.667 / 2.667 / 0.067 / 0.833 | 1M | Retain General; observed successful children. Above 256k, public prices triple. |
| `mimo-v2.6-flash` | 0.233 / 0.467 / 0.005 / — | 1.05M | Retain Explore config; automatic MiMo remains excluded without calibration. First discovery candidate to validate. |
| `glm-5.3-flash` | 0.250 / 0.833 / 0.050 / — | 1M | Keep visual role; no local evidence to transfer coding work. |
| `qwen3.8-flash` | 0.500 / 1.567 / 0.053 / 0.667 | 1M | First General challenger, not qualified. |
| `minimax-m3.1-flash` | 0.750 / 3.000 / 0.075 / — | 1M | Defer: more normalized output cost than the incumbent on base Go. |
| `minimax-m3` | 0.500 / 2.000 / 0.100 / — | 1M | Retain qualified continuity/compaction; prices double above 512k. |

`glm-5.2` and `kimi-k2.7-code` were absent from both catalogs. The
[shared-harness Patronus comparison](https://www.patronus.ai/blog/few-word-do-trick)
solved 20/20 for Qwen3.8 Flash and GLM-5.3 Flash, 17/20 for MiMo and
19/20 for MiniMax M3.1 Flash on a deliberately selected set; this is a
screening signal, not BEST qualification. Go Qwen coding, MiMo discovery
and GLM visual calibration were all `UNKNOWN` in the observed meters.
Build, Plan, Specialist and Reviewer remain Sol Medium; Explore retains
its approved fallbacks, title remains Luna Low on OpenAI, and Go
MiniMax M3 with Sol Low fallback remains the qualified compaction route.
No new model was enabled and no real savings are claimed: the changed
route was replayed offline. A matched live comparison is still pending;
the live Governor does not authorize the challenger for its role, and
the production BEST service had active work.

### Rust tools

The live service's non-interactive shell and interactive zsh both resolve
`rg`, `fd`, `eza`, `bat`, `delta` and `ast-grep` in Homebrew; `dust` was
absent. Installed `ast-grep` 0.51.0 is below the existing minimum for
untrusted input. The effective BEST config references the instructions
that prefer native ripgrep, and Explore/Reviewer retain deny-by-default
shell permissions. In five recent children scoped to this repository:
38 native grep, 7 native glob, 56 native read; shell invocations beginning
with `ls` (3), `rg` (1), `git` (7), other (10). This is not a full command
histogram or proof that a particular prompt preference was ignored.
No PATH, permissions, aliases or packages changed. The shell probes
were removed through their own API; no inference was used.

Verification: guarded quota suite **122 passed**, CLI suite **12 passed**,
syntax and diff checks passed. The previous shell microbenchmark below
does not establish token savings in this follow-up.

Baseline: `37bdd16`, Team `0.3.13_2`, OpenCode `2.3.2` (`c0ad18b`).
Assessment date: 2026-12-01. No third-party hook was installed in BEST.

## What ships

Prefer the built-in tools first. The pinned [grep](https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/core/src/tool/plugin/grep.ts)
and [glob](https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/core/src/tool/plugin/glob.ts)
both call the native ripgrep service, which resolves an executable or
verifies a pinned download. `read` uses the filesystem service with
pagination and path/permission checks. Native output already has
[line/byte limits and retained overflow](https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/core/src/tool-output.ts).
Do not replace native reads or searches with shell proxies.

BEST now chooses the Rust commands explicitly when shell is needed,
without PATH changes, aliases, installers or rewrites. Preserve script
semantics, ignore/hidden/symlink rules, pipes and permission boundaries.
Inventory: `rg` 15.2.0, `fd` 10.2.0, `eza` 0.23.5, `bat` 0.26.1,
`delta` 0.22.0, `ast-grep` 0.51.0; no `dust` or RTK on PATH.
The installed `sd` resolves to Elgato Stream Deck, **not Rust sd**.
Untrusted AST searches require ast-grep ≥0.51.3 and
`--custom-languages ignore`; otherwise use native search. The host's
0.51.0 predates a [memory-safety fix](https://github.com/advisories/GHSA-fj5f-4qw6-hhpg).
No dependency added or removed and no change to FREE.

## Alternatives and trust boundaries

| Candidate | Audited revision and decision |
|---|---|
| [RTK](https://github.com/rtk-ai/rtk/releases/tag/v1.3.0) | Active; v1.3.0 `b3693b4`. Apache-2.0 OSS artifact tested; standard engine/proxy have BUSL terms. Its V2 hook activated on the installed Team 2.3.2 and replaced `ls -la` output with a compact listing while the native transcript still recorded the original command. Explicit OSS `rtk rg` had no savings on the context-preserving fixture. `rtk test` forwarded exit 7/0 but merged stderr into stdout in both. Keep native; do not install the shim or the proxy. |
| [Context Mode](https://github.com/mksglu/context-mode/blob/311f2ee5446a465d731b6d4787fc3877564810b4/src/entries/opencode.ts) | Active; ELv2, npm 2.2.4 at `311f2ee`, distinct from tag `cd8c0d2`. Real V2 hook shape; documented host test was 2.2.5. Redirects native calls to `ctx_*`, executes code and stores/searches output; rendering may omit stderr on exit zero. Duplicates output retention and changes call/evidence semantics. No adoption. |
| [ast-grep](https://github.com/ast-grep/ast-grep/releases/tag/0.51.3) | Active Rust CLI, MIT, stable 0.51.3 tested from upstream with verified archive SHA-256. Finds syntax rather than strings without an index or embeddings. Use directly when justified, through existing shell permissions. |
| [Don Bowman ast-grep plugin](https://github.com/donbowman/opencode-ast-grep/blob/55eef4f582dfee415f166565b5a1c3a1dd4617cc/index.ts) | MIT, private manifest 1.0.0, no published release found. Its V2 search/edit definitions spawn the binary; caller paths are not confined to the workspace by the wrapper and `apply=true` writes. Same-name npm package has a different author. CLI search is sufficient. |
| [Token Optimizer](https://github.com/Alexander-Romine/opencode-token-optimizer/blob/803af47fec873494e59a41b153d7c5e43bf21898/index.ts) | MIT, V2 source `803af47`, no release found. Same-name npm 0.1.0 is a different revision/entrypoint using the V1 SDK. V2 transforms result text after execution and optionally routes models; its memoization is not provider caching. Not equivalent for diagnostics, admission and Handoff evidence. |
| [Castorinop Codebase Index](https://github.com/castorinop/opencode-codebase-index/tree/9ff48079fdb2fc2192104563864bf63029bf533f) | MIT fork, manifest 0.6.1, no release found. V1 plugin does not load on V2. Separate MCP stdio CLI persists a source/embedding index, can send chunks to an embedding provider and looks for legacy auth. [Helweg v0.40.2](https://github.com/Helweg/open-codebase-index/releases/tag/v0.40.2) is the maintained alternative if semantic retrieval is demonstrated, not the audited fork. Neither justified over Serena + native/AST search here. |
| [DCP](https://github.com/Tarquinen/opencode-dynamic-context-pruning/blob/v3.2.1/lib/v2/index.ts) | Active, AGPL-3.0-or-later, v3.2.1 `cade973`. V2 hooks change model-visible history and compaction input. Pruning can remove diagnostic/mandate evidence and invalidate a cached prefix. Do not combine with output rewriters or replace native compaction without a reproducible net benefit. |
| [OpenCode Rune](https://github.com/anomalyco/opencode-rune/releases/tag/v0.0.0-dev-520) | Separate active MIT desktop/web client, dev-520 `c69e299`; [`anomalyco/rune`](https://github.com/anomalyco/rune) is its UI engine. Not a source indexer or server optimization. Its discovery/startup can start or replace a managed service when versions differ. No TUI replacement or attachment to personal sessions. |

The [V2 loader contract](https://opencode.ai/docs/build/plugins/migrate-v1)
does not run V1 hooks by changing a config key. V2 source shape is not a
runtime qualification. In the first pass, only RTK OSS and ast-grep
were executed, in a sandbox without personal data or credentials. CLI tests
had no network; the RTK hook test used a loopback-only scripted provider
(two requests, no live model). The other decisions are source-based safety,
scope or compatibility exclusions; no claim that their V2 hooks ran.
Stacking output rewriters, context pruning and another index would make
it harder to attribute lost diagnostics, cache misses and extra requests.

## Team boundaries

| Component | Decision |
|---|---|
| Governor, routing, statistics | Keep. Account evidence, admission, live transport, offline route evaluation and reporting have different scopes. An output transformer is not a substitute for provider admission or subscription routing. |
| Native compaction, output retention and completion | Keep the pinned native boundaries and Team fallback. Do not change provider context or cache prefix with post-processors. Preserve `93a5ae5` and the mandate-based Reviewer from `37bdd16`. TODO recovery is bounded and not proof of completion; no Goal activation. |
| Launcher, config and instructions | Keep BEST/FREE isolation, sealed runtime, preferences and permission rules. Consolidate duplicate review guidance and scope Rust preferences to BEST. |
| Maintenance, backup and recovery | Keep scheduling, snapshot verification, attribution and retention. In `maintenance_evidence.py`, bounded reading and streaming hashing now share a no-follow, nonblocking opener that verifies the descriptor before wrapping it. Directories previously failed with `IsADirectoryError` before the file-type diagnostic; both readers now reject them with `not-regular-file`. Limits and hash semantics are unchanged. |
| AI Handoff and Session Guard | Keep separate. Handoff depends on unaltered evidence; Guard owns composer/session admission, not terminal output. Their native bridge and the packaged patch are unchanged. Serena, Playwright, Context7 and MCP registrations are unchanged. |

## Measurements

- macOS arm64, tracked `.mjs` files in `shared` and `tests`, fixed literal,
  13 repetitions each on 25 files: identical 36 matches (3,414 bytes),
  identical no-match status 1. BSD grep vs rg median wall 18.45 → 12.93 ms;
  median child CPU 11.49 → 8.07 ms. A separate single run on `shared/*.mjs`
  measured max RSS 1.44 → 5.93 MB; the shell microbench is not an agent
  benchmark. No output tokens saved just by substituting the executable.
- On a synthetic JS fixture with a call and a string lookalike, ast-grep
  0.51.3 returned only the call. RTK OSS consumed about 10.4 MiB on disk
  for its executable; `rg -C` rendered the same 65 bytes with or without it.
- A `RIPGREP_CONFIG_PATH` containing `--count` suppressed the evidence
  lines; adding the final policy's `--no-config` restored the exact match,
  position and indentation. This control was local, not an additional
  model request.
- Three fresh archived sessions on the existing BEST, actual GPT‑6.2 Sol
  Medium with Governor unchanged. Same two-line evidence fixture; the
  candidate instruction was supplied by a location `AGENTS.md` and verified
  in the persisted baseline, not applied to personal settings. Each used
  one shell call and returned both lines, filenames, indentation and count
  without editing the inputs or requiring a follow-up.

| BEST trial | Shell | Build steps | Wall | Recorded input | Cache reads | Output |
|---|---|---:|---:|---:|---:|---:|
| Baseline | `grep` | 2 | 13.19 s | 48,501 | 47,360 | 77 |
| Soft preference | `grep` | 2 | 12.85 s | 48,653 | 47,616 | 76 |
| Explicit scoped preference | `rg` | 2 | 11.77 s | 48,721 | 47,616 | 75 |

The final example shows effective command selection, **not** causal latency
or token savings. No Go/model-routing or Reviewer behavior was exercised by
this read-only fixture. The previous real parser run remains evidence of
one completed mandate, not a general guarantee against premature stops.
No model-calling component or compression layer was added. The native
patch and binary are unchanged; local
qualification is macOS arm64, not a fresh Linux arm64/x64 runtime matrix.

Verification: the existing guarded `all` target passed (maintenance,
Handoff, Session Guard, launcher and packaging fixtures). After review,
`maintenance` passed with 16 evidence tests, including the new directory
regression, and `best-native` passed 28 tests. The guarded `quota` target
passed 121 tests. Ruff passed on the changed Python files.

## Follow-up: selection before the model, not after execution

The follow-up did not rerun release or Team regression tests or change
BEST instructions. External code ran against synthetic files, with no
personal home, credentials or provider access. Context Mode and DCP were
the integrity-checked npm artifacts; Token Optimizer was the pinned V2
source, not the unrelated V1 npm artifact. Dependency installation
disabled lifecycle scripts.

### Selective RTK

Explicit `rtk git status --untracked-files=all`, without a hook or proxy,
preserved all 91 paths, including the sentinel last path. Nine runs per
command on the same local fixture:

| Mode | Output bytes | Median wall | Median child CPU |
|---|---:|---:|---:|
| Plain Git status | 1,517 | 9.17 ms | 6.80 ms |
| Git `--short --branch` | 1,468 | 9.00 ms | 6.59 ms |
| Explicit RTK | 1,515 | 14.55 ms | 11.14 ms |

This leaves explicit RTK viable for discretionary summaries where loss
is acceptable, but does not justify installing or requiring it in BEST.
The native compact mode was both smaller and faster on this task.

### Actual Team 2.3.2 host, scripted provider

The test required the first and second observed warning to remain
distinguishable and a common warning to stay visible. A normal Team
server, not a mock plugin adapter, executed the tools. Context Mode was
tested both with its default interception and as an explicit tool.
Token Optimizer was tested with rotation and its RTK rules disabled.
DCP was tested with auto-update disabled. The provider was loopback;
input sizes below are serialized message bytes, not billable tokens.

| Mode | Final request bytes | Requests | Both changed observations visible |
|---|---:|---:|---|
| Native broad shell read | 39,295 | 3 | Yes |
| Native scoped shell read | 3,063 | 3 | Yes |
| Context Mode, same broad read | 4,230 | 3 | No: both reads refused and redirected |
| Context Mode, explicit `ctx_execute` with scoped predicate | 3,398 | 3 | Yes |
| DCP, broad read | 39,263 | 3 | Yes |
| Token Optimizer, broad read | 39,287 | 3 | Yes |

For identical repeated outputs, DCP kept both occurrences (39,291 vs
39,303 native bytes), while Token Optimizer reduced the final request to
21,345 bytes and retained one full occurrence. That is a genuine win in
that mode. But after the host completed manual compaction with its
supported `keep: 0` setting, a fresh identical read produced a stub
saying that the original was still in context. The next request had
**neither warning**; native retained both from the freshly executed
read. The final request was 3,050 vs 21,011 bytes, but not equivalent.
This is a demonstrated coverage regression, not a claim that the
default BEST compaction always drops the original. Do not layer these
plugins: producer-side selection already achieved the smallest complete
request on the changing-log fixture, and stacking cannot fix a missing
observation.

### Index and Rune

- The exact Castorinop fork has no verified published V2 build. The
  maintained Helweg 0.40.2 CLI was executed as a separate comparator: with
  an explicitly configured synthetic loopback embedding endpoint,
  dry-run parsed two files/two chunks with zero embedding requests.
  Indexing and querying took 301 ms and 251 ms including CLI startup,
  two embedding requests total, and returned the expected `labels.ts`
  top hit. Native literal search already locates this fixture without
  parsing, embeddings or a durable index. The vector service was
  deterministic, not evidence of semantic relevance on real projects.
  The local npm installation occupied 484 MiB; no dedicated index,
  credentials, or embedding service is added to BEST.
- Rune dev-520 is a client, not an input optimization. Its explicit
  [`--server` path](https://github.com/anomalyco/opencode-rune/blob/v0.0.0-dev-520/apps/desktop/src/workspace/servers/sidecar/mod.rs#L49-L73)
  bypasses managed-server replacement; app state still needs
  [`RUNE_DIRS_ROOT`](https://github.com/anomalyco/opencode-rune/blob/v0.0.0-dev-520/apps/desktop/src/workspace/system/dirs.rs#L9-L16).
  Prefer the existing TUI; the connect-only path is an optional UI
  evaluation, not an equivalence or performance claim. No Rune GUI or
  service was started.

### Live BEST measurement and deletion decisions

Two new archived, ordinary BEST sessions, actual GPT‑6.2 Sol Medium,
same 239-line synthetic CI log, one shell command each. Both returned
all four acceptance lines with their original line numbers and the
correct total, with no follow-up. The controlled variable was the
explicitly requested command, not the model or instructions.

| BEST trial | Output bytes | Build steps | Wall | Noncached input | Cache reads | Output tokens |
|---|---:|---:|---:|---:|---:|---:|
| Full numbered log | 20,118 | 2 | 14.29 s | 53,657 | 47,360 | 82 |
| Native scoped extraction | 129 | 2 | 12.97 s | 48,511 | 47,360 | 90 |

Observed difference: **5,146 fewer noncached input tokens (9.6%)** with
the same cached input and request count. This quantifies selection
for an evidence retrieval task, not universal end-to-end speed or quota
savings. For diagnosis with unknown signals, retain the native complete
output and read the parts needed rather than prefiltering by guesswork.

No experiment made a proprietary component redundant. Native output
retention already replaced the old Team output-GC worker; the remaining
legacy label is only for explicit retirement. AI Handoff redacts what
leaves the session and is not an output-retention service. Native stats
already provide the historical aggregates used by Team; the Governor's
transport/request records and the offline `best-routing.mjs`
availability/ledger interface are different contracts. Do not delete the
offline interface without evidence that its separately deployed copy
is unused. Completion, quota, review, rollback and Guard remain the
owners of their respective policies. No plugin or production code change
is justified by the follow-up.
