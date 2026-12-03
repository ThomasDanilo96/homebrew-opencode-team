#!/usr/bin/env bash
# Workflow assertions below intentionally match literal $variables, not expansions.
# shellcheck disable=SC2016
set -euo pipefail
: "${OPENCODE_TEAM_STAGING_ROOT:?Run tests/guardrail/runner.sh instead}"

workflow="${1:-.github/workflows/homebrew-install.yml}"
expected_version="$(tr -d '[:space:]' < VERSION)"

[[ "$expected_version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
grep -Fq '  GIT_TERMINAL_PROMPT: "0"' "$workflow"
grep -Fq '  GCM_INTERACTIVE: "Never"' "$workflow"
grep -Fq '  SSH_ASKPASS_REQUIRE: "never"' "$workflow"
grep -Fq 'git -c credential.interactive=false ls-remote origin' "$workflow"
grep -Fq 'expected_version="$(tr -d '\''[:space:]'\'' < VERSION)"' "$workflow"
grep -Fq 'test "$(opencode-team version)" = "OpenCode Team $expected_version"' "$workflow"
grep -Fq 'bash "$package_root/tests/guardrail/runner.sh" smoke' "$workflow"
grep -Fq 'TRUSTED_PATH="/opt/homebrew/opt/node@22/bin:/usr/local/opt/node@22/bin:' tests/guardrail/runner.sh
grep -Fq 'PACKAGING CONFIG SMOKE PASS' "${workflow%/*}/../../tests/setup-smoke.sh"
if grep -En '0\.1\.17|v0\.1\.17' "$workflow"; then
  echo "workflow contains a stale release version" >&2
  exit 1
fi
if grep -En 'shasum -a 256 .*oh-my-openagent.*=' "$workflow"; then
  echo "workflow contains a frozen OMO bundle hash" >&2
  exit 1
fi
grep -Fq 'release_state' "$workflow"
grep -Fq 'needs: source-validation' "$workflow"
grep -Fq 'expected_url="https://github.com/ThomasDanilo96/homebrew-opencode-team/archive/refs/tags/v${expected_version}.tar.gz"' "$workflow"
grep -Fq "formulae[0].urls.stable.url" "$workflow"
grep -Fq "formulae[0].urls.stable.checksum" "$workflow"
grep -Fq 'formula_url" != "$expected_url"' "$workflow"
grep -Fq 'brew fetch --force ThomasDanilo96/opencode-team/opencode-team' "$workflow"
grep -Fq 'for dependency in git jq node@22 uv opencode' "$workflow"
grep -Fq 'brew fetch --force-bottle "$dependency"' "$workflow"
grep -Fq 'segments.first == 2' "$workflow"
grep -Fq 'node --test "$ROOT/tests/native-profiles.test.mjs"' "${workflow%/*}/../../tests/setup-smoke.sh"
grep -Fq 'brew test ThomasDanilo96/opencode-team/opencode-team' "$workflow"
grep -Fq 'brew audit --strict --formula ThomasDanilo96/opencode-team/opencode-team' "$workflow"
grep -Fq 'brew update' "$workflow"
grep -Fq 'timeout-minutes: 60' "$workflow"
grep -Fq 'brew install --verbose ThomasDanilo96/opencode-team/opencode-team' "$workflow"
grep -Fq 'runs-on: macos-26' "$workflow"
grep -Fq 'shared/profiles.mjs' "$workflow"
grep -Fq 'prepublication-staging:' "$workflow"
grep -Fq 'candidate_sha="$(git rev-parse HEAD)"' "$workflow"
grep -Fq 'test "$candidate_sha" = "$GITHUB_SHA"' "$workflow"
grep -Fq 'git archive --format=tar.gz --prefix="opencode-team-$version/" "$candidate_sha"' "$workflow"
grep -Fq 'brew tap-new --no-git opencode-team/staging' "$workflow"
grep -Fq '.github/scripts/render-staging-formula.rb' "$workflow"
grep -Fq 'source.gsub!(/^  disable! .*\n/, "")' "${workflow%/*}/../scripts/render-staging-formula.rb"
grep -Fq 'brew test --verbose --force "$formula"' "$workflow"
grep -Fq 'test "$(command -v opencode-team)" = "$(brew --prefix)/bin/opencode-team"' "$workflow"
grep -Fq 'gitleaks dir "$package_root"' "$workflow"
grep -Fq 'official_archive_sha256' "$workflow"
grep -Fq 'official-archive-validation:' "$workflow"
grep -Fq 'actual_sha256="$(shasum -a 256 "$archive"' "$workflow"
grep -Fq 'brew test --verbose --force opencode-team/staging/opencode-team-official' "$workflow"
grep -Fq 'publish-stable-release:' "$workflow"
grep -Fq 'inputs.publish_stable_release' "$workflow"
grep -Fq 'No successful official-archive-validation run found' "$workflow"
grep -Fq 'gh release create "$tag"' "$workflow"
python3 - "$workflow" <<'PY'
from pathlib import Path
import sys

text = Path(sys.argv[1]).read_text()
prepublication = text.split("  clean-install:", 1)[0]
if "brew tap ThomasDanilo96/opencode-team" in prepublication:
    raise SystemExit("prepublication/official archive validation must not tap the stable formula")

source_validation = text.split("  source-validation:\n", 1)[1].split("  release_state:\n", 1)[0]
if "runs-on: macos-26" not in source_validation:
    raise SystemExit("source-validation must use the supported macOS runner")
if "bash tests/guardrail/runner.sh" not in source_validation:
    raise SystemExit("source-validation must use the guardrail runner instead of raw suite calls")
if "bash tests/homebrew-workflow.test.sh" in source_validation:
    raise SystemExit("source-validation must not call the workflow test directly (use guardrail runner)")
if "node --test tests/*.test.mjs" in source_validation:
    raise SystemExit("source-validation must not call node tests directly (use guardrail runner)")
if "python3 -B -m unittest" in source_validation:
    raise SystemExit("source-validation must not call python tests directly (use guardrail runner)")

staging = text.split("  prepublication-staging:\n", 1)[1].split("  official-archive-validation:\n", 1)[0]
staging_gate = "if: (github.event_name == 'workflow_dispatch' || github.event_name == 'workflow_run') && github.ref == 'refs/heads/master' && needs.release_state.outputs.published == 'false'"
if [line.strip() for line in staging.splitlines() if line.startswith("    if:")] != [staging_gate]:
    raise SystemExit("Phase A must require master qualification or dispatch with no published vVERSION tag")
if 'test "$GITHUB_REF_NAME" = master' not in staging:
    raise SystemExit("Phase A must prepare the canonical master branch")
if "- name: Checkout candidate source\n        uses: actions/checkout@v4\n        with:\n          ref: ${{ github.sha }}" not in staging:
    raise SystemExit("Phase A must check out the selected ref SHA")
if 'candidate_sha="$(git rev-parse HEAD)"' not in staging or 'test "$candidate_sha" = "$GITHUB_SHA"' not in staging:
    raise SystemExit("Phase A must bind the archive to the selected dispatch commit")
if 'git archive --format=tar.gz --prefix="opencode-team-$version/" "$candidate_sha"' not in staging:
    raise SystemExit("Phase A must archive the selected ref SHA")
if "brew tap-new --no-git opencode-team/staging" not in staging or 'formula="$(brew --repo opencode-team/staging)/Formula/opencode-team-staging.rb"' not in staging:
    raise SystemExit("Phase A formula must stay in the temporary no-git tap")
if "start-docker-desktop.sh" in staging or "brew install --cask docker" in staging or "deep-audit-runtime-smoke.sh" in staging:
    raise SystemExit("Phase A Homebrew package validation must not provision Docker or run Docker runtime tests")
if 'tests/native-profiles.test.mjs' not in Path("tests/setup-smoke.sh").read_text():
    raise SystemExit("Phase A must test native profile isolation from the installed candidate package")
if '          bash "$package_root/tests/guardrail/runner.sh" smoke' not in staging.splitlines():
    raise SystemExit("Phase A must use the guardrail runner smoke target instead of raw setup-smoke.sh")
if 'bash "$package_root/tests/setup-smoke.sh"' in staging:
    raise SystemExit("Phase A must not call installed setup-smoke.sh directly (use guardrail runner)")
if '--handoff "$archive" "$candidate_sha" "$PWD" "$bundle"' not in staging:
    raise SystemExit("Phase A must generate complete commands from the committed archive")
handoff_check = 'ruby .github/scripts/render-staging-formula.rb --verify "$bundle" "$GITHUB_SHA" "$CANDIDATE_ARCHIVE_SHA256" "$PWD"'
if handoff_check not in staging or staging.index(handoff_check) < staging.index('bash "$package_root/tests/guardrail/runner.sh" smoke'):
    raise SystemExit("Phase A must verify the handoff after installed packaging checks")
if staging.index("RELEASE_PREPARATION=PASS") < staging.index(handoff_check):
    raise SystemExit("Phase A cannot complete preparation before the handoff check")

official = text.split("  official-archive-validation:\n", 1)[1].split("  clean-install:\n", 1)[0]
if "github.event_name == 'push' && github.ref_type == 'tag'" not in official or 'archive_url="https://github.com/ThomasDanilo96/homebrew-opencode-team/archive/refs/tags/v$version.tar.gz"' not in official:
    raise SystemExit("tag pushes must still validate the official vVERSION archive")
if "start-docker-desktop.sh" in official or "brew install --cask docker" in official:
    raise SystemExit("official archive packaging validation must not provision Docker Desktop")
if "gh run list" not in official or "prepublication-staging" not in official or 'test "$tag_commit" = "$GITHUB_SHA"' not in official:
    raise SystemExit("Phase B must prove Phase A succeeded for the exact tagged candidate commit")
if '--branch master --limit 100 --json databaseId,headSha,event,conclusion' not in official:
    raise SystemExit("Phase B must find exact-commit Phase A evidence on master")
if '          bash "$package_root/tests/guardrail/runner.sh" smoke' not in official.splitlines():
    raise SystemExit("Phase B must use the guardrail runner smoke target instead of raw native/setup-smoke")
if 'bash "$package_root/tests/setup-smoke.sh"' in official:
    raise SystemExit("Phase B must not call installed setup-smoke.sh directly (use guardrail runner)")
if 'node --test "$package_root/tests/native-profiles.test.mjs"' in official:
    raise SystemExit("Phase B must not call installed native test directly (use guardrail runner)")

clean_install = text.split("  clean-install:\n", 1)[1].split("  publish-stable-release:\n", 1)[0]
if '"$(brew --prefix node@22)/bin/node" --version' not in clean_install:
    raise SystemExit("stable toolchain verification must use the formula's declared Node 22")
if "start-docker-desktop.sh" in clean_install or "brew install --cask docker" in clean_install or "opencode-team setup" in clean_install or "deep-audit-runtime-smoke.sh" in clean_install:
    raise SystemExit("stable Homebrew clean-install must not repeat Docker/profile provisioning")
if 'gitleaks dir "$package_root"' not in clean_install:
    raise SystemExit("stable Homebrew clean-install must run packaged non-Docker smoke and Gitleaks")
if '          bash "$package_root/tests/guardrail/runner.sh" smoke' not in clean_install.splitlines():
    raise SystemExit("stable clean-install must run guarded installed smoke outside brew test")
if 'bash "$package_root/tests/setup-smoke.sh"' in clean_install:
    raise SystemExit("stable clean-install must not bypass the installed guardrail")
if "inputs.publish_stable_release" not in clean_install:
    raise SystemExit("release publication dispatch must reuse, not repeat, the verified stable clean-install")

release = text.split("  publish-stable-release:\n", 1)[1]
if "needs: [source-validation, release_state, official-archive-validation]" not in release or \
   "github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/master' && inputs.publish_stable_release" not in release or \
   "vars.TEAM_AUTO_PUBLISH == 'true' && needs.official-archive-validation.result == 'success'" not in release or \
   "environment: stable-release" not in release:
    raise SystemExit("stable Release creation must require explicit dispatch or protected opt-in after Phase B")
if "Verify Phase B evidence for immutable tag SHA" not in release or 'git -c credential.interactive=false ls-remote origin "refs/tags/$tag" "refs/tags/$tag^{}"' not in release:
    raise SystemExit("publication must resolve the immutable tag SHA before checking Phase B evidence")
if "gh run list" not in release or "--event push --branch \"$tag\"" not in release or 'select(.headSha == $sha and .conclusion == "success")' not in release or 'select(.name == "official-archive-validation")' not in release:
    raise SystemExit("publication must refuse missing, failed, or mismatched Phase B evidence")
if 'cmp "$receipt" "$assets/runtime-receipt.json"' not in release or \
   'stage-qualified-runtime.sh "$VERIFIED_TAG_SHA"' not in release or 'test "$tag_sha" = "$GITHUB_SHA"' not in release or \
   '--name phase-b-runtime-receipt' not in release:
    raise SystemExit("publication must bind each asset to the exact qualified tag and Phase B receipt")
if 'echo "tag_sha=$tag_sha" >>"$GITHUB_OUTPUT"' not in release or 'VERIFIED_TAG_SHA: ${{ steps.verify-phase-b.outputs.tag_sha }}' not in release or '"$current_tag_sha" != "$VERIFIED_TAG_SHA"' not in release:
    raise SystemExit("publication must recheck the immutable tag SHA immediately before Release creation")
if "      actions: read\n      contents: write" not in release:
    raise SystemExit("publication requires read-only Actions access and contents write access")
PY
if grep -Fq 'opencode-team best-ecc-setup' "$workflow" || grep -Fq 'opencode-team deep-audit-setup' "$workflow"; then
  echo "clean-install workflow repeats setup work already performed by setup" >&2
  exit 1
fi
grep -Fq 'git -c credential.interactive=false ls-remote origin "refs/tags/$tag"' "$workflow"
grep -Fq 'if ! tag_result=' "$workflow"
grep -Fq 'resolved_ref="$(printf '\''%s\n'\'' "$tag_result" | awk '\''NR == 1 { print $2 }'\'')"' "$workflow"
if grep -Fq 'git ls-remote --exit-code' "$workflow"; then
  echo "workflow cannot distinguish a missing tag from a failed remote lookup" >&2
  exit 1
