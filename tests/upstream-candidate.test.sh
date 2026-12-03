#!/usr/bin/env bash
set -euo pipefail
script="$PWD/.github/scripts/prepare-upstream-candidate.sh"
stage="$PWD/.github/scripts/stage-qualified-runtime.sh"
temp="$(mktemp -d "${TMPDIR:-/tmp}/team-candidate-test.XXXXXX")"
trap 'rm -rf "$temp"' EXIT
cd "$temp"
mkdir -p .github patches shared fixture/packages/cli tools
printf '%s\n' '{"version":"2.4.4","upstream":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","bun_version":"1.4.4"}' > .github/runtime-source.json
printf '%s\n' '0.3.15' > VERSION
printf '%s\n' '## 0.3.15' > CHANGELOG.md
printf '%s\n' "export const TEAM_QUOTA_RUNTIME_VERSIONS = ['2.3.2', '2.4.4'];" > shared/best-quota.mjs
cat > patches/opencode-v2.4.4-tui-prompt-admission.patch <<'EOF'
diff --git a/example b/example
--- a/example
+++ b/example
@@ -1 +1 @@
-before
+after
EOF
digest="$(shasum -a 256 patches/*.patch | cut -d' ' -f1)"
jq --arg sha "$digest" '.patch_sha256=$sha' .github/runtime-source.json > pin.json
mv pin.json .github/runtime-source.json
git init -q
git add .github patches shared VERSION CHANGELOG.md
git -c user.name=Fixture -c user.email=fixture@example.invalid commit -qm fixture
printf '%s\n' '{"version":"2.4.5","packageManager":"bun@1.4.5"}' > fixture/package.json
printf '%s\n' '{"version":"2.4.5"}' > fixture/packages/cli/package.json
printf '%s\n' before > fixture/example
tar -czf fixture.tar.gz fixture
printf '%s\n' '{"version":"2.4.5","upstream":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"}' > release.json
cat > tools/curl <<'EOF'
#!/usr/bin/env bash
set -eu
while [[ "$1" != -o ]]; do shift; done
cp "$UPSTREAM_FIXTURE" "$2"
EOF
chmod +x tools/curl
export PATH="$temp/tools:$PATH" UPSTREAM_FIXTURE="$temp/fixture.tar.gz"
bash "$script" release.json "$(git rev-parse HEAD)" 0.3.15 prepared
mkdir extracted
tar -xzf prepared/source.tar.gz --strip-components=1 -C extracted
jq -e --arg sha "$digest" \
  '.version=="2.4.5" and .bun_version=="1.4.5" and .patch_sha256==$sha and
    .upstream=="bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"' extracted/.github/runtime-source.json >/dev/null
test "$(cat extracted/VERSION)" = 0.3.16
grep -Fq "'2.4.5'" extracted/shared/best-quota.mjs
cmp patches/opencode-v2.4.4-tui-prompt-admission.patch extracted/patches/opencode-v2.4.5-tui-prompt-admission.patch
test "$(git status --porcelain --untracked-files=no)" = ''
printf '%s\n' incompatible > fixture/example
tar -czf fixture.tar.gz fixture
if bash "$script" release.json "$(git rev-parse HEAD)" 0.3.15 rejected; then
  echo 'Incompatible patch unexpectedly prepared a candidate' >&2
  exit 1
fi
test ! -e rejected/source.tar.gz
echo 'Compatible upstream prepared; incompatible patch blocked; checkout unchanged'

# Both mock runs offer identically named assets; only 41 has the trusted
# release verdict. A newer successful preview must not shadow it.
cat > tools/gh <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
case "$1 $2" in
  'run list') printf '42\n41\n' ;;
  'run view')
    verdict=skipped; [[ "$3" != 41 ]] || verdict=success
    if [[ " $* " == *' --jq '* ]]; then
      echo "$verdict"
    else
      jq -cn --arg commit "$TEAM_TEST_SHA" --arg verdict "$verdict" \
        '{workflowName:"Session Guard runtime qualification",headSha:$commit,headBranch:"master",
          conclusion:"success",event:"schedule",jobs:[{name:"release-qualified",conclusion:$verdict}]}'
    fi ;;
  'run download')
    output="${!#}"
    for target in darwin-arm64 linux-arm64 linux-x64-baseline; do
      dir="$output/opencode-team-runtime-$target"
      mkdir "$dir"
      file="$dir/opencode-team-runtime-2.4.4-$target.tar.gz"
      printf '%s\n' "$target" > "$file"
      jq -cn --arg target "$target" --arg sha "$(shasum -a 256 "$file" | cut -d' ' -f1)" \
        '{($target):{sha256:$sha}}' > "$dir/runtime-lock.json"
    done ;;
  *) exit 99 ;;
esac
EOF
chmod +x tools/gh
TEAM_TEST_SHA="$(git rev-parse HEAD)"
export TEAM_TEST_SHA GITHUB_REPOSITORY=fixture/team
if bash "$stage" "$TEAM_TEST_SHA" preview-assets 42; then
  echo 'Preview with release-named assets was accepted' >&2
  exit 1
fi
test ! -e preview-assets
bash "$stage" "$TEAM_TEST_SHA" release-assets
test "$(jq -er .matrix_run release-assets/runtime-receipt.json)" = 41
echo 'Release staging rejected the preview and selected the older full verdict'
