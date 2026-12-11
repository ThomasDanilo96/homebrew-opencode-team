#!/bin/bash
# Installs the previous release, upgrades to this tree, rolls back as documented
# (uninstall, then the old setup) and upgrades again, in a throwaway HOME.
# Needs network. No credentials, no inference. Usage: claudecode-rollback.sh [previous revision]
set -euo pipefail
repo="$(cd "$(dirname "$0")/.." && pwd)"
previous="${1:-$(git -C "$repo" describe --tags --abbrev=0 2>/dev/null || git -C "$repo" rev-parse HEAD~1)}"
real_claude="$(command -v claude)"
home="$(cd "$(mktemp -d)" && pwd -P)"
trap 'rm -rf "$home"' EXIT
mkdir -p "$home/old" "$home/.local/bin" "$home/Library/Caches"
git -C "$repo" archive "$previous" | tar -x -C "$home/old"
# The qualified Claude Code and the browser cache are reused, not downloaded again.
ln -s "$real_claude" "$home/.local/bin/claude"
[[ ! -d $HOME/Library/Caches/ms-playwright ]] || ln -s "$HOME/Library/Caches/ms-playwright" "$home/Library/Caches/ms-playwright"
export HOME="$home" USER="${USER:-rollback}"
unset ZDOTDIR CLAUDE_CONFIG_DIR CODEX_HOME
profile="$HOME/.config/claudecode/best"
old="$home/old/bin/claudecode" new="$repo/bin/claudecode"
check() { echo "check: $1"; shift; "$@" >/dev/null || { echo "FAILED"; exit 1; }; }
hooks() { jq -r '[.. | objects | select(has("command")) | .command] | join("\n")' "$profile/settings.json"; }

"$old" best setup >/dev/null
check 'previous release has no consolidation hook' test "$(hooks | grep -c 'consolidate\|compaction')" = 0
echo 'custom' >"$profile/memory-note"
jq '.tui = "default" | .hooks.UserPromptExpansion[0].hooks += [{type:"command",command:"echo mio-hook"}]' "$profile/settings.json" >"$home/s" && mv "$home/s" "$profile/settings.json"
mkdir -p "$profile/projects/p" "$profile/codex" && echo keep >"$profile/projects/p/s.jsonl" && echo keep >"$profile/codex/auth.json"

"$new" best setup >/dev/null
check 'upgrade adds compaction hook' test "$(hooks | grep -c 'compaction.mjs')" = 1
check 'upgrade adds consolidation hook' test "$(hooks | grep -c 'consolidate.mjs')" = 1
check 'upgrade keeps the user hook' test "$(hooks | grep -c 'mio-hook')" = 1
check 'upgrade keeps the preference' jq -e '.tui == "default"' "$profile/settings.json"

"$new" best uninstall >/dev/null
check 'uninstall removes product hooks' test "$(hooks | grep -c 'claudecode/best/handoff/')" = 0
check 'uninstall keeps the user hook' test "$(hooks | grep -c 'mio-hook')" = 1
check 'uninstall removes the new hook files' test ! -e "$profile/handoff/compaction.mjs" -a ! -e "$profile/handoff/consolidate.mjs"
check 'logins and sessions stay' test -f "$profile/codex/auth.json" -a -f "$profile/projects/p/s.jsonl"

"$old" best setup >/dev/null
check 'rollback leaves no hook of the new version' test "$(hooks | grep -c 'consolidate\|compaction')" = 0
check 'rollback keeps the user hook' test "$(hooks | grep -c 'mio-hook')" = 1
check 'rollback keeps the preference' jq -e '.tui == "default"' "$profile/settings.json"
check 'previous launcher refuses nothing it did before' test -f "$profile/handoff/handoff.mjs"

"$new" best setup >/dev/null
check 'second upgrade is clean' test "$(hooks | grep -c 'compaction.mjs')" = 1
echo 'CLAUDECODE ROLLBACK: PASS'
