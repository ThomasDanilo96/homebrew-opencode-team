# OpenCode V2 compatibility notes

The V1/OmO implementation was removed, not ported. Profiles use native V2 agents,
permissions, skills, MCP and sessions; there is no V1 fallback. See [README](../README.md)
for current roles/storage and [validation](validation.md) for executed evidence.

## OpenCode Team runtime releases

`opencode-team version` reports the Team release; `opencode-team best --version`
reports the packaged OpenCode runtime. The `0.3.15` candidate pins upstream
OpenCode V2 `2.4.4`. The stable tap continues to point to Team `0.3.14` until
the candidate passes release validation and is promoted.
The packaged TUI checks Team's stable release at startup and when `/update`
is requested. Its Update dialog shows the Homebrew command; it never replaces
the packaged binary or restarts the service. Standard OpenCode still uses its
own updater.

- **Discovery and qualification:** GitHub Actions checks the official
  `anomalyco/opencode` stable V2 releases at 03:35 UTC. It skips an already
  distributed version and records each upstream tag/commit and Team pin/patch
  combination it attempts. It verifies the tag and commit, locks the retrieved
  source archive, and checks the existing patch byte-for-byte against it. If
  compatible, CI prepares a separate candidate source archive and runs the
  same runtime matrix automatically. If incompatible, CI reports the failed
  hunks and stops. It never rewrites the patch or the checked-in pin.
- **Artifacts and release gates:** the existing qualification matrix builds
  macOS arm64, Linux arm64 and Linux x64 and exercises the staged Homebrew
  install, scheduler, TUI and upgrade/rollback. The Homebrew Install workflow
  consumes the checksum-locked artifacts for the exact candidate commit.
  Phase A stages the package; Phase B validates the official tag archive.
  Generated candidates use separate, short-lived artifacts and are qualified
  only when all three targets pass. To promote one, use its pin and source
  changes on the release branch; the normal gates then bind the result to the
  actual Team commit and tag. Neither daily discovery nor Phase A can publish.
- **Publication:** an explicit master dispatch can still publish after Phase
  B. Tag-triggered publication is off unless a maintainer sets the repository
  variable `TEAM_AUTO_PUBLISH=true`; it then requires successful Phase B on
  that exact tag, the `stable-release` environment, and all existing tag and
  artifact checks. Keep deployment protections configured on that environment.
  The workflow does not create tags or promote the stable tap.

On supported Homebrew installations, automatic installation is off by default.
Opt in with a mode-`0600` `~/.local/state/opencode-team/update.json` containing
`{"enabled":true}`. Set `enabled` to `false` to disable it. The existing
04:15 maintenance task checks the official Team release, refreshes only the
Team tap if needed, and requires the stable formula to match the published
version and the tap's canonical `origin/master` blob. It uses Homebrew's
checksums and lock and never compiles OpenCode locally.

Close Team clients and stop managed BEST and FREE services normally after
their work finishes to leave an installation window. The job deliberately
defers an idle but running service: a snapshot of its activity would not
prevent a new local or remote admission during the upgrade. Queued work,
active jobs, retained reservations, launch leases, a pinned formula, and
uncertain state also defer. Linux uses the existing 04:15 user timer.
Consult the existing maintenance receipt for the reason.

In the pinned 2.4.4 runtime, local clients and OpenTunnel HTTP share
[`ServerProcess.dispatch`][maintenance-dispatch]. A request can pass dispatch
and only later write to the inbox. The [automation loop][maintenance-automation]
and already upgraded [terminal sockets][maintenance-terminal] can admit work
without another HTTP dispatch. The built-in stopping state is part of teardown:
it closes connections rather than fencing admissions and waiting for their
owners. A live upgrade would need a native admission gate shared by those
owners, held through their quiescence check and coordinated exit. The Team
launch lock alone cannot provide that guarantee.

[maintenance-dispatch]: https://github.com/anomalyco/opencode/blob/5b84793faccfc258d866080ae3d9bdc3586c6ae9/packages/server/src/process.ts#L206-L241
[maintenance-automation]: https://github.com/anomalyco/opencode/blob/5b84793faccfc258d866080ae3d9bdc3586c6ae9/packages/core/src/automation.ts#L676-L726
[maintenance-terminal]: https://github.com/anomalyco/opencode/blob/5b84793faccfc258d866080ae3d9bdc3586c6ae9/packages/server/src/handlers/persistent-pty.ts#L263-L280

