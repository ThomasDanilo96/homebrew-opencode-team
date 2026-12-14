class OpencodeTeam < Formula
  desc "Isolated BEST and FREE profiles for OpenCode V2 and Claude Code"
  homepage "https://github.com/ThomasDanilo96/homebrew-opencode-team"
  url "https://github.com/ThomasDanilo96/homebrew-opencode-team/archive/refs/tags/v0.3.20.tar.gz"
  sha256 "fc2fda5d31989b974149c8b106997bf90be85dfe3188f94f0817bd667466e57e"
  license "MIT"

  depends_on "git"
  depends_on "node@22"
  depends_on "uv"

  # BEGIN TEAM RUNTIME
  on_macos do
    depends_on arch: :arm64

    on_arm do
      resource "team-runtime" do
        url "https://github.com/ThomasDanilo96/homebrew-opencode-team/releases/download/v0.3.20/opencode-team-runtime-2.4.4-darwin-arm64.tar.gz"
        sha256 "6222327fd0c7d671f6a927267a04c404b8ccc6828a5c95fc07dba7a1317b44f8"
      end
    end
  end

  on_linux do
    on_arm do
      resource "team-runtime" do
        url "https://github.com/ThomasDanilo96/homebrew-opencode-team/releases/download/v0.3.20/opencode-team-runtime-2.4.4-linux-arm64.tar.gz"
        sha256 "9cb758cdfc979389248b6439d6e3b8625091465a4140a838f9e6fabeab7013d7"
      end
    end

    on_intel do
      resource "team-runtime" do
        url "https://github.com/ThomasDanilo96/homebrew-opencode-team/releases/download/v0.3.20/opencode-team-runtime-2.4.4-linux-x64-baseline.tar.gz"
        sha256 "5a3e931e6854ef6171da6c9ba4a25be62e18320d5e1e47da817c02eda49f3eb5"
      end
    end
  end
  # END TEAM RUNTIME

  def install
    # BEGIN TEAM RUNTIME
    unless resources.any? { |r| r.name == "team-runtime" }
      odie "No checksum-locked Session Guard runtime for this OS/architecture"
    end
    resource("team-runtime").stage do
      (libexec/"runtime").install "opencode", "manifest.json", "LICENSE"
    end
    (libexec/".requires-session-guard").write "#{opt_prefix}/libexec\n"
    # END TEAM RUNTIME
    zsh_completion.install "completions/_opencode-team"
    libexec.install "bin", "completions", "shared", "VERSION", "Formula", ".github"
    # The stable formula keeps installing the previous archive until promotion.
    claudecode = File.directory?("teams/claudecode-best")
    (libexec/"teams").install "teams/claudecode-best" if claudecode
    (libexec/"tests").install Dir["tests/*.{mjs,py,sh}"], "tests/README.md"
    (libexec/"tests/guardrail").install Dir["tests/guardrail/*"]
    (bin/"opencode-team").write <<~EOS
      #!/bin/bash
      export PATH="#{formula_opt_bin("node@22")}:$PATH"
      exec "#{opt_prefix}/libexec/bin/opencode-team" "$@"
    EOS
    chmod 0755, bin/"opencode-team"
    # ClaudeCode BEST is qualified on macOS only.
    return unless claudecode
    return unless OS.mac?

    (bin/"claudecode").write <<~EOS
      #!/bin/bash
      exec "#{opt_prefix}/libexec/bin/claudecode" "$@"
    EOS
    chmod 0755, bin/"claudecode"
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
      assert_equal "opencode v2.4.4", shell_output("#{bin}/opencode-team #{profile} --version").strip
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
    assert_predicate libexec/"teams/claudecode-best/setup.sh", :file?
    assert_match "Usage: claudecode best", shell_output("#{bin}/claudecode 2>&1", 2) if OS.mac?
    external_path = testpath/"unrelated-working-directory"
    external_path.mkpath
    Dir.chdir(external_path) do
      assert_match "OpenCode Team #{expected_version}", shell_output("#{bin}/opencode-team version")
    end
  end
end
