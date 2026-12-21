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
check 'previous release has no consolidation hook' test "$(hooks | grep -c 'consolidate')" = 0
echo 'custom' >"$profile/memory-note"
jq '.tui = "default" | .hooks.UserPromptExpansion[0].hooks += [{type:"command",command:"echo mio-hook"}]' "$profile/settings.json" >"$home/s" && mv "$home/s" "$profile/settings.json"
mkdir -p "$profile/projects/p" "$profile/codex" && echo keep >"$profile/projects/p/s.jsonl" && echo keep >"$profile/codex/auth.json"

plugins() { CLAUDE_CONFIG_DIR="$profile" "$HOME/.local/bin/claude" plugin list --json; }
marketplaces() { CLAUDE_CONFIG_DIR="$profile" "$HOME/.local/bin/claude" plugin marketplace list --json; }
no_codex() { plugins | jq -e 'all(.[]; .id != "codex@openai-codex")' && marketplaces | jq -e 'all(.[]; .name != "openai-codex")' &&
  jq -e '.env | has("CODEX_HOME") | not' "$profile/settings.json"; }
# The migration is exercised only when the previous release installed the plugin.
had_codex=0
! plugins | jq -e 'any(.[]; .id == "codex@openai-codex")' >/dev/null || had_codex=1
[[ $had_codex == 1 ]] || echo 'NOTE: the previous release has no Codex plugin: its removal is not exercised.'
[[ $had_codex == 0 ]] || check 'previous release registered the codex marketplace' \
  jq -e 'any(.[]; .name == "openai-codex")' <<<"$(marketplaces)"
data="$profile/plugins/data/codex-openai-codex"
# The previous setup installs the CLI only when PATH has no recent one: stand in for it otherwise.
mkdir -p "$profile/bin" "$profile/runtime/codex"
[[ -e $profile/bin/codex ]] || echo stub >"$profile/bin/codex"
no_cli() { [[ ! -e $profile/bin/codex && ! -e $profile/runtime/codex ]]; }
mkdir -p "$data" && echo keep >"$data/job"

upgrade="$("$new" best setup)"
[[ $had_codex == 0 ]] || check 'upgrade says it removed the codex plugin' grep -q 'Removed the OpenAI Codex plugin' <<<"$upgrade"
[[ $had_codex == 0 ]] || check 'upgrade says it removed the codex marketplace' grep -q 'Removed the openai-codex plugin marketplace' <<<"$upgrade"
check 'upgrade keeps the codex plugin data' test -f "$data/job"
check 'upgrade removes the codex plugin, marketplace and variable' no_codex
check 'upgrade removes the codex CLI' no_cli
check 'upgrade says it removed the codex CLI' grep -q 'Removed the Codex CLI' <<<"$upgrade"
check 'upgrade keeps the codex folder' test -f "$profile/codex/auth.json"
check 'upgrade adds consolidation hook' test "$(hooks | grep -c 'consolidate.mjs')" = 1
check 'upgrade keeps the user hook' test "$(hooks | grep -c 'mio-hook')" = 1
check 'upgrade keeps the preference' jq -e '.tui == "default"' "$profile/settings.json"

"$new" best uninstall >/dev/null
check 'uninstall removes product hooks' test "$(hooks | grep -c 'claudecode/best/handoff/')" = 0
check 'uninstall keeps the user hook' test "$(hooks | grep -c 'mio-hook')" = 1
check 'uninstall removes the new hook files' test ! -e "$profile/handoff/consolidate.mjs"
check 'logins and sessions stay' test -f "$profile/codex/auth.json" -a -f "$profile/projects/p/s.jsonl"

"$old" best setup >/dev/null
check 'rollback leaves no hook of the new version' test "$(hooks | grep -c 'consolidate')" = 0
check 'rollback keeps the user hook' test "$(hooks | grep -c 'mio-hook')" = 1
check 'rollback keeps the preference' jq -e '.tui == "default"' "$profile/settings.json"
check 'previous launcher refuses nothing it did before' test -f "$profile/handoff/handoff.mjs"

"$new" best setup >/dev/null
check 'second upgrade is clean' test "$(hooks | grep -c 'consolidate.mjs')" = 1
check 'second upgrade removes the codex plugin, marketplace and variable again' no_codex
echo 'CLAUDECODE ROLLBACK: PASS'
