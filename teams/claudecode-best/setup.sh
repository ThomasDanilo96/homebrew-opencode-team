#!/bin/bash
# ClaudeCode BEST profile installer, run through `claudecode best setup`,
# `uninstall` and `desktop`. Idempotent; never touches credentials or sessions.
set -euo pipefail
umask 077

src="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$src/../.." && pwd)"
profile="$HOME/.config/claudecode/best"
claude="$HOME/.local/bin/claude"
zprofile="${ZDOTDIR:-$HOME}/.zprofile"
begin='# >>> claudecode best desktop >>>'
end='# <<< claudecode best desktop <<<'

claude_version=2.1.341
serena_version=1.7.0
playwright_mcp=0.0.83
playwright=1.64.0-alpha-1790635538000

die() { echo "claudecode best: $*" >&2; exit 1; }
native() { CLAUDE_CONFIG_DIR="$profile" "$claude" "$@"; }
# Keeps a user-edited CLAUDE.md under a unique name before it is replaced.
keep_instructions() {
  [[ -f $profile/CLAUDE.md ]] || return 0
  cmp -s "$profile/CLAUDE.md" "$profile/.installed-CLAUDE.md" && return 0
  cmp -s "$profile/CLAUDE.md" "$src/CLAUDE.md" && return 0
  local copy
  copy="$profile/CLAUDE.md.backup-$(date +%Y%m%d%H%M%S)-$$"
  cp "$profile/CLAUDE.md" "$copy"
  echo "Your previous CLAUDE.md was saved as $copy"
}
# MCP entries are replaced or removed only if setup created them.
owned() { grep -qsx "$1" "$profile/.installed-mcp"; }
add_mcp() {
  local name=$1
  shift
  if ! owned "$name" && jq -e --arg n "$name" '.mcpServers[$n]' "$profile/.claude.json" >/dev/null 2>&1; then
    echo "Note: keeping your own MCP server '$name'."
    return
  fi
  native mcp remove --scope user "$name" >/dev/null 2>&1 || true
  native mcp add --scope user "$name" "$@" >/dev/null
  owned "$name" || echo "$name" >>"$profile/.installed-mcp"
}
newer_or_same() { [[ $(printf '%s\n%s\n' "$2" "$1" | sort -t. -k1,1n -k2,2n -k3,3n | head -1) == "$2" ]]; }

# name|repository|commit|path in the repository|extra root files
# An empty path means the skill is the repository root: only the extra files and folders are copied.
skills='frontend-design|anthropics/skills|41bbe19d1a1a7eaab5e7bb9050a417e5c6cffc8f|skills/frontend-design|
impeccable|pbakaus/impeccable|95457464444ec627ded315fb29e146216c1cf348|.claude/skills/impeccable|LICENSE NOTICE.md
design-taste-frontend|Leonxlnx/taste-skill|12af471f627f866411b4bd785b19646d3672784c|skills/taste-skill|LICENSE
redesign-existing-projects|Leonxlnx/taste-skill|a206bbf75a9d80554c0de17c1198ee2fbbc555aa|skills/redesign-skill|LICENSE
tdd-workflow|affaan-m/ECC|b92f181b3b748d1abbc2afd94af6aa7d8c8fca29|skills/tdd-workflow|LICENSE
verification-loop|affaan-m/ECC|b92f181b3b748d1abbc2afd94af6aa7d8c8fca29|skills/verification-loop|LICENSE
security-review|affaan-m/ECC|b92f181b3b748d1abbc2afd94af6aa7d8c8fca29|skills/security-review|LICENSE
grilling|mattpocock/skills|6634aff3416b6cd9cc6ac825ab68349096ff35eb|skills/productivity/grilling|LICENSE
seo-audit|coreyhaines31/marketingskills|52e78c716af775e50b80f72025413872aa0b09b5|skills/seo-audit|LICENSE
ai-seo|coreyhaines31/marketingskills|52e78c716af775e50b80f72025413872aa0b09b5|skills/ai-seo|LICENSE
stop-slop|hardikpandya/stop-slop|8da1f030185bdfe8471220585162991eaeb970e9||SKILL.md references LICENSE'
local_skills='project-documentation documentation-lookup'

