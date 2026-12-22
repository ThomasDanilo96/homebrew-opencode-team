#!/bin/bash
# Installs ClaudeCode BEST into a throwaway HOME, twice, then uninstalls it.
# Needs network. No credentials, no inference.
set -euo pipefail
launcher="${1:-$(cd "$(dirname "$0")/.." && pwd)/bin/claudecode}"
home="$(cd "$(mktemp -d)" && pwd -P)"
trap 'rm -rf "$home"' EXIT
export HOME="$home" USER="${USER:-smoke}"
unset ZDOTDIR CLAUDE_CONFIG_DIR CODEX_HOME
profile="$HOME/.config/claudecode/best"
check() { echo "check: $1"; shift; "$@" >/dev/null || { echo "FAILED"; exit 1; }; }

# A broken or foreign node on PATH must not affect the product.
mkdir -p "$home/broken" && printf '#!/bin/sh\nexit 134\n' >"$home/broken/node" && chmod 755 "$home/broken/node"
export PATH="$home/broken:$PATH"
"$launcher" best setup
mkdir -p "$profile/projects/p" && echo keep >"$profile/projects/p/session.jsonl"
mkdir -p "$profile/codex" && echo keep >"$profile/codex/auth.json"
jq '.tui = "default" | .fastMode = true' "$profile/settings.json" >"$home/s" && mv "$home/s" "$profile/settings.json"
# The user's own hooks, one sharing a group with a product hook.
jq '.hooks.Stop[0].hooks += [{type:"command",command:"echo mio-accanto"}]
  | .hooks.Stop += [{hooks:[{type:"command",command:"./mio-hook.sh"}]}]' \
  "$profile/settings.json" >"$home/s" && mv "$home/s" "$profile/settings.json"
echo custom >>"$profile/CLAUDE.md"
echo mine >"$profile/commands/handoff-notes.md"
"$launcher" best setup

check 'edited instructions saved' grep -qx custom "$profile"/CLAUDE.md.backup-*
check 'user preference kept' jq -e '.tui == "default"' "$profile/settings.json"
mine='[.hooks.Stop[].hooks[].command | select(. == "echo mio-accanto" or . == "./mio-hook.sh")] | length == 2'
check 'user hooks kept on update' jq -e "$mine" "$profile/settings.json"
check 'billing guard restored' jq -e '.fastMode == false' "$profile/settings.json"
for skill in frontend-design impeccable design-taste-frontend redesign-existing-projects tdd-workflow \
  verification-loop security-review grilling seo-audit ai-seo stop-slop \
  project-documentation documentation-lookup; do
  check "skill $skill" test -f "$profile/skills/$skill/SKILL.md"
done
check 'stop-slop references' test -f "$profile/skills/stop-slop/references/phrases.md"
check 'stop-slop license' test -f "$profile/skills/stop-slop/LICENSE"
check 'stop-slop without .git' test ! -e "$profile/skills/stop-slop/.git"
check 'eight handoff commands' test "$(grep -l 'AI Handoff non disponibile' "$profile"/commands/*.md | wc -l | tr -d ' ')" = 8
claude() { CLAUDE_CONFIG_DIR="$profile" "$HOME/.local/bin/claude" "$@"; }
# A real MCP handshake with each registered server.
handshake() {
  "$profile/fallback/node" - "$profile/.claude.json" "$1" <<'JS'
const [file, name] = process.argv.slice(2);
const server = require(file).mcpServers[name];
const child = require('child_process').spawn(server.command, server.args,
  { env: { ...process.env, ...server.env }, stdio: ['pipe', 'pipe', 'ignore'] });
const done = code => { child.kill(); process.exit(code); };
setTimeout(() => done(1), 120000);
child.on('exit', () => process.exit(1));
child.stdout.on('data', data => { if (String(data).includes('"serverInfo"')) done(0); });
child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {
  protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'smoke', version: '1' } } })}\n`);
JS
}
check 'serena MCP' handshake serena
check 'playwright MCP' handshake playwright
plugins="$(claude plugin list --json)"
check 'no codex plugin' jq -e 'all(.[]; .id != "codex@openai-codex")' <<<"$plugins"
check 'no codex CLI in the profile' test ! -e "$profile/bin/codex"
line="$(echo '{"session_id":"s","model":{"display_name":"Sonnet"},"effort":{"level":"medium"},"cwd":"/tmp"}' | bash "$profile/statusline.sh")"
check 'statusline' grep -q Sonnet <<<"$line"
handoff() { echo '{"session_id":"00000000-smoke","prompt":"/handoff '"$1"'","transcript_path":"'"$profile"'/projects/p/00000000-smoke.jsonl"}' |
  PATH=/usr/bin:/bin bash -c "$(jq -r '.hooks.UserPromptExpansion[-1].hooks[0].command' "$profile/settings.json")"; }
check 'handoff hook' jq -e '.decision == "block" and (.reason | startswith("AI Handoff"))' <<<"$(handoff '')"
check 'handoff hook, remoto' jq -e '(.decision // "none") == "none" and (.hookSpecificOutput.additionalContext | startswith("AI Handoff"))' <<<"$(handoff remoto)"
check 'consolidation hook' jq -e '[.hooks.Stop[].hooks[].command | select(contains("claudecode/best/handoff/consolidate.mjs"))] | length == 1' "$profile/settings.json"
check 'model guard hook' jq -e '[.hooks.PostToolUse[] | select(.matcher == "Agent") | .hooks[].command | select(contains("claudecode/best/handoff/model-guard.mjs"))] | length == 1' "$profile/settings.json"
check 'pace hook' jq -e '[.hooks.SessionStart[].hooks[].command, .hooks.UserPromptSubmit[].hooks[].command | select(contains("claudecode/best/handoff/pace.mjs"))] | length == 2' "$profile/settings.json"
check 'strategist agent installed' test -f "$profile/agents/strategist.md"
check 'builder agent installed' test -f "$profile/agents/builder.md"
check 'reviewer agent installed' test -f "$profile/agents/reviewer.md"
check 'orchestration policy installed' cmp -s "$profile/orchestration.md" "$(dirname "$0")/../teams/claudecode-best/orchestration.md"
"$profile/fallback/node" "$(dirname "$0")/claudecode-native.mjs" "$HOME/.local/bin/claude"
if out="$("$launcher" best 2>&1)"; then echo 'FAILED: launched without sign-in'; exit 1; fi
check 'sign-in required' grep -q 'sign-in required' <<<"$out"
"$launcher" best desktop enable && "$launcher" best desktop enable
check 'one desktop block' test "$(grep -c '>>> claudecode best' "$HOME/.zprofile")" = 1

"$launcher" best uninstall
check 'user command kept' test -f "$profile/commands/handoff-notes.md"
check 'sessions kept' test -f "$profile/projects/p/session.jsonl"
check 'codex folder kept' test -f "$profile/codex/auth.json"
check 'skills removed' test ! -e "$profile/skills/impeccable"
check 'status line removed' jq -e 'has("statusLine") | not' "$profile/settings.json"
check 'product hooks removed' jq -e '[.. | strings | select(test("claudecode/best/handoff/"))] | length == 0' "$profile/settings.json"
check 'user hooks kept on uninstall' jq -e "$mine" "$profile/settings.json"
check 'desktop block removed' test "$(grep -c claudecode "$HOME/.zprofile")" = 0
echo 'CLAUDECODE BEST SMOKE: PASS'
