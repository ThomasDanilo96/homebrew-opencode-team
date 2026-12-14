# Changelog

## Unreleased

- The status line labels the context percentage `auto` and shows tokens and the model maximum apart. The Stop hook no longer reads a linted file as a script that was run, and asks for the reusable command only. The profile instructions let Fable be used before a failure, prefer the Haiku `scout`, the Rust tools from Bash and Codex write assignments, and ask for a reason before a second review of the same scope.
- ClaudeCode BEST enables Fable for very high complexity (subagents), with Sonnet still the coordinator; credits and extra usage stay off.
- ClaudeCode BEST loads a repository's instructions, commands and agents as
  filtered plain text, still without project settings, hooks or permissions.
- A Stop hook asks once for an undocumented, successfully run verification command to be written down. It ignores quoted text, heredocs, comments, `||` alternatives and calls without a successful result.
- The profile instructions cover adaptive method, regression analysis,
  documentation bootstrap and knowledge consolidation.
- Handoff lists identical file re-reads.
- The Stop hook looks only at the turn that ended and ignores scripts outside the repository.
- `/handoff remoto` returns the report as the answer, for Remote Control, where the Mac clipboard and blocked-command messages are out of reach.
- The profile instructions make Codex an autonomous collaborator: one aggregated read-only review per significant change, delegation of independent work, a second opinion after two failed attempts, and an explicit report when Codex is unavailable.
- `docdrift.mjs` lists documented repository paths that no longer exist, without a model.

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