install_skills() {
  local name repo commit path extra file work
  mkdir -p "$profile/skills"
  work=$(mktemp -d)
  while IFS='|' read -r name repo commit path extra; do
    [[ $(cat "$profile/skills/$name/.pin" 2>/dev/null) == "$commit" ]] && continue
    echo "Skill $name ($repo@${commit:0:7})"
    git init -q "$work/$name"
    git -C "$work/$name" fetch -q --depth 1 "https://github.com/$repo.git" "$commit" </dev/null
    git -C "$work/$name" checkout -q --detach FETCH_HEAD
    if [[ -n $path ]]; then cp -R "$work/$name/$path" "$work/$name.skill"; else mkdir "$work/$name.skill"; fi
    for file in $extra; do cp -R "$work/$name/$file" "$work/$name.skill/"; done
    echo "$commit" >"$work/$name.skill/.pin"
    rm -rf "${profile:?}/skills/$name"
    mv "$work/$name.skill" "$profile/skills/$name"
  done <<<"$skills"
  rm -rf "$work"
  mkdir -p "$profile/skills/project-documentation" "$profile/skills/documentation-lookup"
  cp "$src/skills/project-documentation/SKILL.md" "$profile/skills/project-documentation/"
  cp "$root/shared/skills/documentation-lookup.md" "$profile/skills/documentation-lookup/SKILL.md"
}

# Migration from 0.3.x: the OpenAI Codex plugin leaves the profile. Its codex/
# folder is the user's data and stays.
remove_codex_plugin() {
  native plugin list --json | jq -e 'any(.[]; .id == "codex@openai-codex")' >/dev/null || return 0
  # --keep-data: the plugin's job history is the user's. The message only follows a success.
  native plugin uninstall --scope user --keep-data codex@openai-codex >/dev/null || return 1
  echo 'Removed the OpenAI Codex plugin from this profile; its data and the codex/ folder were kept.'
  native plugin marketplace list --json | jq -e 'any(.[]; .name == "openai-codex")' >/dev/null || return 0
  native plugin marketplace remove openai-codex >/dev/null &&
    echo 'Removed the openai-codex plugin marketplace.'
}

# Migration from 0.3.x: the Codex CLI an earlier setup installed leaves the profile.
# Login and history live in codex/, which stays.
remove_codex_cli() {
  [[ -e $profile/bin/codex || -e $profile/runtime/codex ]] || return 0
  rm -rf "${profile:?}/bin/codex" "${profile:?}/runtime/codex"
  echo 'Removed the Codex CLI from this profile (bin/codex, runtime/codex); the codex/ folder was kept.'
}

# Product defaults fill what is missing; the user's own preferences win, except
# for the keys that protect billing and permissions or wire the installed files.
merge_settings() {
  node - "$src/settings.json" "$profile/settings.json" <<'JS'
const fs = require('fs');
const path = require('path');
const [shipped, target] = process.argv.slice(2);
const product = JSON.parse(fs.readFileSync(shipped, 'utf8'));
const user = fs.existsSync(target) ? JSON.parse(fs.readFileSync(target, 'utf8')) : {};
const plain = value => value && typeof value === 'object' && !Array.isArray(value);
const merge = (base, over) => {
  if (!plain(base) || !plain(over)) return over === undefined ? base : over;
  const out = { ...base };
  for (const [key, value] of Object.entries(over)) out[key] = merge(base[key], value);
  return out;
};
const result = merge(product, user);
for (const key of ['forceLoginMethod', 'availableModels', 'fastMode', 'statusLine']) result[key] = product[key];
Object.assign(result.env, product.env);
// Migration from 0.3.x: the variable setup used to add is removed; a value of the user's own stays.
if (result.env.CODEX_HOME === path.join(path.dirname(target), 'codex')) delete result.env.CODEX_HOME;
result.permissions.disableBypassPermissionsMode = product.permissions.disableBypassPermissionsMode;
// Product hooks are replaced; the user's own hooks on the same events are kept.
for (const [event, entries] of Object.entries(product.hooks)) {
  const others = (user.hooks?.[event] ?? []).flatMap(group => {
    const own = (group.hooks ?? []).filter(hook => !/claudecode\/best\/handoff\/(handoff|consolidate|model-guard|pace)\.mjs/.test(hook.command ?? ''));
    return own.length ? [{ ...group, hooks: own }] : [];
  });
  result.hooks[event] = [...others, ...entries];
}
fs.writeFileSync(`${target}.new`, `${JSON.stringify(result, null, 2)}\n`, { mode: 0o600 });
fs.renameSync(`${target}.new`, target);
JS
}

