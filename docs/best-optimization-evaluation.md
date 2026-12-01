# BEST optimization: source review and qualification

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
runtime qualification. Of the external candidates, only RTK OSS and ast-grep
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
