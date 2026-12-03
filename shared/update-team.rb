# Only loaded by `brew ruby` from the linked Team keg.
require "digest"
require "etc"
require "json"
require "open3"
require "tempfile"
require "formula_installer"
require "install"
require "keg"
require "trust"
require "upgrade"

module TeamUpdate
  TAP = "thomasdanilo96/opencode-team".freeze
  FORMULA = "#{TAP}/opencode-team".freeze
  ORIGIN = "https://github.com/ThomasDanilo96/homebrew-opencode-team".freeze

  def self.verified_keg?(path)
    receipt = path/"INSTALL_RECEIPT.json"
    manifest = path/"libexec/runtime/manifest.json"
    runtime = path/"libexec/runtime/opencode"
    wrapper = path/"bin/opencode-team"
    path.directory? && !path.symlink? &&
      [receipt, manifest, runtime, wrapper].all? { |file| file.file? && !file.symlink? } &&
      receipt.size <= 262_144 && manifest.size <= 4096 &&
      JSON.parse(receipt.read).dig("source", "tap").to_s.downcase == TAP &&
      runtime.executable? && wrapper.executable? &&
      JSON.parse(manifest.read)["sha256"] == Digest::SHA256.file(runtime).hexdigest
  end

  def self.active?(keg, path)
    keg.linked? && keg.optlinked? &&
      (HOMEBREW_PREFIX/"bin/opencode-team").realpath == path/"bin/opencode-team"
  rescue Errno::ENOENT
    false
  end

  def self.verify_linked(current)
    keg = Keg.new(current)
    keg.lock do
      return active?(keg, current) && (HOMEBREW_PREFIX/"opt/opencode-team").realpath == current && verified_keg?(current)
    end
  rescue StandardError
    false
  end

  def self.official_formula_contents(tap, path, git_executable: "/usr/bin/git")
    git = [git_executable, "-C", tap.path.to_s, "-c", "core.fsmonitor=false"]
    changes, stderr, status = Open3.capture3(*git, "status", "--porcelain", "--untracked-files=all")
    return unless status.success? && changes.empty? && stderr.empty?
    official, stderr, status = Open3.capture3(
      *git, "cat-file", "blob", "refs/remotes/origin/master:Formula/opencode-team.rb", binmode: true
    )
    official if status.success? && stderr.empty? && official == path.binread
  end

  def self.refresh_team_tap(tap)
    git = ["/usr/bin/git", "-C", tap.path.to_s, "-c", "credential.interactive=false", "-c", "core.fsmonitor=false"]
    environment = { "GIT_TERMINAL_PROMPT" => "0", "GCM_INTERACTIVE" => "Never", "SSH_ASKPASS_REQUIRE" => "never",
                    "GIT_HTTP_LOW_SPEED_LIMIT" => "1000", "GIT_HTTP_LOW_SPEED_TIME" => "15" }
    ref = "refs/remotes/origin/master"
    head, err, status = Open3.capture3(*git, "symbolic-ref", "HEAD")
    return false unless status.success? && err.empty? && head.strip == "refs/heads/master"
    changes, err, status = Open3.capture3(*git, "status", "--porcelain", "--untracked-files=all")
    return false unless status.success? && err.empty? && changes.empty?

    system(environment, *git, "fetch", "--no-tags", ORIGIN, "refs/heads/master:#{ref}", out: File::NULL, err: File::NULL) &&
      system(environment, *git, "merge", "--ff-only", ref, out: File::NULL, err: File::NULL)
  end

  def self.official_runtime_resource?(resource, version)
    target = if OS.mac? && Hardware::CPU.arm64?
      "darwin-arm64"
    elsif OS.linux? && Hardware::CPU.arm64?
      "linux-arm64"
    elsif OS.linux? && Hardware::CPU.intel? && Hardware::CPU.is_64_bit?
      "linux-x64-baseline"
    end
    return false unless target

    url = /\A#{Regexp.escape(ORIGIN)}\/releases\/download\/v#{Regexp.escape(version)}\/opencode-team-runtime-2\.\d+\.\d+-#{target}\.tar\.gz\z/
    url.match?(resource.url) && /\A[0-9a-f]{64}\z/.match?(resource.checksum.to_s)
  end

  def self.homebrew_idle?(current)
    output, error, status = Open3.capture3("/bin/ps", "-axww", "-o", "pid=,command=")
    return false unless status.success? && error.empty?
    return false if output.lines.any? do |line|
      pid, command = line.strip.split(/\s+/, 2)
      pid.to_i != Process.pid && command&.match?(
        /(?:\A|[\s\/])brew(?:\.rb|\.sh)?\s+(?:install|reinstall|upgrade|update|cleanup|unlink|link|uninstall|pin|unpin)(?:\s|$)/
      )
    end
    lsof = OS.linux? && File.executable?("/usr/bin/lsof") ? "/usr/bin/lsof" : "/usr/sbin/lsof"
    output, error, status = Open3.capture3(lsof, "-nP", "-Fpn", "+D", current.to_s)
    status.exitstatus == 1 && output.empty? && error.empty?
  rescue Errno::ENOENT, Errno::EACCES
    false
  end

  def self.save_rollback(current, state)
    destination = state/"rollback-keg.tar.gz"
    if destination.symlink? || (destination.exist? &&
       (!destination.file? || destination.stat.uid != Process.uid ||
        destination.stat.nlink != 1 || (destination.stat.mode & 0o077).positive?))
      raise "unsafe-rollback-destination"
    end
    Tempfile.create(".rollback-keg-", state.to_s) do |file|
      raise "rollback-archive-failed" unless system(
        "/usr/bin/tar", "-czf", file.path, "-C", current.parent.to_s, current.basename.to_s,
        out: File::NULL, err: File::NULL
      ) && system("/usr/bin/tar", "-tzf", file.path, out: File::NULL, err: File::NULL)
      file.fsync
      File.rename(file.path, destination)
      File.open(state, File::RDONLY) { |directory| directory.fsync }
    end
  end

  def self.run(current, state, python, expected)
    rack = HOMEBREW_CELLAR.realpath/"opencode-team"
    opt = HOMEBREW_PREFIX/"opt/opencode-team"
    unless Dir.home == Etc.getpwuid.dir && current.parent == rack && state.directory? &&
           state.realpath == state && state.stat.uid == Process.uid && (state.stat.mode & 0o022).zero?
      return { status: "deferred", reason: "unsafe-update-location" }
    end
    keg = Keg.new(current)
    phase = "homebrew-inspection"
    rollback = nil
    # `brew update` takes this same lock before editing tap checkouts.
    update_path = HOMEBREW_LOCKS/"update"
    update_lock = File.open(update_path, File::RDWR | File::CREAT | File::NOFOLLOW, 0o600)
    unless update_lock.flock(File::LOCK_EX | File::LOCK_NB) && File.identical?(update_path, update_lock)
      return { status: "deferred", reason: "homebrew-lock-held" }
    end
    keg.lock do
      return { status: "deferred", reason: "not-current" } unless active?(keg, current) && opt.realpath == current
      return { status: "deferred", reason: "pinned-formula" } if (HOMEBREW_PINNED_KEGS/"opencode-team").symlink?
      return { status: "deferred", reason: "unverified-current-keg" } unless verified_keg?(current)

      tap = Tap.fetch(TAP)
      formula_path = tap.path/"Formula/opencode-team.rb"
      return { status: "deferred", reason: "unofficial-tap" } unless tap.installed? &&
        tap.remote.to_s.sub(/\.git\z/, "").casecmp?(ORIGIN) &&
        formula_path.file? && formula_path.realpath == formula_path
      contents = official_formula_contents(tap, formula_path)
      official_url = "#{ORIGIN}/archive/refs/tags/v#{expected}.tar.gz"
      unless contents&.include?(%Q[  url "#{official_url}"\n])
        return { status: "deferred", reason: "homebrew-or-keg-in-use" } unless homebrew_idle?(current)
        return { status: "deferred", reason: "tap-refresh-failed" } unless refresh_team_tap(tap)
        contents = official_formula_contents(tap, formula_path)
        return { status: "deferred", reason: "tap-not-clean" } unless contents
      end
      # A GitHub Release can exist before its qualified stable tap is promoted.
      return { status: "deferred", reason: "stable-tap-not-promoted" } unless contents.include?(%Q[  url "#{official_url}"\n])
      source_digest = Digest::SHA256.hexdigest(contents)
      return { status: "deferred", reason: "untrusted-formula" } unless Homebrew::Trust.trusted?(:formula, FORMULA)
      formula = Formulary.from_contents("opencode-team", formula_path, contents, tap: tap)
      target = formula.pkg_version.to_s
      version = formula.version.to_s
      unless formula.full_name.downcase == FORMULA && formula.path == formula_path &&
             target.match?(/\A\d+\.\d+\.\d+(?:_\d+)?\z/) && version.match?(/\A\d+\.\d+\.\d+\z/) &&
             version == expected && formula.stable&.url == official_url &&
             formula.stable.checksum.to_s.match?(/\A[0-9a-f]{64}\z/) && formula.oldnames.empty?
        return { status: "deferred", reason: "unverified-stable-formula" }
      end
      resource = formula.resources.find { |item| item.name == "team-runtime" }
      return { status: "deferred", reason: "unverified-runtime-resource" } unless
        resource && official_runtime_resource?(resource, version)
      return { status: "unchanged" } if formula.pkg_version <= keg.version
      return { status: "deferred", reason: "candidate-already-present" } if (rack/target).exist? || (rack/target).symlink?
      unless formula.recursive_dependencies.all?(&:installed?)
        return { status: "deferred", reason: "dependencies-need-maintenance" }
      end

      phase = "homebrew-download"
      installer = FormulaInstaller.new(formula, ignore_deps: true, installed_on_request: true)
      unless Homebrew::Install.fetch_formulae([installer]) == [installer]
        return { status: "error", reason: phase }
      end
      phase = "rollback-archive"
      save_rollback(current, state)
      rollback = current.basename.to_s
      phase = "homebrew-recheck"
      readiness, diagnostics, status = Open3.capture3(
        python, (current/"libexec/shared/maintenance.py").to_s, "--automatic-update-preflight"
      )
      unless status.success? && diagnostics.empty?
        return { status: "deferred", reason: "activity-state-unknown" }
      end
      result = JSON.parse(readiness)
      return result if result["status"] == "deferred"
      unless result["status"] == "idle" && active?(keg, current) && opt.realpath == current &&
             !(HOMEBREW_PINNED_KEGS/"opencode-team").symlink? &&
             Digest::SHA256.file(formula_path).hexdigest == source_digest &&
             verified_keg?(current) && !(rack/target).exist? && !(rack/target).symlink?
        return { status: "deferred", reason: "update-state-changed" }
      end
      return { status: "deferred", reason: "homebrew-or-keg-in-use" } unless homebrew_idle?(current)

      phase = "homebrew-upgrade"
      # Use the same nonblocking FormulaLock as brew install/upgrade/cleanup
      # and keep it through verification and recovery. The installer skips its
      # internal acquisition when this class-level list is already populated.
      raise "unsupported-lock-state" unless FormulaInstaller.locked.empty?
      FormulaInstaller.locked << formula
      begin
        Homebrew::Install.install_formula(installer, upgrade: true)
        candidate_path = rack/target
        candidate = Keg.new(candidate_path)
        raise "unverified-upgrade" unless active?(candidate, candidate_path) && opt.realpath == candidate_path &&
                                          verified_keg?(candidate_path) && verified_keg?(current)
      rescue StandardError, SystemExit
        Keg.new(rack/target).unlink if (rack/target).directory? && !(rack/target).symlink?
        if verified_keg?(current)
          unless active?(keg, current)
            keg.unlink if keg.linked?
            keg.link
          end
          if active?(keg, current) && opt.realpath == current
            return { status: "error", reason: "upgrade-rolled-back", rollback: rollback }
          end
        end
        return { status: "error", reason: "rollback-needed", rollback: rollback }
      ensure
        FormulaInstaller.locked.clear
      end
      return { status: "updated", previous: rollback, version: target, rollback: rollback }
    end
  rescue OperationInProgressError
    { status: "deferred", reason: "homebrew-lock-held" }
  rescue StandardError
    { status: "error", reason: phase == "homebrew-upgrade" ? "rollback-needed" : (phase || "homebrew-inspection"),
      rollback: rollback }.compact
  ensure
    update_lock&.close
  end
end

if $PROGRAM_NAME == __FILE__
  if ARGV.first == "--verify-linked"
    puts TeamUpdate.verify_linked(Pathname.new(ARGV.fetch(1))) ? "verified" : "unverified"
  else
    gate = IO.for_fd(Integer(ARGV.fetch(4)), autoclose: false)
    marker = Pathname.new(Dir.home)/".config/opencode-team/.setup-lock"
    abort "Update launch gate was not inherited" unless File.identical?(marker, gate)

    puts JSON.generate(TeamUpdate.run(Pathname.new(ARGV.fetch(0)), Pathname.new(ARGV.fetch(1)), ARGV.fetch(2), ARGV.fetch(3)))
  end
end