setup() {
  [[ $(uname -s) == Darwin && $(uname -m) == arm64 ]] || die 'only macOS on Apple silicon is supported.'
  local tool node_prefix current
  for tool in brew git jq uv curl; do
    command -v "$tool" >/dev/null || die "missing required command: $tool"
  done
  node_prefix="$(brew --prefix node@22)"
  [[ -x $node_prefix/bin/node ]] || die 'node@22 is missing: brew install node@22'
  mkdir -p "$profile"/{agents,handoff,serena,bin,fallback,runtime}
  # Setup, launcher and hook use this node@22, never an arbitrary one on PATH.
  ln -sfn "$node_prefix/bin/node" "$profile/fallback/node"
  ln -sfn "$node_prefix/bin/npx" "$profile/fallback/npx"
  export PATH="$profile/bin:$HOME/.local/bin:$node_prefix/bin:$PATH"

  if [[ ! -x $claude ]]; then
    echo "Installing Claude Code $claude_version with the official native installer"
    curl -fsSL https://claude.ai/install.sh | bash -s "$claude_version"
    [[ -x $claude ]] || die 'Claude Code installation failed.'
  fi
  current=$("$claude" --version | awk '{print $1}')
  newer_or_same "$current" "$claude_version" ||
    die "Claude Code $current is older than the qualified $claude_version: run '$claude update'."

  if [[ $("$profile/bin/serena" --version 2>/dev/null) != *"$serena_version"* ]]; then
    echo "Installing Serena $serena_version"
    UV_TOOL_DIR="$profile/runtime/serena" UV_TOOL_BIN_DIR="$profile/bin" \
      uv tool install --quiet --force --python 3.13 "serena-agent==$serena_version"
  fi

  echo 'Preparing the isolated Playwright browser'
  PATH="$node_prefix/bin:$PATH" "$node_prefix/bin/npm" install --silent --no-fund --no-audit \
    --prefix "$profile/runtime/playwright" "playwright-core@$playwright"
  "$node_prefix/bin/node" "$profile/runtime/playwright/node_modules/playwright-core/cli.js" install chromium

  install_skills

  keep_instructions
  cp "$src/CLAUDE.md" "$profile/CLAUDE.md"
  cp "$src/CLAUDE.md" "$profile/.installed-CLAUDE.md"
  cp "$src/orchestration.md" "$profile/orchestration.md"
  cp "$src/agents/scout.md" "$src/agents/strategist.md" "$src/agents/builder.md" "$src/agents/reviewer.md" "$profile/agents/"
  cp "$src/statusline.sh" "$profile/statusline.sh"
  cp "$src/handoff.mjs" "$src/consolidate.mjs" "$src/model-guard.mjs" "$src/pace.mjs" "$src/docdrift.mjs" "$root/shared/session-report/report.mjs" "$profile/handoff/"
  CLAUDE_CONFIG_DIR="$profile" node "$profile/handoff/handoff.mjs" --install-commands
  merge_settings

  add_mcp serena -e "SERENA_HOME=$profile/serena" -- "$profile/bin/serena" \
    start-mcp-server --context ide --project-from-cwd --enable-web-dashboard false --open-web-dashboard false
  add_mcp playwright -e "PATH=$node_prefix/bin:/usr/bin:/bin" -- "$node_prefix/bin/npx" \
    --yes "@playwright/mcp@$playwright_mcp" --headless --isolated --browser chromium \
    --image-responses omit --snapshot-mode none --no-webmcp

  remove_codex_plugin
  remove_codex_cli

  # /handoff-remoto: the report as one block, answered by the plugin with no model request.
  rm -rf "${profile:?}/handoff/remoto-plugin"
  cp -R "$src/handoff-remoto" "$profile/handoff/remoto-plugin"
  if ! native plugin list --json | jq -e 'any(.[]; .id == "handoff-remoto@best-handoff")' >/dev/null; then
    native plugin marketplace add "$profile/handoff/remoto-plugin"
    native plugin install --scope user handoff-remoto@best-handoff
  fi

  cp "$root/VERSION" "$profile/.installed-version"
  if [[ -e $HOME/.local/bin/claudecode ]]; then
    echo "Note: $HOME/.local/bin/claudecode exists and may shadow the Homebrew command; remove it to receive updates."
  fi
  cat <<'EOF'

ClaudeCode BEST is installed. Sign in with your own Claude account, once:
  claudecode best auth login
  claudecode best confirm-no-extra-usage
Then run `claudecode best` inside a project.
Optional, to use the same profile in Claude Desktop: claudecode best desktop enable
EOF
}

desktop() {
  case "${1:-}" in
    enable)
      if grep -qs CLAUDE_DESKTOP_RESOLVING_ENVIRONMENT "$zprofile"; then
        echo "A Claude Desktop block already exists in $zprofile; it was not changed."
        return
      fi
      cat >>"$zprofile" <<EOF

