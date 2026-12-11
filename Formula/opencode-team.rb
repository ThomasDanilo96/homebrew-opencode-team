class OpencodeTeam < Formula
  desc "Isolated BEST and FREE profiles for OpenCode V2 and Claude Code"
  homepage "https://github.com/ThomasDanilo96/homebrew-opencode-team"
  url "https://github.com/ThomasDanilo96/homebrew-opencode-team/archive/refs/tags/v0.3.17.tar.gz"
  sha256 "c5bab524e75d1c4440d53d892e60ec8dfb168e0691d75192999239b79368faa2"
  license "MIT"

  depends_on "git"
  depends_on "node@22"
  depends_on "uv"

  # BEGIN TEAM RUNTIME
  on_macos do
    depends_on arch: :arm64

    on_arm do
      resource "team-runtime" do
        url "https://github.com/ThomasDanilo96/homebrew-opencode-team/releases/download/v0.3.17/opencode-team-runtime-2.4.4-darwin-arm64.tar.gz"
        sha256 "a96dac78d7014c4c267aa3135d0b980cd682b41f3b01279d2391568baa96b23b"
      end
    end
  end

  on_linux do
    on_arm do
      resource "team-runtime" do
        url "https://github.com/ThomasDanilo96/homebrew-opencode-team/releases/download/v0.3.17/opencode-team-runtime-2.4.4-linux-arm64.tar.gz"
        sha256 "16f8db38311d2d684a7875186dc4ffcd01786144d0ee4d2babb49831e91ff614"
      end
    end

    on_intel do
      resource "team-runtime" do
        url "https://github.com/ThomasDanilo96/homebrew-opencode-team/releases/download/v0.3.17/opencode-team-runtime-2.4.4-linux-x64-baseline.tar.gz"
        sha256 "41fe6a2339fe65fe89c40483d5aed043d8405253e47382f31f1710afef785ea6"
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
