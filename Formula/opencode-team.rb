class OpencodeTeam < Formula
  desc "Isolated BEST and FREE profiles for native OpenCode V2"
  homepage "https://github.com/ThomasDanilo96/homebrew-opencode-team"
  url "https://github.com/ThomasDanilo96/homebrew-opencode-team/archive/refs/tags/v0.3.13.tar.gz"
  sha256 "d4bab1a7cbb8c50020a38f761c325c435b9502f19089da52160f36af94c8c5f6"
  license "MIT"
  revision 15

  depends_on "git"
  depends_on "node@22"
  depends_on "uv"

  # BEGIN TEAM RUNTIME
  on_macos do
    depends_on arch: :arm64
  end

  on_macos do
    on_arm do
      resource "team-runtime" do
        url "https://github.com/ThomasDanilo96/homebrew-opencode-team/releases/download/v0.3.13/opencode-team-runtime-2.3.2-darwin-arm64.tar.gz"
        sha256 "b736752091aa6205b0c40a7d5edf1b6f096aaa3aa5d8fa579a0828d3c58bca58"
      end
    end
  end

  on_linux do
    on_arm do
      resource "team-runtime" do
        url "https://github.com/ThomasDanilo96/homebrew-opencode-team/releases/download/v0.3.13/opencode-team-runtime-2.3.2-linux-arm64.tar.gz"
        sha256 "65ff31d554e0aa09b98df610523463afbcf5ef17cc30bf5005aa909dfd95fb47"
      end
    end
  end

  on_linux do
    on_intel do
      resource "team-runtime" do
        url "https://github.com/ThomasDanilo96/homebrew-opencode-team/releases/download/v0.3.13/opencode-team-runtime-2.3.2-linux-x64-baseline.tar.gz"
        sha256 "6a0d07d0237ea46dde84cecd68433771c003a9905e54647d4270d885489a76bd"
      end
    end
  end
  # END TEAM RUNTIME

  def install
    # BEGIN TEAM RUNTIME
    odie "No checksum-locked Session Guard runtime for this OS/architecture" unless resources.any? { |r| r.name == "team-runtime" }
    resource("team-runtime").stage do
      (libexec/"runtime").install "opencode", "manifest.json", "LICENSE"
    end
    (libexec/".requires-session-guard").write "#{opt_prefix}/libexec\n"
    # END TEAM RUNTIME
    zsh_completion.install "completions/_opencode-team"
    libexec.install "bin", "completions", "shared", "VERSION", "Formula", ".github"
    (libexec/"tests").install Dir["tests/*.{mjs,py,sh}"], "tests/README.md"
    (libexec/"tests/guardrail").install Dir["tests/guardrail/*"]
    (bin/"opencode-team").write <<~EOS
      #!/bin/bash
      export PATH="#{formula_opt_bin("node@22")}:$PATH"
      exec "#{opt_prefix}/libexec/bin/opencode-team" "$@"
    EOS
    chmod 0755, bin/"opencode-team"
  end

  test do
    # BEGIN TEAM RUNTIME
    assert_predicate libexec/"runtime/opencode", :executable?
    testpath.join("home").mkpath
    ENV["HOME"] = testpath.join("home").realpath.to_s
    ENV["OPENCODE_TEAM_HOME"] = testpath.realpath.join("profiles").to_s
    %w[best free].each do |profile|
      config = testpath/"profiles/config/#{profile}"
      (config/"v2").mkpath
      (config/"opencode.jsonc").write("{}\n")
      (config/"v2/AGENTS.md").write("# Isolated Homebrew test\n")
      assert_equal "opencode v2.3.2", shell_output("#{bin}/opencode-team #{profile} --version").strip
    end
    # END TEAM RUNTIME
    expected_version = version.to_s
    assert_equal expected_version, (libexec/"VERSION").read.strip
    assert_match "OpenCode Team #{expected_version}", shell_output("#{bin}/opencode-team version")
    help = shell_output("#{bin}/opencode-team --help")
    assert_match "BEST", help
    assert_match "FREE", help
    refute_match(/best-ecc|best-native|opencode-daily-team/, help)
    assert_predicate bin/"opencode-team", :executable?
    assert_predicate libexec/"shared/profiles.mjs", :file?
    assert_predicate libexec/"shared/maintenance.py", :file?
    assert_predicate libexec/"shared/instructions.md", :file?
    assert_equal "b92f181b3b748d1abbc2afd94af6aa7d8c8fca29", (libexec/"shared/ecc.lock").read.strip
    assert_predicate libexec/"tests/setup-smoke.sh", :executable?
    assert_predicate zsh_completion/"_opencode-team", :file?
    system "zsh", "-n", zsh_completion/"_opencode-team"
    assert_predicate libexec/"shared/best-quota-plugin/index.js", :file?
    assert_predicate libexec/"tests/best-quota-native.test.mjs", :file?
    assert_predicate libexec/"tests/test_isolation.py", :file?
    assert_predicate libexec/"tests/guardrail/runner.sh", :executable?
    # Homebrew already sandboxes this block. Release CI runs the complete
    # installed guardrail smoke separately: macOS cannot nest Seatbelt profiles.
    assert_predicate libexec/"tests/guardrail/profile.sb", :file?
    external_path = testpath/"unrelated-working-directory"
    external_path.mkpath
    Dir.chdir(external_path) do
      assert_match "OpenCode Team #{expected_version}", shell_output("#{bin}/opencode-team version")
    end
  end
end