On an upgrade failure the updater attempts to relink the previous keg and
keeps `~/.local/state/opencode-team/maintenance/rollback-keg.tar.gz`. If an
interruption leaves the link unverified, `.setup-lock` stays in place. The
next scheduled run clears an abandoned updater lock only after Homebrew
confirms that the linked keg and its runtime are intact. If the link is torn,
restore and verify the previous keg with Homebrew before removing the
abandoned lock. Keep session, pairing, and profile files in place; the
archive contains only the previous keg.

Local qualification for the 2.4.4 candidate passed on macOS arm64: the native
Governor and Session Guard fixtures, the real idle-sleep assertion test, both
profile launcher checks, and packaging, publication-gate and maintenance
regressions. The isolated Homebrew run could not fetch dependencies through
its network-denied sandbox. Full Linux runtime qualification and live iOS
pairing are not certified by those tests.
On isolated Linux arm64 and x64, Homebrew was exercised with checksum-locked
fixture packages: it deferred an open profile, upgraded after it closed,
and relinked the previous keg after an invalid runtime manifest. The test
verified the rollback archive and unchanged profile databases.
The `remaining_checks` dispatch input on a `qualification/*` branch runs the
Linux matrix and the real staged Homebrew upgrade/rollback on both Linux
targets, without scheduling macOS again. Its artifacts cannot be used by the
publication workflow.

## CLI and discovery

- The launcher requires a parseable V2 version. Version/config presence and
  `doctor` do not prove network, OAuth, model or MCP operation.
- With real **V2 2.0.32**, `--standalone` must be in subcommand scope. `run`,
  `models`, `auth`, `session` and `api` accepted it; `mcp list` and `debug config`
  rejected it. The launcher preserves native errors rather than removing isolation.
- Use a supported API/session and an actual Serena call for MCP acceptance. An
  empty lazy MCP list before a session loads is not proof of failure.
- Standalone avoids classic's shared service; explicit server/attach/service
  options can change that boundary. Project/system/Console configuration remains
  relevant; profile config and tool permissions are not an adversarial sandbox.

### Native mobile pairing on 2.3.2

`opencode-team best service status` and `opencode-team free service status`
discover only the selected profile's native managed service; neither starts it.
`stopped` means no ready managed service was discovered, **not** that no
standalone server is using the database. Profiles stay standalone until
explicitly adopted; updating the launcher alone does not switch them.

- Let all clients for the chosen profile finish and exit normally, including
  any legacy service or retention job. Do not start it from an old launcher
  during or after cutover. Run `opencode-team best service adopt`, then
  `opencode-team best service start`; substitute `free` for FREE. Adoption
  checks for a running service and open database files. It retains the profile's
  database, configuration and provider credentials and assigns a dedicated
  loopback port (BEST `49376`, FREE `49377`). Native recovery assumes previous
  owners are gone; the file-handle check is not a lock on external binaries.
- Once adopted, normal Team CLI commands and BEST quota refresh/report use the
  native shared service. For rollback, wait for work to finish, run `service
  unset remote` if enabled, `service stop`, and `service release` for the
  selected profile. Keep the prior keg and leave the database in place.
- Disposable BEST-like and FREE-like loopback services ran simultaneously with
  separate roots. Both loaded the configured Build model and Reviewer; native
  pairing rejected unauthenticated requests, reused codes, and cross-profile
  tokens. This did not qualify real provider accounts, the full Team workflow,
  the public relay, or the iPhone app.
- `pair --remote` exposes the profile service, not a single session. Native
  OpenCode remembers consent, and enabling remote on an already running
  service stops and starts it. After verifying unauthenticated access returns
  `401` on the dedicated service and while it has no active work, run
  `opencode-team best pair --remote` in a private Mac terminal and scan the QR
  in the iPhone app. Keep the pairing link and QR private. Redeeming a code
  yields a service-wide credential; removing the tunnel does not revoke it.
  Rotating the native service password revokes tokens. FREE does not need a
  tunnel for its local service.
- The packaged Session Guard protects the full terminal composer, not the
  mobile composer. Pairing does not add its pre-submit dialog or draft safety
  to the iPhone app. A server-side prompt veto is not equivalent to that UI.

