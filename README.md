# OpenCode Team

This tap distributes two products: **OpenCode Team** (this page) and
**ClaudeCode BEST** (`claudecode best`), an isolated profile for Anthropic's
native Claude Code with selected skills and MCP servers, on macOS 26
Apple silicon. It needs your own Claude subscription:

```sh
brew tap ThomasDanilo96/opencode-team
brew trust --formula ThomasDanilo96/opencode-team/opencode-team
brew install ThomasDanilo96/opencode-team/opencode-team
claudecode best setup
```

See the [ClaudeCode BEST guide](docs/claudecode-best.md) for sign-in, updates,
uninstall, Desktop, screenshots, limits and third-party licenses.

**Website (Italian):** [OpenCode Team](https://www.danilodantoni.it/opencode-team/) and
[ClaudeCode BEST](https://www.danilodantoni.it/claudecode-best/), by
[Danilo D'Antoni](https://www.danilodantoni.it/).

Two isolated profiles on **OpenCode V2**, with one launcher and config
generator (`shared/profiles.mjs`). Native V2 owns agents, tools, permissions,
skills, MCP and sessions. No extra server, router, daemon, OmO, Codex bridge
or mandatory fanout is installed. The Team launcher schedules the safe
maintenance described below; it never deletes sessions.

| Profile | Default | Connection |
| --- | --- | --- |
| `best` | OpenAI Sol coordinator + Go workers | Connect OpenAI and Go independently inside BEST |
| `free` | `team-free/deepseek-v4.1-flash-free` + role models | Anonymous; verified zero-cost models, no paid credentials |

The stable formula selects a checksum-verified release archive; `opencode-team
version` prints the installed version. Tags are immutable; formula metadata
follows on `master`.
See the [latest stable release](https://github.com/ThomasDanilo96/homebrew-opencode-team/releases/latest) for downloads.
See [Hybrid validation](docs/best-hybrid-validation.md) for comparison and release evidence.

## Setup

With [v0.3.13](https://github.com/ThomasDanilo96/homebrew-opencode-team/releases/tag/v0.3.13), Homebrew installs a private,
precompiled OpenCode 2.3.2 runtime shared by BEST and FREE. It leaves standard
OpenCode and its service settings alone. The older v0.3.12 formula requires
OpenCode V2 separately. Requirements: Node.js 22.16+ (Homebrew uses `node@22`),
Git and uv. See the [changelog](CHANGELOG.md) and [qualification notes](docs/releases/v0.3.13.md).

The retention fork is not required. Historical compatibility and the safe
transition constraint are documented in
[the simplification evidence](docs/simplification-validation.md). **Disable old
automatic session-retention jobs before using official OpenCode with a database
previously maintained by the fork.** Keep existing binaries, backups and the extra
ownership table for recovery; do not delete or rewrite historical sessions.
Finish pending work and close the old profile hosts normally before the first
official launch; do not run both runtimes against the same active profile.

```sh
brew tap ThomasDanilo96/opencode-team
brew trust --formula ThomasDanilo96/opencode-team/opencode-team
brew install ThomasDanilo96/opencode-team/opencode-team
opencode-team best
# In BEST: /connect OpenCode Go; /connect OpenAI using ChatGPT sign-in.
opencode-team free
```

In v0.3.13 the first normal launch creates missing Team profile files without
overwriting existing files. `opencode-team setup` is available for explicitly
regenerating managed defaults, and `opencode-team doctor` for local checks.
Provisioning installs managed Serena **1.7.0** with uv/Python 3.13 under the dependency
root. ECC comes from `https://github.com/affaan-m/ECC.git`, pinned by
`shared/ecc.lock` to `b92f181b3b748d1abbc2afd94af6aa7d8c8fca29`. Only `skills/`
and `LICENSE` are checked out: no ECC agents, hooks, plugins or orchestrator.
`doctor` checks local versions/dependencies/config, not auth, model requests or
MCP connectivity.

### Automatic maintenance

On macOS, normal `setup` and the first Team launch with stale or absent
scheduling reconcile one native LaunchAgent at **04:15 daily** without
starting a run. Homebrew's install sandbox does not configure the login
LaunchAgent. The job follows the
stable Homebrew `opt` path. `launchd` coalesces sleep-missed intervals on wake;
an interval missed while shut down or logged out is not replayed.
On Linux arm64 and x64 (glibc), normal `setup` and the first Team launch
reconcile `opencode-team-maintenance.timer` with a reachable `systemd --user`
manager, under the default home directory and Team roots. The timer uses the
same stable `opt` script and **04:15 local time**. `Persistent=true` catches up
a missed interval when the user manager returns; Team does not enable linger,
install a system service, or use a cron fallback. View logs with
`journalctl --user -u opencode-team-maintenance.service`. `cleanup status` reports
an unavailable user manager; manual `cleanup run` remains available. Serena log
cleanup skips if the open-file probe is unavailable.

Session retention is **report-only**:
old age alone is not sufficient; pending work, execution claims, family/fork
dependencies and uncertain state protect sessions. Counts are informational, not
authorization to delete. No session DELETE request, table deletion or associated
file pruning is performed, and no native maintenance server is started.
Potential review requires a whole connected family with terminal idle outcome,
no known pending/pinned/suspended/compacting work, and all five creation/activity/
idle/view/archive timestamps older than 90 days. Unknown or absent timestamps
protect the family. Idle client attachments cannot be proven absent by 2.1.4.

SQLite uses consistent online backups, checked before publication, with checksums
and bounded retention in a new owned snapshot directory. Existing recovery backups
are never pruned. Reclaim uses only incremental auto-vacuum already configured by
the database, small non-blocking transactions and a PASSIVE WAL checkpoint; no full
VACUUM, conversion, forced WAL truncation or service restart. Busy databases defer
work. Logical reclaimed pages and main/WAL file sizes are reported separately:
neither a freelist reduction nor a checkpoint guarantees filesystem space freed.
The WAL worker reserves part of its existing 250 ms budget for a PASSIVE
checkpoint and disables implicit checkpoints only on its own connection.
A bounded vacuum slice can end with work remaining; the receipt distinguishes
that from an interrupted SQLite statement.
Receipts also record `space.before` and `space.after`: allocated blocks
(`st_blocks`, deduplicated by device and inode) for the managed databases and
sidecars, snapshots, maintenance and Serena logs, receipts, and provisioning
cache; and separately bytes available on the volume containing the maintenance
state. The volume delta can include unrelated activity. The final sample is
taken before writing the new receipt. An unavailable measurement is `null`.
Private SQLite snapshots live under the Team state root's
`maintenance/snapshots-v1/{best,free}`; retain three verified snapshots per profile,
deduplicated by lossless logical content. Each has a `database.db` or
`database.db.gz` and a manifest that hashes the **uncompressed SQLite bytes**.
The new gzip form is published only when it saves space and an independent
decompression matches that hash and passes SQLite `quick_check`. Readers still
accept historical raw snapshots. After verifying the published backups, the maintenance lock permits
removal of abandoned, unpublished SQLite staging files with the exact Team
directory and file layout. Unrecognized or unsafe artifacts are left alone.
Published snapshots are SQLite recovery copies, not exports of separate auth/config
files or substitutes for the existing full-profile rollback backups. Before any
manual restoration, stop all writers and independently verify the snapshot's
SHA-256 and SQLite integrity; no live restore or session deletion is scheduled.
To convert existing published backups without running live maintenance, use:

```sh
/usr/bin/python3 "$(brew --prefix opencode-team)/libexec/shared/maintenance.py" --repack-snapshots gzip
```

Before reverting to a keg that does not read gzip, disable **only** the
maintenance LaunchAgent, then use the gzip-capable script (save its exact keg
path if relinking) with `--repack-snapshots sqlite`. Allow free space for the
expanded backups. The command verifies and publishes each raw `database.db`
before removing its gzip file; it leaves the original manifest and names intact.
Require exit 0 and no `database.db.gz` in published snapshots before switching
the maintenance job to the old keg. Re-enable the job afterward. Neither
conversion accesses the running service's database.

On packaged macOS installs the scheduled job can retire a specific unlinked
Team keg through Homebrew's native uninstall under its formula lock. It keeps
the current keg, the preceding keg with a verified runtime, and revisions
referenced by processes, open files, Homebrew links or managed Team
configuration. The grace period starts on the first unreferenced observation;
a changed install receipt, detected use, or a gap of more than two days resets
it. The existing scheduled receipt records the observations and removals as
`tasks.caches.kegs`. Do not use formula-wide `brew cleanup` for this: it cannot
exclude the running or rollback revisions.

For exceptional retirement without the grace period, append the explicit
revision names to `--retire-kegs` on the installed `maintenance.py`. Use
`--dry-run` first; both modes keep the same reference and lock checks and do
not run SQLite maintenance.
`npm cache npx ls` can inventory entries and `npm cache npx rm <key>` can remove
one, but only after its consumers are known and cannot start concurrently.
`uv cache prune --cache-dir <path>` without `--force` checks cached environments
in use. Maintenance uses that native operation offline only on Team's
`dependencies/uv-cache` provisioning cache. It skips centralized environments
and cache-linked Serena installations, and defers on timeout. It does not prune
shared uv, npm, or MCP caches: age alone cannot prove an entry is unused.

Update checks are informational Homebrew metadata queries, with automatic metadata
updates disabled. No package/plugin installation or automatic upgrade is performed;
results can be stale until the operator refreshes Homebrew metadata. Time Machine
snapshots are not thinned or deleted.

The existing 04:15 job applies a seven-day fallback to Team's disposable
release-build workspace (checkout, `node_modules`, intermediate binaries) and
dated Serena logs in BEST and FREE. Serena MCP `.txt` logs must also match
its timestamp-and-PID naming scheme and their writer PID must be gone.
The builder still cleans its
workspace immediately when its child processes exit; the published runtime
archive and lock are outside the workspace. An abandoned build must be observed
idle under its inherited lease and pass open-file checks before the seven-day
clock starts and again before removal. Uncertain checks skip deletion.
Unpublished receipt and snapshot staging still retire immediately when proven
safe; the seven-day fallback does not change backup retention.

Ad-hoc directories, published candidates, staging installations, runtime kegs,
profile tool output, project snapshots and shared caches are not inferred to
be disposable. In particular Homebrew's formula cleanup cannot exclude a
specific active or rollback revision. Provisioning cache pruning remains uv's
native unused-entry operation, not a filesystem age sweep.

```sh
opencode-team cleanup status
opencode-team cleanup dry-run
opencode-team cleanup run        # backup/reclaim/report and existing safe caches
opencode-team cleanup disable
opencode-team cleanup enable
opencode-team cleanup uninstall  # run before uninstalling the package
```

Disable/uninstall persists across setup and login. Only the exact owned agent is
removed; legacy user scripts/jobs are never overwritten. Playwright revisions are
preserved: its download-capable installation command is not used for unattended
GC. No additional daemon, runtime wrapper or dependency is installed.
The same non-blocking maintenance lock covers manual and scheduled runs. Independent
tasks continue after errors; the overall exit status still reports failure. Dry-run
does not back up, reclaim, prune, check updates or delete cache data; it may create
the private state directory and lock file. Scheduled aggregate reports go to
`~/.local/state/opencode-team/maintenance/logs/maintenance.launchd.log`.
`cleanup status` distinguishes completed scheduled and manual runs using
separate durable receipts. Dry-run never advances either receipt.
WAL-mode databases defer read-only dry-run analysis/reclaim: even an ordinary
read-only SQLite connection can modify SHM reader marks. Apply reads the live
catalog consistently without claiming that candidates are safe to delete.

Custom `HOME` or `OPENCODE_TEAM_HOME` setups skip automatic scheduling. Explicit
`cleanup enable` requires the actual login HOME; a custom Team root stores only
the ownership/preference receipt and explicitly selected maintenance paths, not a
different macOS user's schedule. Existing legacy jobs are never silently rewritten
by setup: disable them before enabling this one if migrating an older installation.

#### 0.3.7 maintenance changes

- Logical checksums retain rc2 compatibility with lower BLOB serialization cost;
  online backup pins a read-only WAL view to prevent restart starvation.
  Thirty consecutive representative snapshots passed, including concurrent WAL
  and CPU/I/O load; this is qualification evidence, not a production guarantee.
- Snapshot errors include phase/reason, per-phase timings and publication state;
  the Python script accepts `--timeout SECONDS` (operational default 120, cooperative;
  see the measured budget in `docs/maintenance/timeout-benchmark.md`).
- Each task carries a run ID, code version/hash and UTC start/finish timestamps.
- `opencode-team cleanup legacy-status` inspects six recognized obsolete jobs;
  `cleanup legacy-retire LABEL --approve` explicitly archives one verified plist
  and unloads only that exact owned label. Setup never performs this migration.
  Logs, session data and historical backups are not targets; archives are never
  overwritten. Approval is required separately for each real service change.
- `shared/maintenance_evidence.py` captures read-only baselines and verifies new
  logs/snapshot integrity. A calendar match is not proof of a scheduled launch.

See [release readiness and controlled deployment](docs/maintenance/opencode-team-037-final-release-readiness.md)
for blocked Homebrew checks, preserved incident evidence and the code-only rollback.

### BEST code quality and browser checks

BEST alone configures official `@playwright/mcp@0.0.83` over native V2
`mcp.servers`, with Code Mode, headless isolated Chromium, no automatic snapshots,
no image responses and no page-provided WebMCP tools. npm resolves the exact
version on first use; no `@latest` is distributed. Install its matching official
browser (not personal Chrome) when needed:

```sh
npm exec --yes --package=@playwright/mcp@0.0.83 -- playwright install chromium
```

The BEST instructions use diff-first checks, not an automatic whole-repository
audit. Ruff, jscpd, Vulture, ast-grep, Semgrep, Hadolint and Trivy are on-demand
CLI tools, not extra MCP servers or hooks. BEST adds its private `bin` and
`quality/node_modules/.bin` under its data root to PATH; FREE does not.
Setup does not install scanners or change system Python. Host Homebrew scanners
remain ordinary host executables, not an isolation/security boundary.
See [scanner installation and fixture evidence](docs/best-quality-scanners.md)
and [browser/integration results and release blocker](docs/best-quality-validation.md).

BEST overrides only ECC's `documentation-lookup` skill with the official Context7
CLI workflow (`npx --yes ctx7@0.8.1`), installed on demand in BEST's private npm
cache. No global package, additional MCP or automatic authentication is needed;
telemetry is disabled. The skill is loaded only for uncertain APIs/native
alternatives, project-version documentation or disputed contracts. Anonymous
queries can be rate-limited; missing documentation is reported, not invented.
Comments/docstrings must explain real non-obvious contracts, not narrate code.
Targeted Ruff D301/D400/D415/D419 checks existing docstrings without a blanket
missing-docstring policy. See [0.3.3 validation](docs/best-context7-validation.md).

## BEST Hybrid: strong coordinator, economical workers

| Responsibility | Native model |
| --- | --- |
| Build: implementation, tests and integration | `openai/gpt-6.2-sol#medium` (Low selectable) |
| Optional Plan / independent Reviewer | `openai/gpt-6.2-sol#medium` |
| Specialist: complex scoped implementation or critical analysis | `openai/gpt-6.2-sol#medium` |
| General | `opencode-go/qwen3.7-plus` (Governor can select Sol for a new delegation) |
| Explore | `opencode-go/mimo-v2.6-flash`; Governor fallbacks for new delegations: Sol Low, then Go Qwen |
| Title | `openai/gpt-6-luna#low` |
| Summary / compaction (continuity retained) | `opencode-go/minimax-m3` |

Build executes ChatGPT-prepared work, validates supplied commands against the
actual code and permissions, and reports verification evidence. Small tasks stay
local. Delegate only work with a concrete benefit, using disjoint writer scopes
and native child completion. Build owns integration and final checks.
Plan remains optional, not a second planning cycle. The Governor controls
quota admission and qualified Sol effort. `shared/best-hybrid.md` supplements
BEST only; FREE's own `shared/free-hybrid.md` supplement is described below.
BEST prioritizes the smallest readable, safe solution with demonstrated necessity
for each addition. Significant changes require a concrete minimalism review;
unnecessary abstractions must be removed before delivery. These are native agent
instructions, not a custom enforcement gate or a universal behavior guarantee.
Subscriptions combine **across agents**, not inside one model request; this is
not a measured savings or comparative model-performance claim.

Build defaults to Medium; the Governor can use Low for simple work and
qualified High for complex work without changing the saved selection.
Explicit session/CLI variants take precedence. Setup changes
defaults for new sessions, not stored historical selections: use `/models` there.
Changing a primary agent alone may retain the session model; children use their
own configured models. For an explicit planning run:

```sh
opencode-team best run --agent plan --model 'openai/gpt-6.2-sol#medium' "Plan this change"
opencode-team best run --model opencode-go/minimax-m3 "Reply OK"
```

Both connections are required. An explicit unavailable Go model fails; an
implicit native model selection can use an available OpenAI model and is not
proof of Go access. Use **ChatGPT sign-in** for OpenAI subscription usage, not a
separately billed API key. BEST allows only `openai` and `opencode-go`, not the
pay-as-you-go `opencode` provider. Quota exhaustion is an error, not a paid
fallback. **Disable Go Console's “Use balance”** to avoid extra-credit consumption
after its allowance; local configuration cannot enforce that server-side option.

### Shared rules, immutable classic configuration

BEST remains a native **`--standalone`** environment: classic's OpenAI-only
provider policy stays intact while BEST permits Go. Setup never patches classic
config, imports its provider policies, or copies its credentials/sessions.

When present, BEST references the original **`~/.config/opencode/AGENTS.md`** via
native `instructions`, followed by profile guidance. It is not copied, written or
rolled back; later requests read user edits from the same source. BEST's explicit
model roles specialize shared role labels without importing classic config,
hidden harness instructions or permissions. A missing default rules file is
reported; an explicitly selected missing/non-file source fails before config
replacement. FREE does not automatically gain this shared file.

Build/General implement. Plan/Explore/Reviewer have deny-by-default read-only tool
allowlists: no shell, edits, delegation or MCP mutators. Serena read tools are
allowed individually. Of these read-only roles, only BEST Plan can use Code Mode;
Explore and Reviewer cannot. FREE disables Code Mode for all three roles.
These permissions are **not an OS sandbox**. Build uses Serena's
`initial_instructions`, relevant skills and TDD.

BEST permits external development under `~/Sites/Github/`, `~/Sites/Python/`,
user scripts under `~/.local/bin/`, LaunchAgent reads, and OpenCode's temporary
directory. Other external directories require approval; LaunchAgent edits are
denied. Routine shell/Git development runs unattended; destructive Git, deletion,
credential, database and production-management commands require approval.
Direct edits to credential/key files and `.env` files also require approval;
`.env.example` remains editable, and read-only roles still cannot edit anything.
Command wildcards are conservative guardrails, not argument-aware parsing or a
production authorization system. FREE's approvals and provider isolation are
unchanged. Setup regenerates these native V2 rules, including agent exceptions.

## CLI and storage

Start BEST with `opencode-team best` and send the mandate normally.
Packaged BEST can check a current open execution checklist once before
going idle. This uses one extra model request in the same execution, without
a synthetic prompt, separate reviewer or new prompt length limit. A checklist
cannot grant permission.
Informational requests with no new actionable checklist do not get an
extra pass. See the [completion evaluation](docs/best-completion-evaluation.md)
for the exact conditions and limits.

```sh
opencode-team start best run "Explain this project"
opencode-team best -s SESSION_ID
opencode-team free run "Fix the regression and run the tests"
opencode-team best auth list
opencode-team best api get /api/mcp
opencode-team config best
opencode-team version
```

The launcher preserves native arguments, exit status and termination signals,
adding `--standalone` in command scope. Resume uses native `-s`, not `--resume`.
Do not use explicit server/attach/service options to connect to classic's shared
service. Some V2 commands reject standalone; see [compatibility notes](docs/opencode-v2-compatibility.md).

| Kind | Default root |
| --- | --- |
| Config | `~/.config/opencode-team` |
| Data | `~/.local/share/opencode-team` |
| State | `~/.local/state/opencode-team` |
| Cache | `~/.cache/opencode-team` |

Roots are independent of ambient XDG variables. `OPENCODE_TEAM_HOME=/absolute/path`
instead uses its `config`, `data`, `state`, `cache` children; HOME must exist.
Config lives at `CONFIG_ROOT/PROFILE/opencode.jsonc`, clean V2 discovery at
`CONFIG_ROOT/PROFILE/v2` (XDG config in `v2/xdg-config`). Existing native data stays
at **`DATA_ROOT/PROFILE/data/opencode`**. State/cache and `SERENA_HOME` are
profile-local. Historical copied plugins/agents/OmO assets are not loaded.

Inherited `OPENCODE_*`, XDG and credential-like environment overrides are stripped
from native launches, including shell-tool tokens and SSH auth sockets. Use
explicit profile-local connections, not ambient credentials.

### OpenCode Team AI Handoff

In a BEST or FREE session, open `Ctrl+P` and search **AI Handoff**, or use:

| Scope | Markdown | JSON (schema version 1) |
| --- | --- | --- |
| Latest assignment | `/handoff` (also `/copia-resoconto`) | `/handoff-json` |
| Whole session | `/handoff-sessione` | `/handoff-sessione-json` |
| Changes since the last successful copy | `/handoff-incrementale` | `/handoff-incrementale-json` |

Use the TUI slash completion; if pasting a slash command, add a trailing space
before pressing Enter. The report distinguishes explicit STOPs, cancellations
of the previous prompt, continuations, and historical approvals from the
current request. These categories come from bounded text excerpts, not from
an inference call. Synthetic notices and compaction do not start an assignment.
When invoked from a child tab, the report starts at the root
session and reads related descendants. Incremental export falls back to the
session if there is no valid checkpoint. It compares evidence fingerprints, so
an already-running tool or child can be reported again when its state changes.
Native TUI storage keeps only the checkpoint ID and bounded evidence
fingerprints in the profile's private state directory. The checkpoint advances
only when the host confirms the clipboard write; an unconfirmed terminal write
does not count.

On Team runtimes with server-side Handoff, enter the same command in the mobile
work session, then open the new **AI Handoff · Markdown/JSON** session from
Recent Sessions. Use the app's Markdown export or copy the output from that
session. After copying, send `/handoff-confirm` **in the report session** (or
`/handoff-confirm SESSION_ID` from the originating work session). Preview,
generation and export never confirm a copy. Mobile maintains a separate
checkpoint from the TUI and retains one unchanged report per profile.
If the app submits a slash command as a chat message, it may show a send
error: the server rejects prompt admission deliberately. Check Recent
Sessions for the report before retrying.

Markdown and JSON use the same read-only extractor. It distinguishes
**OBSERVED** evidence, **REPORTED** statements and **UNKNOWN** facts, with native
references when available. The operational summary and next step use the most
recent relevant coordinator result, not the last historical GO. A recorded test
rerun can supersede a failing outcome for the same test scope, but a technical
PASS does not certify installation,
production qualification or recovery; historical GO is not current consent.
Model totals are recorded assistant steps and tokens, not a provider request or
quota ledger. The report flags history/output limits (240 root messages, 120
per child, 24 descendants, 110 evidence rows). Free text is filtered and
excerpted, not a transcript; review it before sharing. No model, shell command
or external submission is triggered by copying the report.

For standard OpenCode V2, try the same package with
`OPENCODE_CLI_CONFIG_CONTENT='{"plugins":["/absolute/path/to/brew-opencode-team/shared/session-report"]}' opencode`.
No settings file is edited; an inline `plugins` array replaces the configured
CLI plugin array for that invocation.

### Setup options

- `OPENCODE_TEAM_OPENCODE_BIN=/absolute/path/to/opencode`: trusted V2 executable.
- `OPENCODE_TEAM_DEPENDENCY_ROOT=/absolute/path`: dependency content only.
- `OPENCODE_TEAM_ECC_SOURCE=/absolute/checkout`: clean local skills/LICENSE Git
  source; its actual commit is reported and may differ from the official pin.
- `OPENCODE_TEAM_BEST_MODEL=openai/MODEL_ID`: Build/Plan/Reviewer; must support
  low/medium. `OPENCODE_TEAM_BEST_GO_MODEL=opencode-go/MODEL_ID`: General only;
  summary/compaction retain the verified continuity model. Setup does not verify
  alternate-model entitlement.
- `OPENCODE_TEAM_RULES_FILE=/absolute/path/AGENTS.md`: another existing common
  rules source, referenced only; keep it outside generated profile files.

## Migration and rollback

Setup transactionally manages the two server configs, profile instruction files
and the report plugin files in each profile's private CLI discovery directory.
Changed files are backed up at `CONFIG_ROOT/backups/BACKUP_ID` (directories 0700,
files 0600). Unchanged setup does not rewrite them or create another backup.
Both profiles are preflighted before replacement; writes use atomic rename.
A journal restores prior configs after write failure or on the next setup after
interruption. Launch checks lock/journal before and after native version discovery.
A stale `.setup-lock` requires owner inspection: verify no setup is running,
remove **that lock only**, then rerun setup for journal recovery.

```sh
opencode-team rollback BACKUP_ID
```

Rollback backs up the current configuration, then restores owned config paths
only—never databases or credentials. Back up profile data separately before V2
database migration; unknown DB formats are not converted by this package. A
restored V1 config is archival: never run V1 against a migrated DB.

V2 accounts live in SQLite. Preserved `auth.json` does not establish imported
accounts; check `best auth list` and prefer independent `/connect`. Intentional
native migration requires a secure **V2 Credential.Entry array**, not the legacy
object (`Expected array`). Protect exports with 0600 permissions and never share
classic's rotating OAuth refresh token between independent stores.

Historical profile data, backups, caches and LaunchAgent files are not deleted.
Removed commands (`daily`, `openai`, `go`, `best-ecc`, `best-native`, `deep-audit`
and runtime/maintenance aliases) fail rather than silently redirect. Owners must
explicitly unload obsolete OS jobs; setup does not manage them.

## FREE Hybrid boundary

Native `provider.use` filters provider IDs, not models. FREE therefore uses a
singleton `team-free` provider without canonical catalog inheritance, at
`https://opencode.ai/inference/openai/v1`, with empty API key/Authorization and no
credential environment. All other providers are denied, including historical
paid accounts. Outages/rate limits must fail, not consume a paid account.

The provider exposes the verified zero-cost catalog (models.dev cost 0, tool
calling proven at qualification time): `deepseek-v4.1-flash-free`,
`beam-free`, `mimo-v2.6-flash-free`, `big-pickle`, `flint-40b-free`,
`iceman-free`, `longcat-2.5-free`, `nemotron-3.5-lightning-free` and
`nemotron-3.5-super-vl-free`. Deprecated or restricted candidates
(`glm-5.3-flash-free`, `minimax-m3.1-flash-free`, `inkling-2-small-free`) are
excluded. Every entry declares `cost: { input: 0, output: 0 }`.

| Responsibility | Native model |
| --- | --- |
| Build (coordinator), Plan, Reviewer | `team-free/deepseek-v4.1-flash-free` |
| Explore (read-only analysis) | `team-free/beam-free` |
| General, title, summary, compaction | `team-free/mimo-v2.6-flash-free` |

Simple tasks stay with Build; meaningful scoped work delegates through native
V2 subagents to Explore or General only, at most two concurrent, never
recursively (`experimental.subagent_depth: 1`, children deny `subagent`).
`OPENCODE_TEAM_FREE_MODEL` accepts only `team-free/<verified id>` and setup
fails otherwise, so no unverified or paid model can reach the generated config.

Permissions: ordinary reads, searches, workspace edits, tests, lint/typecheck,
ordinary shell commands, non-destructive git and authorized delegation are
allowed natively, so routine work runs without prompts. Explicit prompts remain
for destructive commands, any remote `git push`, credentials and secrets,
`sudo`/`launchctl` and infrastructure CLIs, `~/Library/LaunchAgents/*` edits and
every directory outside the workspace. Secret reads ask instead of failing.
There is no configured `*`/`*` allow wildcard and no `provider.use allow *`;
`opencode --auto` must not be used to bypass these rules. `shared/free-hybrid.md`
documents the full policy and per-model data-handling caveats.

This is **not an adversarial billing sandbox or perpetual free-service promise**.
Trusted project/system/Console config, plugins and host shell/network authority
can change boundaries. Do not add credentials, alter the endpoint/header or run
untrusted project config expecting isolation. Free availability is promotional
and can end without notice; unavailability is never permission to spend.
Zero catalog cost is not an invoice audit, and the local budgets are not a
usage guarantee. Never paste secrets or confidential data into prompts: several
free models collect feedback data or log requests.

## Verification

See [test commands and boundaries](tests/README.md), [recorded validation and
pending rollout checks](docs/validation.md), and [V2 compatibility/sources](docs/opencode-v2-compatibility.md).

## Release preparation

`VERSION` identifies the source release. The stable formula is updated separately
after the immutable tag archive has been downloaded and hashed. Do not use a
local staging checksum as an official release checksum.
See [Quota Governor diagnostics](docs/best-quota-governor.md). The user Extra
Usage OFF declaration is now persistent and revocable (no 1-hour expiry), so it
no longer blocks publication; global activation and local upgrade still require
current BEST instance coverage to be verified.

The workflow deliberately separates candidate testing from publication. The
following is the release procedure; completed gates are recorded in validation:

For local preparation, freeze reviewed source in a commit first, then use the
existing staging renderer to generate the complete archive-bound handoff:

```sh
commit="$(git rev-parse HEAD)"
work="$(mktemp -d "${TMPDIR:-/tmp}/opencode-team-release.XXXXXXXX")"
git archive --format=tar.gz --prefix=opencode-team-candidate/ "$commit" > "$work/source.tar.gz"
ruby .github/scripts/render-staging-formula.rb --handoff "$work/source.tar.gz" "$commit" "$PWD" "$work/handoff"
cat "$work/handoff/OPERATIONS.md"
```

Run the **complete preparation command generated in `OPERATIONS.md`**. It binds
the existing guarded packaging tests to that commit, archive SHA-256 and source
tree, and requires the formula, verifier and operational instructions before and
after testing. Only `RELEASE_PREPARATION=PASS` completes this local preparation;
plain packaging PASS or `HANDOFF_VALID` does not. Missing files, a different
archive/commit, or source drift fail explicitly. The generated installation
command independently rechecks identity and still requires separate GO.
An intact older handoff remains valid for its pinned commit; these checks do not
decide which version the operator authorizes.
Local fixture PASS is not a real Homebrew installation, operational qualification
or incident closure. Generation/testing does not install, run setup or publish.

1. After approval, commit and push the reviewed source to canonical `master`
    using the candidate `VERSION`; no temporary branch or worktree is needed.
   Run **Homebrew Install** manually on `master`: Phase A installs the exact
   candidate archive into an ephemeral tap. Local tests are not remote CI evidence.
2. Only after Phase A succeeds, authorize the immutable `vVERSION` tag on the
   **same commit**. The tag workflow validates the published source archive.
3. Measure that official archive's SHA-256, update the stable formula URL/checksum
    together, and push the metadata commit. The `master` push validates the clean
    stable-tap install. For an explicit checksum recheck, dispatch on `vVERSION`
    with `official_archive_sha256` (not on the later formula-metadata commit).
4. Enable `publish_stable_release` only after those gates pass. Install/upgrade
   the stable package separately; never migrate credentials automatically.

Do not replace the old checksum with the local candidate archive's checksum,
retag an existing release, or claim the candidate is available from the stable tap.
