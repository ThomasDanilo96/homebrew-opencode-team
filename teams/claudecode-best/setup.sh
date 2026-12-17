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
codex_version=0.177.4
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
skills='frontend-design|anthropics/skills|41bbe19d1a1a7eaab5e7bb9050a417e5c6cffc8f|skills/frontend-design|
impeccable|pbakaus/impeccable|95457464444ec627ded315fb29e146216c1cf348|.claude/skills/impeccable|LICENSE NOTICE.md
design-taste-frontend|Leonxlnx/taste-skill|12af471f627f866411b4bd785b19646d3672784c|skills/taste-skill|LICENSE
redesign-existing-projects|Leonxlnx/taste-skill|a206bbf75a9d80554c0de17c1198ee2fbbc555aa|skills/redesign-skill|LICENSE
tdd-workflow|affaan-m/ECC|b92f181b3b748d1abbc2afd94af6aa7d8c8fca29|skills/tdd-workflow|LICENSE
verification-loop|affaan-m/ECC|b92f181b3b748d1abbc2afd94af6aa7d8c8fca29|skills/verification-loop|LICENSE
security-review|affaan-m/ECC|b92f181b3b748d1abbc2afd94af6aa7d8c8fca29|skills/security-review|LICENSE'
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
    cp -R "$work/$name/$path" "$work/$name.skill"
    for file in $extra; do cp "$work/$name/$file" "$work/$name.skill/"; done
    echo "$commit" >"$work/$name.skill/.pin"
    rm -rf "${profile:?}/skills/$name"
    mv "$work/$name.skill" "$profile/skills/$name"
  done <<<"$skills"
  rm -rf "$work"
  mkdir -p "$profile/skills/project-documentation" "$profile/skills/documentation-lookup"
  cp "$src/skills/project-documentation/SKILL.md" "$profile/skills/project-documentation/"
  cp "$root/shared/skills/documentation-lookup.md" "$profile/skills/documentation-lookup/SKILL.md"
}

# Product defaults fill what is missing; the user's own preferences win, except
# for the keys that protect billing and permissions or wire the installed files.
merge_settings() {
  node - "$src/settings.json" "$profile/settings.json" "$profile/codex" <<'JS'
const fs = require('fs');
const [shipped, target, codexHome] = process.argv.slice(2);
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
Object.assign(result.env, product.env, { CODEX_HOME: codexHome });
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

# Codex writes its own state into config.toml. Login and provider are enforced;
# model and effort depend on the user's plan, so an existing choice wins.
merge_codex() {
  node - "$src/codex.toml" "$profile/codex/config.toml" <<'JS'
const fs = require('fs');
const [shipped, target] = process.argv.slice(2);
const product = fs.readFileSync(shipped, 'utf8').trim().split('\n');
const key = line => line.split('=')[0].trim().replace(/^["']|["']$/g, '');
const lines = fs.existsSync(target) ? fs.readFileSync(target, 'utf8').split('\n') : [];
const table = lines.findIndex(line => line.startsWith('['));
const head = (table < 0 ? lines : lines.slice(0, table))
  .filter(line => line.trim());
const enforced = ['model_provider', 'forced_login_method'];
const kept = head.filter(line => !enforced.includes(key(line)));
const added = product.filter(line => enforced.includes(key(line)) || !kept.some(other => key(other) === key(line)));
const tail = table < 0 ? [] : ['', ...lines.slice(table)];
fs.writeFileSync(target, `${[...added, ...kept, ...tail].join('\n').trimEnd()}\n`, { mode: 0o600 });
JS
}

setup() {
  [[ $(uname -s) == Darwin && $(uname -m) == arm64 ]] || die 'only macOS on Apple silicon is supported.'
  local tool node_prefix current found
  for tool in brew git jq uv curl; do
    command -v "$tool" >/dev/null || die "missing required command: $tool"
  done
  node_prefix="$(brew --prefix node@22)"
  [[ -x $node_prefix/bin/node ]] || die 'node@22 is missing: brew install node@22'
  mkdir -p "$profile"/{agents,codex,handoff,serena,bin,fallback,runtime}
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

  found=$(codex --version 2>/dev/null | awk '{print $NF}' || true)
  if [[ -z $found ]] || ! newer_or_same "$found" "$codex_version"; then
    echo "Installing Codex CLI $codex_version inside the BEST profile"
    PATH="$node_prefix/bin:$PATH" "$node_prefix/bin/npm" install --silent --no-fund --no-audit \
      --prefix "$profile/runtime/codex" "@openai/codex@$codex_version"
    rm -f "$profile/bin/codex"
    printf '#!/bin/bash\nexec %q %q "$@"\n' "$profile/fallback/node" \
      "$profile/runtime/codex/node_modules/@openai/codex/bin/codex.js" >"$profile/bin/codex"
    chmod 700 "$profile/bin/codex"
  fi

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
  cp "$src/agents/scout.md" "$src/agents/strategist.md" "$src/agents/builder.md" "$profile/agents/"
  cp "$src/statusline.sh" "$profile/statusline.sh"
  cp "$src/handoff.mjs" "$src/consolidate.mjs" "$src/model-guard.mjs" "$src/pace.mjs" "$src/docdrift.mjs" "$root/shared/session-report/report.mjs" "$profile/handoff/"
  CLAUDE_CONFIG_DIR="$profile" node "$profile/handoff/handoff.mjs" --install-commands
  merge_codex
  merge_settings

  add_mcp serena -e "SERENA_HOME=$profile/serena" -- "$profile/bin/serena" \
    start-mcp-server --context ide --project-from-cwd --enable-web-dashboard false --open-web-dashboard false
  add_mcp playwright -e "PATH=$node_prefix/bin:/usr/bin:/bin" -- "$node_prefix/bin/npx" \
    --yes "@playwright/mcp@$playwright_mcp" --headless --isolated --browser chromium \
    --image-responses omit --snapshot-mode none --no-webmcp

  local plugin
  plugin=$(native plugin list --json | jq -c '[.[] | select(.id == "codex@openai-codex")][0] // empty')
  if [[ -z $plugin ]]; then
    native plugin marketplace add 'openai/codex-plugin-cc#v1.0.6'
    native plugin install --scope user codex@openai-codex
  else
    jq -e '.enabled' <<<"$plugin" >/dev/null || native plugin enable --scope user codex@openai-codex
    jq -e '.version == "1.0.6"' <<<"$plugin" >/dev/null ||
      echo "Note: Codex plugin $(jq -r .version <<<"$plugin") is installed; 1.0.6 is the qualified version."
  fi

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

ClaudeCode BEST is installed. Sign in with your own accounts, once:
  claudecode best auth login
  claudecode best codex login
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

# Removes what setup installed. Credentials, sessions, memory, Codex history and
# handoff reports stay in the profile.
uninstall() {
  local name rest
  [[ -d $profile ]] || { echo 'Nothing to uninstall.'; return; }
  export PATH="$HOME/.local/bin:$PATH:$profile/fallback"
  if [[ -x $claude ]]; then
    for name in serena playwright; do
      ! owned "$name" || native mcp remove --scope user "$name" >/dev/null 2>&1 || true
    done
    native plugin uninstall --scope user codex@openai-codex >/dev/null 2>&1 || true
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
    "$profile/agents/scout.md" "$profile/agents/strategist.md" "$profile/agents/builder.md" "$profile/statusline.sh" "$profile/.installed-version" \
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