### BEST Auto Caffeinate on macOS

The BEST runtime holds one idle-system-sleep assertion while it owns runnable
session work, jobs, or direct shell requests. It releases the assertion after
60 uninterrupted idle seconds or when that runtime exits. Open chats, parked
inbox items, and OpenTunnel do not hold it. The assertion does not prevent
display or lid sleep. FREE and Linux are unchanged.

### AI Handoff on mobile and Desktop

Pairing authenticates the app to BEST but does not transfer TUI code or
clipboard access. Team's server-side Handoff registers the same seven slash
names when native transcript reading and import are available to the plugin.
Stock 2.3.2 still uses the TUI-only part.

On 2.3.2, a [server command][handoff-command-api] can advertise a name and run
without calling a model, but `session.command` returns `204 No Content`: it has
no report result or clipboard acknowledgment. Plugin RPC can return the report
to a client that implements that flow; the [official iPhone app][handoff-mobile]
does not document a plugin UI or clipboard callback for it. This is the native
App Store companion, not the responsive OpenCode web UI. The
`Panel.mobile` option changes how an **already loaded** GUI panel renders on a
narrow screen; it does not load external GUI plugins. At the 2.3.2 pin the
[web host runs built-ins only][handoff-web-host], and the
[experimental Desktop GUI API][handoff-desktop] loads plugins from Desktop's
own service, not from a connected remote Team service. No test ran against a
physical iPhone.