fi
if command -v actionlint >/dev/null 2>&1; then
  actionlint "$workflow"
fi

# Exercise official series filtering, numeric ordering, and annotated-tag peeling.
python3 - <<'PY'
import json
import os
from pathlib import Path
import subprocess
import tempfile
import textwrap

with tempfile.TemporaryDirectory(prefix="team-upstream-") as directory:
    root = Path(directory)
    commit = "b" * 40
    for name, script in {
        "gh": f"""#!/bin/sh
case "$2" in
  --paginate) printf '%s\\n' '[{{"tag_name":"v2.9.9","draft":false,"prerelease":false}},
    {{"tag_name":"v2.11.0","draft":false,"prerelease":true}}]'
    printf '%s\\n' '[{{"tag_name":"v2.10.0","draft":false,"prerelease":false}},
    {{"tag_name":"v2.90.0-nightly","draft":false,"prerelease":false}},
    {{"tag_name":"v1.99.0","draft":false,"prerelease":false}}]' ;;
  repos/anomalyco/opencode/commits/{commit}) echo {'b' * 40} ;;
  *) exit 9 ;;
esac
""",
        "git": f"""#!/bin/sh
test "$6" = refs/tags/v2.10.0 || exit 8
printf '%s\\t%s\\n' {'a' * 40} "$6" {commit} "$7"
""",
    }.items():
        file = root / name
        file.write_text(script)
        file.chmod(0o700)
    env = {**os.environ, "PATH": f"{root}{os.pathsep}{os.environ['PATH']}"}
    result = subprocess.check_output(
        ["bash", ".github/scripts/discover-team-upstream.sh"], env=env, text=True, timeout=10,
    )
    assert json.loads(result) == {"version": "2.10.0", "upstream": commit}
    print("Stable V2 discovery and annotated tag PASS")

    workflow = Path(".github/workflows/session-guard-runtime.yml").read_text()
    select = workflow.split("        id: select\n", 1)[1].split("\n      - uses:", 1)[0].split("        run: |\n", 1)[1]
    pin = json.loads(Path(".github/runtime-source.json").read_text())
    (root / "upstream.json").write_text(json.dumps({key: pin[key] for key in ("version", "upstream")}))
    output = root / "output"
    for candidate, attempted, build in [(pin["version"], "true", False), ("", "", False),
                                        (pin["version"], "", True)]:
        output.write_text("")
        subprocess.run(["bash", "-eu", "-c", textwrap.dedent(select)], check=True, timeout=10,
                       env={**env, "GITHUB_EVENT_NAME": "schedule", "CANDIDATE": candidate,
                            "ATTEMPTED": attempted, "REMAINING": "", "RUNNER_TEMP": str(root),
                            "GITHUB_OUTPUT": str(output)})
        outputs = dict(line.split("=", 1) for line in output.read_text().splitlines())
        assert bool(outputs) == build
        if build:
            assert outputs["build"] == "true" and outputs["bun"] == pin["bun_version"]
            assert len(json.loads(outputs["targets"])) == 3
    print("Previously attempted versions skip the runtime matrix; reviewed candidate runs once")
