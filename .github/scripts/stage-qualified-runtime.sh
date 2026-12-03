#!/usr/bin/env bash
# Existing Homebrew release gates consume the artifacts of the exact candidate SHA.
set -euo pipefail
commit="${1:?candidate commit required}"
output="${2:?new output directory required}"
run="${3:-}"
[[ "$commit" =~ ^[0-9a-f]{40}$ ]]
version="$(jq -er '.version | select(test("^2\\.[0-9]+\\.[0-9]+$"))' .github/runtime-source.json)"
if [ -z "$run" ]; then
  candidates="$(gh run list --repo "$GITHUB_REPOSITORY" --workflow session-guard-runtime.yml \
    --branch master --limit 100 --json databaseId,headSha,conclusion \
    --jq "map(select(.headSha == \"$commit\" and .conclusion == \"success\")) | .[].databaseId")"
  while IFS= read -r candidate; do
    [[ -n "$candidate" ]] || continue
    verdict="$(gh run view "$candidate" --repo "$GITHUB_REPOSITORY" --json jobs \
      --jq '.jobs[] | select(.name == "release-qualified") | .conclusion')"
    if [[ "$verdict" == success ]]; then run="$candidate"; break; fi
  done <<< "$candidates"
fi
if [ -z "$run" ]; then
  echo "No successful Session Guard runtime matrix for $commit" >&2
  exit 1
fi
[[ "$run" =~ ^[0-9]+$ ]]
gh run view "$run" --repo "$GITHUB_REPOSITORY" --json workflowName,headSha,headBranch,conclusion,event,jobs |
  jq -e --arg sha "$commit" '.workflowName == "Session Guard runtime qualification" and
    .headSha == $sha and .headBranch == "master" and
    (.event == "workflow_dispatch" or .event == "schedule") and .conclusion == "success" and
    any(.jobs[]; .name == "release-qualified" and .conclusion == "success")' >/dev/null
mkdir "$output"
gh run download "$run" --repo "$GITHUB_REPOSITORY" --pattern 'opencode-team-runtime-*' --dir "$output"
for target in darwin-arm64 linux-arm64 linux-x64-baseline; do
  directory="$output/opencode-team-runtime-$target"
  jq -e --arg target "$target" 'keys == [$target]' "$directory/runtime-lock.json" >/dev/null
  file="opencode-team-runtime-$version-$target.tar.gz"
  expected="$(jq -er --arg target "$target" '.[$target].sha256' "$directory/runtime-lock.json")"
  test "$(shasum -a 256 "$directory/$file" | awk '{print $1}')" = "$expected"
  mv "$directory/$file" "$output/"
done
jq -s add "$output"/opencode-team-runtime-*/runtime-lock.json > "$output/runtime-lock.json"
lock_sha="$(shasum -a 256 "$output/runtime-lock.json" | awk '{print $1}')"
jq -n --arg sha "$commit" --arg run "$run" --arg lock_sha "$lock_sha" \
  '{commit: $sha, matrix_run: $run, runtime_lock_sha256: $lock_sha}' > "$output/runtime-receipt.json"
