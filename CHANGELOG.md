# Changelog

## 0.4.0

- **ClaudeCode BEST no longer uses OpenAI Codex.** The launcher needs only a Claude sign-in: no Codex CLI, login, `codex/config.toml`, `CODEX_HOME` or `claudecode best codex` subcommand. `OPENAI_*` and `CODEX_*` variables are still removed from the environment.
- `setup` installs neither the Codex CLI nor the plugin; on an existing profile it uninstalls `codex@openai-codex` and removes its `openai-codex` marketplace, says so, removes the `CODEX_HOME` it had added and the Codex CLI installed in the profile, and keeps the `codex/` folder. `claudecode best codex ...` says Codex was removed and exits with code 2. `confirm-no-extra-usage` asks about Claude usage credits only.
- The start screen lists the four Claude models.
- The method uses Claude only: in the routing table Opus takes significant independent parts, Sonnet ordinary ones and the coordinator the small ones; the new `reviewer` agent (Opus, `Read, Grep, Glob`) does the independent review when the project has no reviewer, and the reviewer is never the model that wrote the part. An unavailable reviewer is reported, never passed.
- The coordinator is Opus (`model: opus` and Opus in `modelSettings`, Medium effort): the table says "you (Opus)", `strategist` (Fable) reviews what Opus wrote and `reviewer` (Opus) what Sonnet or `builder` wrote, and the start screen shows Opus as Coordinator and Sonnet as Implementation. Based on `docs/claudecode-coordinator-evaluation.md`: six cases, one run per case and arm, all checks green in both arms, the Fable judge preferred Opus in three and Sonnet in one with two ties; small cases, one judge, no delegation exercised. `setup` keeps an existing profile's own `model`.
- The `Pace:` line and the handoff report cover Claude only: no Codex quota, snapshot or job section.
- `builder` agent (Fable, `Read, Grep, Glob, Edit, Write, Bash`) replaces starting Fable through `general-purpose`; the launcher denies it, like `strategist`, on every plan but Max.
- The routing instructions use one table of who owns which part.
- `pace.mjs` hook: one line with the weekly pace of Claude from the snapshot on disk, at session start and when it changes.
- Four more third-party skills, pinned by commit and MIT licensed: `grilling`, `seo-audit`, `ai-seo` and `stop-slop`. The profile instructions say when each one applies.
- The documentation reminder of the `Stop` hook appears at most once per session. The instructions ask for commands that may take more than a minute to run in the background, without foreground polling, and for targeted tests while working, with the full suite once before delivery when the project or the risk requires it. The effect on real work is not measured.

## 0.3.20

- Start screen (MONARCH EDITION): about 4.5 seconds of animated terminal output on a new interactive session, with a portrait (a data file apart from the code, replaceable, or your own in the profile), the title, ARISE and the seven configured models with their roles. Any key or Ctrl-C skips it; `no-awaken` in the profile or `BEST_NO_AWAKEN=1` switches it off; it is not shown for resume, continue, print mode, subcommands, pipes or `NO_COLOR`. Nothing is passed to the AI.
- Routing instructions rewritten to be active: a bounded Fable consultation is planned before implementing substantial architecture, security, tenant, GDPR, data or migration work; the Assignment names an owner for each significant part; Codex is preferred, with write access, for independent parts with a clear contract; the weekly quota snapshots set the pace once per mandate. Instructions only, no hook or router; the effect on real work is not measured yet.

## 0.3.19

- Fix: `claudecode best confirm-no-extra-usage` waited for ever, with no visible prompt, when it was not run in a terminal. It now needs a terminal, says so at once, shows what to type, gives up after two minutes and records nothing from a piped answer. The billing confirmation itself is unchanged.

## 0.3.18

ClaudeCode BEST, MONARCH edition. OpenCode Team is unchanged apart from the shared
session report (see Handoff). No token or speed saving is claimed: none has been
measured end to end.