PY

# Execute the real publication block with local mocks: no GitHub mutations.
python3 - "$workflow" <<'PY'
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import textwrap

text = Path(sys.argv[1]).read_text()
step = text.split('      - name: Publish stable GitHub Release with qualified runtime assets\n', 1)[1]
script = textwrap.dedent(step.split('        run: |\n', 1)[1])
metadata = Path('.github/runtime-source.json').read_text()
upstream = json.loads(metadata)['version']
with tempfile.TemporaryDirectory(prefix='team-release-') as directory:
    root = Path(directory)
    (root / 'VERSION').write_text(Path('VERSION').read_text())
    (root / 'CHANGELOG.md').write_text(f'# Changelog\n\n## {Path("VERSION").read_text().strip()}\n\nExplore fix\n\n## 0.3.12\n\nOld notes\n')
    (root / 'git').write_text('#!/bin/sh\nprintf "%s\\trefs/tags/v%s\\n" "$VERIFIED_TAG_SHA" "$(cat VERSION)"\n')
    staging = root / '.github/scripts/stage-qualified-runtime.sh'
    staging.parent.mkdir(parents=True)
    (root / '.github/runtime-source.json').write_text(metadata)
    staging.write_text('mkdir "$2"\ncp fixture/* "$2/"\n')
    fixtures = root / 'fixture'
    fixtures.mkdir()
    receipt = {'commit': 'a' * 40, 'matrix_run': '13', 'runtime_lock_sha256': 'c' * 64}
    (fixtures / 'runtime-receipt.json').write_text(json.dumps(receipt))
    (root / 'phase-b.json').write_text(json.dumps(receipt))
    targets = ('darwin-arm64', 'linux-arm64', 'linux-x64-baseline')
    for target in targets:
        (fixtures / f'opencode-team-runtime-{upstream}-{target}.tar.gz').write_text(target)
    (fixtures / 'runtime-lock.json').write_text(json.dumps({
        target: {'sha256': hashlib.sha256(target.encode()).hexdigest()} for target in targets
    }))
    (root / 'gh').write_text('''#!/usr/bin/env python3
import json, os, sys
from pathlib import Path
args = sys.argv[1:]
scenario = os.environ['SCENARIO']
if args[:2] == ['run', 'download']:
    assert args[2] == '12' and args[args.index('--name')+1] == 'phase-b-runtime-receipt'
    dest = Path(args[args.index('--dir')+1]); dest.mkdir()
    (dest/'runtime-receipt.json').write_bytes(Path('phase-b.json').read_bytes())
    sys.exit(0)
if args[:2] == ['release', 'create']:
    assert '--draft' in args and '--verify-tag' in args
    assert len([a for a in args if a.endswith('.tar.gz')]) == 3
    assert Path(args[args.index('--notes-file')+1]).read_text().strip() == 'Explore fix'
    sys.exit(1 if scenario == 'failed' else 0)
if args[:2] == ['release', 'edit']:
    Path('published').touch()
    sys.exit(0)
assert args[:2] == ['release', 'view']
if '--jq' in args:
    print(3 if scenario == 'missing-asset' else 4)
else:
    print(json.dumps({'tagName': 'v' + Path('VERSION').read_text().strip(),
                      'isDraft': False, 'isPrerelease': False, 'url': 'https://example.invalid/release'}))
''')
    for name in ['git', 'gh']:
        (root / name).chmod(0o755)
    for scenario, succeeds in [('created', True), ('failed', False), ('missing-asset', False),
                               ('changed-matrix', False), ('bad-digest', False)]:
        (root / 'published').unlink(missing_ok=True)
        tmp = root / scenario
        tmp.mkdir()
        if scenario == 'bad-digest':
            (fixtures / f'opencode-team-runtime-{upstream}-{targets[0]}.tar.gz').write_text('unqualified bytes')
        (fixtures / 'runtime-receipt.json').write_text(
            json.dumps({**receipt, 'matrix_run': '14'} if scenario == 'changed-matrix' else receipt))
        env = {**os.environ, 'PATH': str(root) + os.pathsep + os.environ['PATH'],
               'VERIFIED_TAG_SHA': 'a' * 40, 'SCENARIO': scenario,
               'RUNNER_TEMP': str(tmp), 'GITHUB_REPOSITORY': 'fixture/team', 'PHASE_B_RUN_ID': '12'}
        result = subprocess.run(['bash', '-e', '-o', 'pipefail', '-c', script], cwd=root,
                                env=env, capture_output=True, text=True, timeout=15)
        assert (result.returncode == 0) == succeeds, (scenario, result.returncode, result.stdout, result.stderr)
        assert (root / 'published').exists() == succeeds
        print('Release scenario PASS:', scenario)
