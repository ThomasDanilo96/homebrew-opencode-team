#!/usr/bin/env bash
# Only the V2 stable series is eligible. GitHub's "latest" can point to V1.
set -euo pipefail
repo=anomalyco/opencode
if [[ $# == 0 ]]; then
  version="$(
    gh api --paginate "repos/$repo/releases?per_page=100" |
      jq -ser '[.[][] | select(.draft == false and .prerelease == false) |
        .tag_name | select(test("^v2\\.(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)$")) |
        ltrimstr("v")] | max_by(split(".") | map(tonumber)) // error("No official stable OpenCode V2 release")'
  )"
else
  version="$1"
  [[ $# == 1 && "$version" =~ ^2\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]]
  gh api "repos/$repo/releases/tags/v$version" |
    jq -e --arg tag "v$version" '.tag_name == $tag and .draft == false and .prerelease == false' >/dev/null
fi
ref="refs/tags/v$version"
refs="$(git -c credential.interactive=false ls-remote --exit-code "https://github.com/$repo.git" "$ref" "$ref^{}")"
commit="$(awk -v ref="$ref" '$2 == ref { tag=$1 } $2 == ref "^{}" { peeled=$1 } END { print (peeled ? peeled : tag) }' <<<"$refs")"
[[ "$commit" =~ ^[0-9a-f]{40}$ ]]
test "$(gh api "repos/$repo/commits/$commit" --jq .sha)" = "$commit"
jq -cn --arg version "$version" --arg commit "$commit" '{version:$version,upstream:$commit}'
