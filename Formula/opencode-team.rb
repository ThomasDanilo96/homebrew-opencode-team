class OpencodeTeam < Formula
  desc "Isolated BEST and FREE profiles for native OpenCode V2"
  homepage "https://github.com/ThomasDanilo96/homebrew-opencode-team"
  url "https://github.com/ThomasDanilo96/homebrew-opencode-team/archive/refs/tags/v0.3.12.tar.gz"
  sha256 "4a14454ca2b05ecfccc3737d7d81afa1c5a7b92a8a456bb87de872cfd65d01bc"
  license "MIT"

  depends_on "git"
  depends_on "node@22"
  depends_on "uv"

  def install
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

  def post_install
    system bin/"opencode-team", "cleanup", "reconcile" if OS.mac?
  end

  test do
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