PY

# ---------------------------------------------------------------------------
# Behavioral regression: homebrew-isolated.sh receipt verification.
# The script is source-guarded (returns when sourced), exposing
# verify_receipt() for direct testing. The original bug used
# [[ -f "$cellar/"*/INSTALL_RECEIPT.json ]] which never expands globs and
# always failed -> permanent BLOCKED. The fix uses a for-loop glob with
# [ -f ]. We verify both outcomes: receipt present -> success, receipt
# absent -> failure (BLOCKED).
#
# Full install-flow PASS/BLOCKED cannot be tested here: it requires real
# brew + network (bottle fetch), which the sandbox denies by design. These
# tests cover the in-script verification logic that was actually buggy.
# ---------------------------------------------------------------------------
source tests/homebrew-isolated.sh
# Mock brew script: responds to --cellar with a path we control.
mock_brew="$(mktemp "$TMPDIR/hb-mock-brew.XXXXXXXX")"
cat > "$mock_brew" <<'MOCKEOF'
#!/usr/bin/env bash
if [[ "$1" == "--cellar" ]]; then
  printf '%s' "${MOCK_CELLAR:-}"
  exit 0
fi
exit 0
MOCKEOF
chmod +x "$mock_brew"
brew="$mock_brew"
verify_one() {
  local expect_rc="$1" rc=0
  verify_receipt "some-formula" || rc=$?
  [[ "$rc" == "$expect_rc" ]] || { echo "FAIL: verify_receipt expected rc=$expect_rc got rc=$rc" >&2; exit 1; }
}
# Case: receipt present -> verify_receipt succeeds (PASS path).
# Mimics real layout: $CELLAR/<formula>/<version>/INSTALL_RECEIPT.json
cell_dir="$(mktemp -d "$TMPDIR/hb-rcpt.XXXXXXXX")"
mkdir -p "$cell_dir/0.3.0"
touch "$cell_dir/0.3.0/INSTALL_RECEIPT.json"
MOCK_CELLAR="$cell_dir" verify_one 0
# Case: cellar exists but no receipt -> verify_receipt fails (BLOCKED path).
empty_dir="$(mktemp -d "$TMPDIR/hb-empty.XXXXXXXX")"
mkdir -p "$empty_dir/0.3.0"
MOCK_CELLAR="$empty_dir" verify_one 1
# Case: cellar dir missing entirely -> verify_receipt fails (BLOCKED path).
MOCK_CELLAR="$empty_dir/nonexistent" verify_one 1
rm -rf "$cell_dir" "$empty_dir" "$mock_brew"
echo "homebrew-isolated verify_receipt behavioral regression PASS"