$begin
if [[ \${CLAUDE_DESKTOP_RESOLVING_ENVIRONMENT:-} == 1 ]]; then
  export CLAUDE_CONFIG_DIR="\$HOME/.config/claudecode/best"
  typeset -U path
  path=("\$CLAUDE_CONFIG_DIR/bin" "\$HOME/.local/bin" \$path "\$CLAUDE_CONFIG_DIR/fallback")
fi
$end
EOF
      echo 'Enabled. Quit and reopen Claude Desktop. Desktop does not run the CLI billing checks.' ;;
    disable)
      if ! grep -qsxF -e "$begin" -e "$end" "$zprofile"; then
        echo "No block managed by claudecode best in $zprofile."
        return
      fi
      # Exactly one begin followed by one end, otherwise leave the file alone.
      if ! awk -v b="$begin" -v e="$end" '$0 == b { if (o || c) bad = 1; o = 1 } $0 == e { if (!o || c) bad = 1; c = 1 }
          END { exit !(o && c && !bad) }' "$zprofile"; then
        echo "The claudecode best markers in $zprofile are damaged; edit it by hand."
        return
      fi
      cp -p "$zprofile" "$zprofile.before-claudecode"
      # Writing through the existing file keeps its mode and any symlink.
      awk -v b="$begin" -v e="$end" '$0 == b { skip = 1 } !skip { print } $0 == e { skip = 0 }' \
        "$zprofile.before-claudecode" >"$zprofile"
      echo "Disabled (previous file: $zprofile.before-claudecode). Quit and reopen Claude Desktop." ;;
    *) die 'use claudecode best desktop enable|disable' ;;
  esac
}

# Removes what setup installed. Credentials, sessions, memory and handoff reports
# stay in the profile.
uninstall() {
  local name rest
  [[ -d $profile ]] || { echo 'Nothing to uninstall.'; return; }
  export PATH="$HOME/.local/bin:$PATH:$profile/fallback"
  if [[ -x $claude ]]; then
    for name in serena playwright; do
      ! owned "$name" || native mcp remove --scope user "$name" >/dev/null 2>&1 || true
    done
    remove_codex_plugin || true
    native plugin uninstall --scope user handoff-remoto@best-handoff >/dev/null 2>&1 || true
    native plugin marketplace remove best-handoff >/dev/null 2>&1 || true
  fi
  if [[ -f $profile/settings.json ]]; then
    jq 'del(.statusLine) | if .hooks then
          .hooks |= with_entries(.value |= map(
            .hooks |= map(select((.command // "") | test("claudecode/best/handoff/(handoff|consolidate|model-guard|pace)\\.mjs") | not))
            | select(.hooks | length > 0)))
        else . end' "$profile/settings.json" >"$profile/settings.json.new"
    mv "$profile/settings.json.new" "$profile/settings.json"
  fi
  while IFS='|' read -r name rest; do rm -rf "${profile:?}/skills/$name"; done <<<"$skills"
  for name in $local_skills; do rm -rf "${profile:?}/skills/$name"; done
  keep_instructions
  # Only the command files that handoff.mjs generated.
  for name in "$profile"/commands/*.md; do
    ! grep -qs 'AI Handoff non disponibile' "$name" || rm -f "$name"
  done
  rm -f "$profile/CLAUDE.md" "$profile/.installed-CLAUDE.md" "$profile/orchestration.md" "$profile/.installed-mcp" \
    "$profile/agents/scout.md" "$profile/agents/strategist.md" "$profile/agents/builder.md" "$profile/agents/reviewer.md" "$profile/statusline.sh" "$profile/.installed-version" \
    "$profile/handoff/handoff.mjs" "$profile/handoff/consolidate.mjs" "$profile/handoff/model-guard.mjs" "$profile/handoff/pace.mjs" "$profile/handoff/docdrift.mjs" "$profile/handoff/report.mjs"
  rm -rf "${profile:?}/handoff/remoto-plugin" "${profile:?}/bin" "${profile:?}/fallback" "${profile:?}/runtime" "${profile:?}/state/project"
  desktop disable
  echo "Removed ClaudeCode BEST components. Your logins and sessions remain in $profile."
}

case "${1:-}" in
  setup) setup ;;
  uninstall) uninstall ;;
  desktop) desktop "${2:-}" ;;
  *) die 'use setup, uninstall or desktop' ;;
esac
