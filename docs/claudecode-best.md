# ClaudeCode BEST

An opinionated, isolated profile for Anthropic's native
[Claude Code](https://code.claude.com/docs): a Sonnet coordinator, read-only
Haiku scouting, OpenAI Codex through its official plugin, selected skills and
MCP servers, a status line and an offline handoff report. One command:
`claudecode best`.

![ClaudeCode BEST at startup](images/claudecode-best-start.png)

![A session with the two-line status line](images/claudecode-best-session.png)

Both images are real terminal output of a session in a demo folder, rendered with
xterm.js. Account details are hidden and subscription quotas were left out.

## ClaudeCode BEST and OpenCode BEST

| | ClaudeCode BEST | OpenCode BEST |
| --- | --- | --- |
| Command | `claudecode best` | `opencode-team best` |
| Runtime | Native Claude Code | OpenCode V2, Team build |
| Coordinator and workers | Claude Sonnet, Haiku, Codex | OpenAI Sol and Go workers |
| Accounts | Claude subscription and ChatGPT | OpenAI and OpenCode Go |
| Routing | Written instructions | Quota Governor |
| Platforms | macOS 26, Apple silicon | macOS arm64, Linux |

They ship in the same Homebrew formula and keep separate configuration,
credentials and sessions. ClaudeCode BEST has no quota governor.

## Requirements

- macOS 26 on Apple silicon. Nothing else is qualified; on Linux the formula
  installs OpenCode Team only.
- Homebrew. The formula brings Git, Node.js 22 and uv; `jq` is part of macOS.
- A Claude subscription that includes Claude Code, and a ChatGPT plan that
  includes Codex. Qualification used Claude Pro and Max 5x. The launcher accepts Pro,
  Max, Team and Enterprise sign-ins; Team and Enterprise were not tested. API keys
  are not supported.
- Network access during setup.

Which models and how much usage you get depend on your plans. Opus, Fable (Max and Ultra only),
GPT-6.3 Astra, GPT-6.2 Sol and GPT-6 Luna may not all be available to you.
Fable is part of Max and Ultra up to a separate weekly limit; on Pro it bills usage
credits, so keep them off (see `confirm-no-extra-usage`): the instructions then
forbid it and a request that fails is not retried. A missing Codex login stops the
launcher; Codex over quota or unavailable is reported and work continues without it.

## Install

```sh
brew tap ThomasDanilo96/opencode-team
brew trust --formula ThomasDanilo96/opencode-team/opencode-team
brew install ThomasDanilo96/opencode-team/opencode-team
claudecode best setup
```

`setup` writes the profile in `~/.config/claudecode/best` and can be run again at
any time. It installs, only when missing:

- Claude Code 2.1.341 with Anthropic's native installer (`~/.local/bin/claude`).
  An older native install is refused: run `~/.local/bin/claude update`.
- Codex CLI 0.177.4 inside the profile, unless a recent `codex` is on `PATH`.
- Serena 1.7.0, the Playwright Chromium browser, the skills and the Codex plugin
  1.0.6.

## Sign in and start

Use your own accounts. Credentials are never part of the package.

```sh
claudecode best auth login
claudecode best codex login          # add --device-auth if you need it
claudecode best confirm-no-extra-usage
cd your-project && claudecode best
```

`confirm-no-extra-usage` must be run in a terminal: you type `yes` and press Enter
(it gives up after two minutes, and a piped answer is refused). It asks you to check that Claude usage credits are off and
that Codex has neither paid credits nor automatic reload. It records your answer;
it cannot monitor billing. Signing in again through the launcher clears it.

The launcher also removes API-key and provider variables from the environment,
requires a claude.ai subscription and a ChatGPT login, keeps fast mode off and
refuses permission bypass. An in-session `/login`, a plain `codex login`, Desktop
and later billing changes are outside its checks.

## Update

```sh
brew update
brew upgrade ThomasDanilo96/opencode-team/opencode-team
claudecode best setup
```

This also updates OpenCode Team. The launcher reminds you when `setup` is
pending. Updates keep logins, sessions, memory and your preferences (model,
language, view, notifications, Codex model). Billing, permission, hook and status
line settings are reset to the product values. An edited `CLAUDE.md` is saved as
`CLAUDE.md.backup-*` before being replaced. Your own MCP servers named `serena`
or `playwright` are left alone.

Claude Code's auto-updater is off inside this profile; update it deliberately
with `~/.local/bin/claude update`.

## Uninstall

```sh
claudecode best uninstall
```

This removes the components that `setup` added and the Desktop block. Logins,
sessions, memory, Codex history and handoff reports stay in
`~/.config/claudecode/best`. Claude Code itself, the Playwright browser cache,
`~/.impeccable` and the uv cache stay too. `brew uninstall opencode-team` also
removes OpenCode Team.

## Claude Desktop and iPhone

Optional, and never changed by `setup`:

```sh
claudecode best desktop enable    # or: disable
```

`enable` adds a marked block to `~/.zprofile` that points Desktop's **Code** tab
at this profile; quit and reopen Desktop. It affects only Desktop, and does
nothing if you already have such a block. It replaces the `~/.claude` profile you
may be using in Desktop until you disable it.

In Desktop's Code settings keep **Allow bypass permissions mode** off. Desktop
signs in separately, remembers its own model and permission choices, and may list
models that need paid credits. It does **not** run the launcher's sign-in or
billing checks and also loads project settings and Desktop connectors. Keep
usage credits off on the account. Desktop does not show the status line.

For iPhone, open **Code** in the Claude app with the same account. Remote Control
starts automatically (`remoteControlAtStartup`; set it to `false` in
`settings.json` to turn it off). The Mac must stay on, and its tools are used.

Verified: the same environment block with Desktop 18.57950.2 on one Mac. The
`desktop` command itself is tested only for its file edits, and handoff commands
from iPhone are not verified.

## Models and routing

| Role | Model |
| --- | --- |
| Coordinator | Claude Sonnet, Medium effort |
| Read-only scout | Claude Haiku |
| Advanced implementation, analysis and debugging | Claude Opus, chosen by complexity and capability, not for every delegable part |
| Open decisions on architecture, cross-component, tenant, security, GDPR, data-integrity, migration or structural-refactoring work, and critical review of a plan | Claude Fable through the read-only `strategist` agent, as many consultations as the decisions need |
| A bounded part where Fable's capability matters (high-complexity implementation, delicate refactoring, intricate logic, complex bug, circumscribed structural change) | Claude Fable through the `builder` agent (`Read, Grep, Glob, Edit, Write, Bash`): perimeter, files it owns, contract and acceptance checks; Sonnet verifies and integrates |
| Delegated implementation, refactoring, bug fixes | GPT-6.3 Astra, Medium |
| Complex debugging, architecture, security, critical reviews | GPT-6.3 Astra, High |
| Ordinary assignments (default), or to moderate usage | GPT-6.2 Sol, Medium |
| Small bounded assignments | GPT-6 Luna, Medium |

**Fable** is in `availableModels` (`claudecode best auth status` shows your plan). On Max it is part of the plan up to a separate weekly limit (see `/status`); the Max API credits cannot be used in Claude Code, and past the limit Claude Code may offer usage credits, which must be refused: extra usage stays off (`claudecode best confirm-no-extra-usage`). On Pro and standard Team seats Fable bills credits: the profile instructions forbid using it there, and `setup` restores the product `availableModels` on every run, so the guard is the instruction, not the list. Fable runs only for subagents or an explicit `--model fable`; the coordinator stays Sonnet. The `strategist` agent (`agents/strategist.md`: `model: fable`, tools `Read, Grep, Glob` only, no Bash and no MCP) is the consultation and the `builder` agent (`agents/builder.md`: `model: fable`, tools `Read, Grep, Glob, Edit, Write, Bash`, no `Agent` and no MCP) is the productive Fable path; the launcher denies both with `--disallowedTools 'Agent(strategist)' 'Agent(builder)'` on every plan but Max (an unrecognised plan does not start), and a second `--settings` cannot narrow `availableModels` (the first wins), so that is the only native guard. Starting Fable through `general-purpose` with `model: fable` is no longer the policy and has no native deny on other plans: the instruction and the `--model` check are all that stop it there. A request for a model that is not in `availableModels` is silently replaced by the session model, so the answering model is read from `resolvedModel` in the launch result, else from the subagent transcript, never from the request (a Fable launch on 2.1.341 resolved to Sonnet without any error). The `PostToolUse` hook `model-guard.mjs` on the `Agent` tool reads it for Claude: Claude Code runs the hook at launch, also for a call that waits, and `tool_response.resolvedModel` is there (verified on 2.1.346 against a loopback API, with and without `fable` in `availableModels`). It compares the family of the alias in the call, else of the `model` in the agent file, with the resolved id, and adds one notice when they differ; with no field, no alias or an agent outside the profile it says nothing. It reports after the fact, never retries, asks no model and prevents no billing. The status line snapshot has no Fable counter.

Claude is always the coordinator, architect, main developer and final owner; Codex
is the preferred complementary colleague. The orchestration policy (coordinator role, Assignment, a table of who owns which kind of part, Codex models, subscription balance) is one file, `orchestration.md`, which the launcher passes with `--append-system-prompt-file`; the profile `CLAUDE.md` keeps the engineering standard, the security and billing rules, documentation, quality and the gate, which every specialist reads. The project's own agents keep their procedures, tools and models. The weekly pace of both subscriptions reaches the coordinator as one line (`Pace: ...`) from the `pace.mjs` hook (`SessionStart` and `UserPromptSubmit`): it reads the status line quota snapshot and the newest Codex rollout already on disk, compares each with the share of its weekly window elapsed (more than 15 points under pace, on pace, more than 15 over, or 90% used), says it at the start of a session and again only when the picture changes or six hours pass, and reports a snapshot missing, past its reset or older than 12 hours as such. It makes no request and no network call. Codex under pace favours it for the independent productive parts it suits; Claude under pace leaves room for `builder` and Opus. The indicative targets are about 85-90% of the week for Claude Max and about 90% for Codex, with no extra budget; they are not a requirement and nothing is created to consume quota. The Codex snapshot changes only when Codex runs. This is a signal and an instruction, not a router.

The Codex plugin has one default model, set in the profile's
`codex/config.toml`; change it there if your plan lacks it. The profile
`CLAUDE.md` tells Claude when to pass `--model`. This is an instruction, not an
enforced router. `/codex:rescue`, `/codex:review`,
`/codex:adversarial-review`, `/codex:status` and `/codex:result` work as in the
official plugin. Do not enable its review gate.

Claude treats Codex as an independent colleague, not an occasional inspector, by
instruction only (no hook or router). When it plans a non-trivial mandate it
decides who does each part: Codex can take an implementation, a whole bounded
assignment, a refactoring, a bug fix, an investigation or a review, in parallel
and in the background when the parts are independent, with write access only
where files must change. Claude reads Codex's diff and runs the acceptance checks
before integrating. It asks for a read-only second opinion on complex debugging or
architecture and after two failed reasoned attempts, and requests one read-only
review of its own work when the gate requires it or the risk justifies it
(refactoring, security and tenant isolation, migrations, deploy), as a gate before
deploy, publication, migration or completion; a user's "GO" does not replace it. The project's ticket
and pull request commands keep their flow. Claude verifies every Codex
conclusion and remains responsible. Limits found in the installed plugin:
`codex-rescue` writes unless the prompt says read-only; it cannot call the native
`/codex:review` commands, so Claude's own review is a read-only task; the plugin
does not enforce exclusive files in parallel work; write delegations have been used on real
work (technical documentation, the labels of a form, a status line change) and integrated after
reading the diff; the job record does not state
which model ran; an empty answer means Codex was unavailable, not "no findings".
When Codex is unavailable, the missing mandatory review is reported, never passed.

## Start screen

A new interactive session opens with the MONARCH EDITION screen (about 4.5
seconds): a portrait emerging from the dark with a violet eye, the crown, MONARCH
EDITION, ARISE, `CLAUDECODE BEST` with the installed version, and THE SHADOW ARMY
with the seven configured models and their roles. "Configured" does not mean
that your plan includes them all; availability follows your own plans. Any key
skips it (that key is consumed, whatever else you typed stays for Claude Code),
and so does Ctrl-C.

It is plain terminal output from `teams/claudecode-best/awaken.mjs`, run by the
launcher with the profile's Node after its checks and before Claude Code starts:
no file written, network, model or token, and nothing reaches the AI context. The
text is rendered by the terminal; only the portrait is half-block pixels, prepared
in advance (`teams/claudecode-best/awaken/portrait.json`, 4.4 KB).

- **Switch it off:** `touch ~/.config/claudecode/best/no-awaken`, or
  `BEST_NO_AWAKEN=1` for one launch. `NO_COLOR` or `TERM=dumb` gives the text only,
  without pauses.
- **Never shown** without a terminal (pipes, redirections), for `-p`, `--continue`,
  `--resume`, `--output-format`, `--input-format`, the subcommands and the
  administrative commands (`setup`, `uninstall`, `auth`, `confirm-no-extra-usage`,
  `--version` ...).
- **By terminal:** 24-bit colour and at least 120 columns by 39 rows: the whole
  screen with the portrait (24-bit is assumed from `COLORTERM=truecolor` or
  Terminal.app on macOS 26 or later). Otherwise, from 66 by 28, the panel without
  the portrait (256 colours). Smaller: one line.
- **The portrait** is the default one shipped in `teams/claudecode-best/awaken/portrait.json`:
  a data file apart from the code, to be replaced freely. It depicts Sung Jinwoo
  from *Solo Leveling*; the project is not affiliated with or endorsed by the
  work or its owners, and the distribution rights of the character have not been
  verified (a residual risk the maintainer accepts). Your own portrait stays on
  your machine and wins over the bundled one: `python3
  teams/claudecode-best/awaken/make.py image SRC CROP EYE
  ~/.config/claudecode/best/awaken/portrait.json` (CROP and EYE are
  `left,top,right,bottom` in source pixels; needs Pillow). `make.py original`
  draws an alternative original character (a crowned helm) to ship instead.

Tests: `python3 tests/claudecode-awaken.py` (behaviour, on a pseudo-terminal). How
it looks is judged on a real terminal.

## Skills and MCP

| Component | Version | Used for | License |
| --- | --- | --- | --- |
| Serena MCP | `serena-agent` 1.7.0 | semantic code navigation | MIT (package metadata) |
| Playwright MCP | `@playwright/mcp` 0.0.83 | isolated headless UI checks | Apache-2.0 |
| Context7 CLI | `ctx7` 0.8.1, on demand | library documentation | MIT |
| `documentation-lookup` | in this repository, adapted from Context7 | when to use Context7 | MIT |
| `project-documentation` | in this repository | project docs | MIT |
| `frontend-design` | `anthropics/skills` `41bbe19` | new interfaces | Apache-2.0 |
| `design-taste-frontend` | taste-skill v2.1.5 | art direction | MIT |
| `redesign-existing-projects` | taste-skill v2.1.0 | improving interfaces | MIT |
| `impeccable` | skill-v4.13.7 | audit, accessibility, polish | Apache-2.0 |
| `tdd-workflow`, `verification-loop`, `security-review` | ECC `b92f181` | engineering checks | MIT |
| Codex plugin | `openai/codex-plugin-cc` 1.0.6 | Codex delegation | Apache-2.0 |
| Codex CLI | 0.177.4 or later | Codex runtime | Apache-2.0 |

Third-party components are not copied into this repository: `setup` downloads
them from their publishers at the versions above, with their license files where
the publisher ships them. Claude Code is Anthropic's proprietary software under
Anthropic's terms. Newer Serena releases use a different license; the pinned
version is not upgraded automatically.

Design skills are picked by task, one at a time. taste-skill 2.5.x is not used
because it adds a `Stop` hook, large assets and mandatory animations. impeccable
downloads its engine (checksum pinned) to `~/.impeccable` on first use; its
telemetry, update check and engine network requests are disabled, and no
impeccable plugin or hook is installed. `design-taste-frontend` needs Chrome or
Chromium for its inspector and can download public-domain images. These skills
may write `.impeccable/` or `.taste-skill/` in a project; keep them out of Git.

## Project knowledge and local commands

The CLI keeps `--setting-sources user`, so a repository's `.claude/settings.json`,
hooks, MCP servers, environment and permissions are never loaded. In a Git
repository the launcher adds, as plain text:

- `AGENTS.md`, `CLAUDE.md`, `.claude/CLAUDE.md` and `.claude/rules/` (path-scoped
  rules are only named), appended to the system prompt;
- `.claude/commands/` and `.claude/agents/` as `/progetto:<name>` and
  `progetto:<name>`, through a session-only plugin. Only descriptive frontmatter
  is kept (`tools` and `model` included); `allowed-tools`, hooks, MCP servers and
  permission modes are dropped. A file with `!` shell lines or `@` references to
  files outside the repository is skipped, as are symlinks leaving it.

The snapshot is taken at startup: restart to pick up changes. Nested `AGENTS.md`,
project skills and other `@` imports are not loaded, and subagents do not receive
the appended instructions (the profile tells them to read the files). `--safe-mode`
and `--bare` load nothing; your own `--append-system-prompt` replaces the
instructions. Imported text is quoted line by line below the launcher's own notes. Treat these
files like any repository text: they can mislead the
model, but cannot change settings or grant permissions. Desktop does not use the
launcher: it loads project files natively, settings included.

The profile creates the missing documentation structure (`AGENTS.md`, `docs/dev`,
`docs/processes`, `docs/brain`, local agents and commands), **in Italian**, at the
first task that changes a repository, and consolidates verified knowledge there.
Typos and read-only requests write nothing. Writing `.claude/` asks for your
approval. The launcher detects what is missing; writing it is still an
instruction, not a guarantee.

## Knowledge consolidation

When a session has changed files and ran, successfully, a verification command
(a check, test, lint or build script, `pytest`, `make`, …) that the project's
`AGENTS.md`, `CLAUDE.md` and `docs/` never name, a `Stop` hook asks once for it to
be written down, with its prerequisites. It reads only the transcript and the
documents, makes no model request of its own, and cannot repeat: the
continuation it causes is never blocked again. A session with no edits, a run without a
successful result, or a command already documented gets no reminder. Text inside quotes,
heredocs and comments, and commands joined by `||`, are never counted as runs. Only the turn that just
ended counts, a script that is not in the repository is ignored, and so is a file handed to a linter
or compiler (the check wants a whole word such as `test` or `ci` in the script name).
The reminder asks for the reusable command, not a list of the files that were run. The next
session finds the procedure in the documents and is told to run it as written.

`handoff/docdrift.mjs` is the deterministic counterpart: no model, read-only, it
lists the repository paths that `AGENTS.md`, `CLAUDE.md` and `docs/` cite in
backticks but that no longer exist. The `project-documentation` skill runs it
before delivering a documentation change, and on the whole repository when the
user asks for an audit. Paths whose first folder does not exist, and bare file
names, are not checked.

## Compaction

Claude Code's own compaction keeps the current mandate: in real-model trials with
a revoked authorization, a replaced command and a file-naming rule, sessions with
and without an extra restoring hook behaved the same, so the product adds none.
The profile `CLAUDE.md` is re-attached as an `instructions` attachment after every `compact_boundary` (checked on the 15 December GIAFFATTO session), so its rules are not lost. The orchestration policy is in the system prompt, which no compaction touches. Claude Code records the system prompt on a conversation's first request (`--system-prompt-snapshot on`, the default, left as is) and a resumed session sends that record even if the file has changed; the new text applies from the first compaction (checked on 2.1.346 with the real binary and a loopback API: new session, resume and compaction). A session started before this version was installed therefore has no orchestration policy until it is compacted or replaced by a new one. Subagents get `CLAUDE.md` but not the system prompt: the coordinator's obligations never reach them.

## AI Handoff

| Scope | Markdown | JSON |
| --- | --- | --- |
| Latest assignment | `/handoff`, `/copia-resoconto` | `/handoff-json` |
| Whole session | `/handoff-sessione` | `/handoff-sessione-json` |
| Since the last confirmed copy | `/handoff-incrementale` | `/handoff-incrementale-json` |

`/handoff-confirm` advances the checkpoint. A hook builds the report from the
current session and blocks the command, so no model request is made. The report
goes to the clipboard and to `~/.config/claudecode/best/handoff/reports/`; add
`mostra` to also print it. From Remote Control (iPhone) the clipboard is the
Mac's and a blocked command's message is not shown. There use `/handoff-remoto
[sessione|incrementale] [json]`, served by the `handoff-remoto` plugin that setup
installs from a local marketplace (`best-handoff`): it runs the same generator and
answers with the report, unchanged, in one fenced block, display-only, so no model
request is made (the iPhone side is not yet verified). `/handoff remoto` stays as
an explicit fallback: the hook writes the block to `reports/<session>.remoto.md`
and a Haiku request repeats it, which costs the whole session context in cache. Pending permission prompts are not recorded, Claude
quota is the last status line reading, and Codex entries cover only jobs the
plugin recorded for that session. Identical file reads with no edit in between
are listed as candidates for redundant work.

## Rollback

Run `claudecode best uninstall` with the version you are leaving, then install the
previous formula version and run `claudecode best setup`. Without `uninstall`, an
older setup keeps hooks added by the newer one. Logins and sessions stay.

## Language, view and status line

The profile answers in Italian and starts in the fullscreen, verbose view with a
Tokyo Night two-line status line: model, effort, project, Git state, context,
session time and, after the first response, subscription quotas. The context
reads `ctx 86% auto · 343k · max 1.0M ↓22k`: the percentage is Claude Code's own, on
its auto-compact window (400k by default on 1M models, compaction near 367k), not on
the maximum; then tokens in context, the model maximum, and `↓` the output tokens of
the last response. The window itself is not shown, because the status line data does not give it. Change
`language`, `tui` or `viewMode` in the profile's `settings.json`; updates keep
your choice.

## Known limits

- Routing, skill selection and documentation are instructions, not guarantees.
- Billing protection is a set of local checks plus your own confirmation.
- The launcher refuses `--model fable` outside a Max plan; a `/model` choice made inside a session, or a `model: fable` passed to another agent, is not intercepted and relies on the instructions. Whether the coordinator assigns, delegates and calls Fable on its own is behaviour, not configuration: the policy, the agents, their tools and the fallback notice are verified, the use is measured in later transcripts. A user's own `--append-system-prompt-file` replaces the orchestration file and their own `--append-system-prompt` replaces the repository text (only the last of each kind takes effect).
- No token or speed saving is claimed; none has been measured end to end.
- Sessions of other Claude Code profiles are not migrated.
- Active subagents and Codex jobs are not shown in the status line.
- The official Codex transfer does not accept this profile's transcripts.
- An older hand-made `~/.local/bin/claudecode` shadows the Homebrew command;
  remove it to receive updates.