The native session export reads session metadata and messages for a JSON
transcript download; it does not call AI Handoff or provide a clipboard receipt.
Experimental **local artifacts** can carry Markdown and JSON outside the
transcript. On a disposable loopback instance of the packaged 2.3.2 runtime,
the artifact API returned exact fixture bytes with authentication (`200`) and
refused anonymous reads (`401`); no session was created. However, the
[built-in viewer's Copy action][handoff-artifact-copy] only writes locally and
shows a toast. It sends no receipt to the server or plugin. A successful
artifact read, preview, or download must not advance the checkpoint.

Do not use a synthetic message as an output channel: `resume: false` stops
the immediate wake but still puts the report in the session inbox, where a
later turn can consume it. Team instead imports a separate report session
that rejects ordinary prompts, with a single projected background-shell
output record. No command runs and the native model adapter omits those records. The physical iPhone
export of a fixture of that type preserved both Markdown and JSON. The user
confirms a copy explicitly, so the server does not infer a clipboard receipt
from an authenticated preview or export.

[handoff-command-api]: https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/server/src/handlers/session.ts#L326-L358
[handoff-mobile]: https://opencode.ai/mobile
[handoff-web-host]: https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/app/src/runtime/plugin/root.tsx#L43-L67
[handoff-desktop]: https://opencode.ai/v2/docs/build/plugins/gui#where-gui-entries-load
[handoff-artifact-copy]: https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/gui-plugins/src/file/artifact-toolbar.tsx#L53-L61

## Model selection and policies

- Root `model` currently drops `#variant`; agent/command references retain it.
  BEST uses Build `#low` **and** native per-model `settings.reasoningEffort: low`.
  Optional Plan/Reviewer use `#medium`. Explicit session/CLI variants can override
  the default; historical sessions are not rewritten.
- Selecting a primary agent by ID does not necessarily change a session's stored
  model. Native children select their own configured models; overriding all of
  them with the parent's model defeats the intended role split.
- Catalog presence is not entitlement. Without Go connected, implicit native
  selection was observed using available OpenAI; explicit unavailable Go selection
  failed. Both Go and OpenAI are now live-tested in disposable BEST roots.
- `provider.use` filters **provider IDs**, not models. FREE uses its own singleton
  `team-free` provider, no canonical catalog inheritance, empty API key/Authorization
  and explicit model selections for every helper. Allowing built-in `opencode`
  alone would not exclude that provider's paid catalog/accounts.

## Rules, credentials and migration

BEST explicitly references the original `~/.config/opencode/AGENTS.md` because
profile XDG discovery is isolated. `OPENCODE_TEAM_RULES_FILE` selects another
existing source. Neither source is copied or written; sharing instructions does
not share provider policies, permissions, hidden harness context or accounts.

V2 stores accounts in SQLite. Its migration docs describe supported legacy auth
import, but fresh-bootstrap testing left `auth list` empty despite `auth.json`.
Check actual native accounts and prefer independent `/connect`. Native
`auth export`/`auth import` requires a **V2 Credential.Entry array**; importing the
legacy object failed with `Expected array`. No converter or automatic token copy
is installed. Protect intentional exports with 0600 permissions, never print
secrets, and do not share classic's rotating refresh token across independent
stores. Do not edit SQLite to manage accounts.

Native V2 may migrate its DB at launch. The launcher preserves the existing data
location and does not convert unknown formats; take an independent data backup.
Config rollback does not undo DB migrations. Do not run V1 against a migrated DB.

For subscription usage, choose OpenAI ChatGPT OAuth, not a separately billed API
key. Go's Console “Use balance” can spend extra credits after the allowance; the
owner must disable it there if desired. Local model/policy configuration cannot
enforce server-side billing settings or future FREE pricing/privacy.

## Session Guard — not enabled on 2.3.2

See the [separate patched prototype](session-guard-prototype.md). This section
describes the unmodified OpenCode binary, where Session Guard is still off.

OpenCode 2.3.2 can stop **server admission**, but its public TUI plugin API
cannot stop the whole **composer submission** before side effects:

- The server [`session.hook("prompt")`][prompt-hook] runs before attachment
  resolution, durable inbox admission and agent execution. A thrown error
  prevents admission in 2.3.2, but is an HTTP 500, not a typed rejection or a
  confirmation request. `context`/model hooks and execution events are later
  than admission and cannot provide this protection.
- The [native composer][composer] commits any staged revert **before** it
  sends the prompt to that hook. It can also submit pending editor context as
  a separate synthetic message first. Restoring the draft on rejection does
  not undo either operation. The normal error handler restores the draft
  only while the original composer is mounted and still empty.
- The [public TUI API][tui-api] exposes native dialogs, but does not expose
  a cancellable composer-submission callback with the exact draft, attachments
  and target session. Overriding a key binding is not a submission gate: the
  composer also calls `submit()` directly, including from its input submit
  handler. A dialog via plugin RPC could acknowledge a suspended server
  request, but cannot place the guard before the composer's revert commit.

**Native check:** two disposable BEST/FREE test roots used the installed
2.3.2 binary, separate state, and a loopback counting provider with external
network denied. In each root two ordinary prompts reached that provider
(positive control). A throw-only test plugin refused a marked prompt sent via
the native API: HTTP 500, no new inbox item, no history change, no additional
provider call. After staging a revert at the second ordinary user message,
sending the marked prompt from the native TUI also produced no inbox item or
provider call. The TUI showed a send error and restored the draft, **but
consumed the revert and removed the existing message**. No real session was
used for this test.

This violates the no-history-change requirement even with a perfect
classifier. Do not ship the throw-only probe, partially intercept Enter, or
install a warning-only plugin labelled as a guard. Revisit when OpenCode
exposes a cancellable pre-submit decision before revert/editor-context
operations, retaining the exact draft on cancellation and allowing a
one-time confirmation for that submission and session. The separate prototype
adds that decision point without changing AI Handoff.

[prompt-hook]: https://github.com/anomalyco/opencode/blob/v2.3.2/packages/core/src/session/prompt.ts#L34-L54
[composer]: https://github.com/anomalyco/opencode/blob/v2.3.2/packages/tui/src/component/prompt/index.tsx#L1334-L1379
[tui-api]: https://github.com/anomalyco/opencode/blob/v2.3.2/packages/plugin/src/tui/context.ts

## Official V2 sources

- [Migration](https://opencode.ai/v2/docs/migrate-v1), [configuration](https://opencode.ai/v2/docs/config), [CLI](https://opencode.ai/v2/docs/cli)
- [Agents/session models](https://opencode.ai/v2/docs/agents), [instructions](https://opencode.ai/v2/docs/instructions)
- [Providers](https://opencode.ai/v2/docs/providers), [model catalog](https://opencode.ai/v2/docs/console/models), [Go limits/balance](https://opencode.ai/v2/docs/console/go)
- [Policies](https://opencode.ai/v2/docs/policies), [permissions](https://opencode.ai/v2/docs/permissions), [MCP](https://opencode.ai/v2/docs/mcp-servers)