- Models: Claude Sonnet coordinates, Haiku scouts, Opus handles concrete complexity and Fable is available for very high complexity, risk or impact, as bounded read-only questions. Fable is included in Claude Max and Ultra only; on other plans the instructions forbid it, and it never uses credits or extra usage. Codex runs GPT-6.3 Astra (Medium for delegated implementation, High for complex work and critical reviews), Sol or Luna.
- Collaboration: Codex is a developer first, with write assignments for bounded work, read-only reviews proportionate to the risk, and routing by weekly quota that is adaptive and never forced.
- Project knowledge: the profile loads a repository's instructions, commands and agents as filtered plain text, without project settings, hooks or permissions. It scaffolds `AGENTS.md` and `docs/` when missing and keeps the existing structure otherwise.
- A Stop hook asks once for an undocumented, successfully run verification command to be written down. It ignores quoted text, heredocs, comments, `||` alternatives, files handed to a linter and calls without a successful result, and asks for the reusable command only. `docdrift.mjs` lists documented paths that no longer exist, with no model.
- Handoff: `/handoff remoto` returns the report as the answer for Remote Control with no model request. The shared session report, also used by OpenCode Team, keeps every final answer of a turn, marks a superseded one, and adds the content of the current mandate.
- The `scout` checks `AGENTS.md` and `docs/README.md` before searching the code. The instructions prefer `rg`, `fd`, `ast-grep` and `jq` from Bash and keep the native tools.
- The status line shows the context as `86% auto · 343k · max 1.0M ↓22k`: the percentage on the auto-compact window, tokens in context, the model maximum, and the output tokens of the last response.
- `confirm-no-extra-usage` stays your own confirmation for each user and each sign-in; nothing buys credits or falls back to a paid mode.

## 0.3.17

- BEST balances subscription routing against each renewal budget.
- BEST keeps the current mandate and checklist across verified compaction before declaring completion.
- Updated BEST engineering, delegation and testing guidance.
- Maintenance evidence follows the shared profile list and state location, and accepts the scheduled launch argument.
- Daily backups get 600 seconds instead of 240, so a slow night on a large database can still finish; every integrity check is unchanged.
- Fix a rare "unsafe quota file or hardlink" failure when the BEST quota state was read while another process replaced it. Hardlinks are still rejected.

## 0.3.16

- Add ClaudeCode BEST (`claudecode best`) for macOS on Apple silicon: an isolated native Claude Code profile with the official Codex plugin, pinned skills and MCP servers, status line and AI Handoff. Run `claudecode best setup` after installing; see `docs/claudecode-best.md`.
- OpenCode BEST and FREE behaviour and runtime (OpenCode V2 2.4.4) are unchanged.

## 0.3.15

- Candidate runtime: OpenCode V2 2.4.4. Keep Team and upstream versions separate.
- Add daily stable V2 discovery and reuse the three-platform runtime matrix and existing Homebrew release gates. Qualification does not publish or promote the tap.
- On macOS, BEST holds one system-idle sleep assertion during work and releases it after 60 idle seconds. OpenTunnel is independent.
- Retain the BEST Governor improvements for General, the qualified Go Flash Explore fallback, and bounded Build delegation.

## 0.3.14

- Fix BEST Explore delegation when MiMo is uncalibrated and Sol Low is already occupied. New delegations can fall back to Go Qwen3.7 Plus after the Governor checks model availability, account safety, effective quota and concurrency. The existing preference order and pinned models for resumed children are preserved.

## 0.3.13

- Package a checksum-locked OpenCode 2.3.2 runtime for macOS arm64, Linux arm64 (glibc), and Linux x64 (glibc). BEST and FREE remain isolated from standard OpenCode.
- BEST gains the Governor's automatic routing and consumption controls, compaction fallback, and terminal defaults that yield to saved preferences.
- Include Session Guard in the full TUI, AI Handoff in the TUI and mobile clients, and opt-in native services and OpenTunnel pairing. Existing connections are not imported or recreated.
- Provision missing profiles and Handoff files on first launch without overwriting existing files.
- Reconcile the 04:15 maintenance job in the login session. Keep three verified gzip SQLite snapshots per profile, use an incremental reclaim budget with a PASSIVE WAL checkpoint, and distinguish allocated bytes from available volume space.
- Retire idle Team build workspaces and closed diagnostic logs after seven days; prune only the owned provisioning cache. On macOS, selectively retire idle Homebrew Team kegs under Homebrew's lock, protecting current, rollback, and referenced versions.
