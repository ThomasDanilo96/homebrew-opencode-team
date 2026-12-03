#!/usr/bin/env bash
# Prepare an unpublished Team source archive from a release verified by discover-team-upstream.sh.
set -euo pipefail
release="${1:?verified upstream release JSON required}"
base="${2:?Team base commit required}"
published="${3:?current public Team version required}"
output="${4:?new candidate output directory required}"
version="$(jq -er '.version | select(test("^2\\.[0-9]+\\.[0-9]+$"))' "$release")"
commit="$(jq -er '.upstream | select(test("^[0-9a-f]{40}$"))' "$release")"
[[ "$base" =~ ^[0-9a-f]{40}$ && "$published" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ && ! -e "$output" ]]
[[ "$output" == /* ]] || output="$PWD/$output"
scratch="$(mktemp -d "${TMPDIR:-/tmp}/team-upstream.XXXXXX")"
trap 'rm -rf "$scratch"' EXIT
mkdir "$scratch/team" "$scratch/upstream"
git archive "$base" | tar -xf - -C "$scratch/team"
cd "$scratch/team"
source=.github/runtime-source.json
old="$(jq -er '.version | select(test("^2\\.[0-9]+\\.[0-9]+$"))' "$source")"
jq -en --arg old "$old" --arg next "$version" \
  '($next | split(".") | map(tonumber)) > ($old | split(".") | map(tonumber))' >/dev/null
patch="$PWD/patches/opencode-v$old-tui-prompt-admission.patch"
patch_sha="$(jq -er .patch_sha256 "$source")"
test "$(shasum -a 256 "$patch" | awk '{print $1}')" = "$patch_sha"

curl -q --fail --silent --show-error --location --proto '=https' --max-time 180 \
  "https://codeload.github.com/anomalyco/opencode/tar.gz/$commit" -o "$scratch/upstream.tar.gz"
source_sha="$(shasum -a 256 "$scratch/upstream.tar.gz" | awk '{print $1}')"
tar -xzf "$scratch/upstream.tar.gz" --strip-components=1 -C "$scratch/upstream"
upstream="$scratch/upstream"
test "$(jq -er .version "$upstream/packages/cli/package.json")" = "$version"
bun="$(jq -er --arg version "$version" 'select(.version == $version) |
  .packageManager | capture("^bun@(?<version>[0-9]+\\.[0-9]+\\.[0-9]+)$") | .version' "$upstream/package.json")"
if ! git -C "$upstream" apply --check "$patch"; then
  echo "::error::Team patch does not apply to official V2 $version ($commit); no runtime was built." >&2
  exit 1
fi

cp "$patch" "patches/opencode-v$version-tui-prompt-admission.patch"
jq -n --arg version "$version" --arg upstream "$commit" --arg source_sha256 "$source_sha" \
  --arg patch_sha256 "$patch_sha" --arg bun_version "$bun" \
  '{$version,$upstream,$source_sha256,$patch_sha256,$bun_version}' > "$source"
python3 - "$version" "$published" <<'PY'
import re
import sys
from pathlib import Path

upstream, published = sys.argv[1:]
quota = Path("shared/best-quota.mjs")
text = quota.read_text()
text, changed = re.subn(
    r"(?m)^(export const TEAM_QUOTA_RUNTIME_VERSIONS = \[)([^\]\n]+)(\];)$",
    lambda match: f"{match[1]}{match[2]}, '{upstream}'{match[3]}",
    text,
)
if changed != 1:
    raise SystemExit("Cannot extend Team's candidate-only runtime qualification list")
quota.write_text(text)

version = Path("VERSION")
current = tuple(map(int, version.read_text().strip().split(".")))
stable = tuple(map(int, published.split(".")))
if current <= stable:
    current = (stable[0], stable[1], stable[2] + 1)
    version.write_text(".".join(map(str, current)) + "\n")
PY
cd "$scratch"
tar -czf source.tar.gz team
mkdir "$output"
cp "team/$source" "$output/runtime-source.json"
mv source.tar.gz "$output/source.tar.gz"
jq -n --arg base "$base" --arg team "$(cat team/VERSION)" \
  --arg sha "$(shasum -a 256 "$output/source.tar.gz" | awk '{print $1}')" \
  '{base_commit:$base,team_version:$team,source_archive_sha256:$sha}' > "$output/candidate.json"
