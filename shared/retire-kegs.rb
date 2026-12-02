# Only loaded by `brew ruby`. Never remove kegs outside the installed Team rack.
require "digest"
require "etc"
require "find"
require "json"
require "open3"
require "stringio"

def idle_since(previous, revision, fingerprint, now)
  entry = previous.fetch("idle", {})[revision]
  seen = previous["observed_at"]
  return now unless seen.is_a?(Integer) && (0..172_800).cover?(now - seen)
  return now unless entry.is_a?(Hash) && entry["fingerprint"] == fingerprint
  since = entry["since"]
  since.is_a?(Integer) && since.positive? && since <= seen ? since : now
end

if $PROGRAM_NAME == __FILE__
  require "keg"
  options = JSON.parse(ARGV.fetch(0))
  report = { "status" => "ok", "eligible" => [], "removed" => [], "protected" => {},
             "idle" => {}, "allocated_bytes_removed" => 0 }
  version = /\A\d+\.\d+\.\d+(?:_\d+)?\z/
  rack = HOMEBREW_CELLAR.realpath/"opencode-team"
  opt = HOMEBREW_PREFIX/"opt/opencode-team"
  requested = options["revisions"]
  unless requested.nil? || requested.all? { |rev| version.match?(rev) }
    abort "Invalid revision list"
  end
  authoritative = Pathname.new(options.fetch("current"))
  report["observed_at"] = now = Time.now.to_i
  begin
    raise "non-login-home" unless Dir.home == Etc.getpwuid.dir
    raise "not-current" unless opt.realpath == authoritative && authoritative.parent == rack
    current = Keg.new(authoritative)
    raise "unsupported-homebrew-keg-api" unless current.method(:uninstall).parameters.include?([:key, :raise_failures])
    current.lock do
      raise "not-current" unless opt.realpath == authoritative && current.linked? && current.optlinked?
      raise "pinned-formula" if (HOMEBREW_PINNED_KEGS/"opencode-team").symlink?
      source = JSON.parse((authoritative/"INSTALL_RECEIPT.json").read).dig("source", "tap")
      raise "missing-install-receipt" unless source.is_a?(String) && !source.empty?

      kegs = rack.children.select { |p| version.match?(p.basename.to_s) && p.directory? && !p.symlink? }
      kegs.select! do |p|
        receipt = p/"INSTALL_RECEIPT.json"
        receipt.file? && !receipt.symlink? && receipt.size <= 262_144 &&
          JSON.parse(receipt.read).dig("source", "tap") == source
      end
      rollback = kegs.reject { |p| p == authoritative || requested&.include?(p.basename.to_s) }
                     .select { |p| Keg.new(p).version < current.version }
                     .sort_by { |p| Keg.new(p).version }.reverse.find do |p|
        manifest = p/"libexec/runtime/manifest.json"
        bin = p/"libexec/runtime/opencode"
        manifest.file? && manifest.size <= 4096 && bin.executable? && !bin.symlink? &&
          (p/"bin/opencode-team").executable? &&
          JSON.parse(manifest.read)["sha256"] == Digest::SHA256.file(bin).hexdigest
      end
      raise "no-verified-rollback" unless rollback
      report["rollback"] = rollback.basename.to_s
      report["protected"][authoritative.basename.to_s] = "current"
      report["protected"][rollback.basename.to_s] = "rollback"

      home = Pathname.new(Dir.home)
      configs = Dir.glob((home/".config/opencode-team/**/*.{jsonc,plist}").to_s)
      configs += Dir.glob((home/".config/opencode-team/**/{opencode.json,cli.json,AGENTS.md}").to_s)
      configs += Dir.glob((home/"Library/LaunchAgents/*opencode-team*.plist").to_s)
      refs = configs.map do |p|
        # Skip credentials and dormant configuration archives, not active configs.
        next if p.match?(%r{/(?:backups|credentials)/|/(?:auth|credentials)[^/]*\.jsonc$})
        raise "unreadable-config" unless File.file?(p) && File.size(p) <= 2_097_152
        File.binread(p)
      end.compact
      processes, status = Open3.capture2("/bin/ps", "-axww", "-o", "command=")
      raise "process-probe-failed" unless status.success?
      if processes.lines.any? { |line| line.match?(/(?:\A|[\s\/])brew(?:\.rb)?\s+(?:install|reinstall|upgrade|cleanup|unlink|link|uninstall)(?:\s|$)/) }
        raise OperationInProgressError, rack
      end
      aliases = [HOMEBREW_PREFIX/"opt", HOMEBREW_LINKED_KEGS].flat_map do |directory|
        directory.children.select(&:symlink?).map { |link| Utils::Path.resolved_path(link).to_s }
      end
      open_or_uncertain = lambda do |path|
        output, error, probe = Open3.capture3("/usr/sbin/lsof", "-nP", "-w", "-Fpn", "+D", path.to_s)
        probe.exitstatus != 1 || !output.empty? || !error.empty?
      end

      kegs.each do |path|
        revision = path.basename.to_s
        next if report["protected"].key?(revision) || (requested && !requested.include?(revision))
        keg = Keg.new(path)
        prefix = "#{path}/"
        reference = /#{Regexp.escape(path.to_s)}(?=[^a-zA-Z0-9_.-]|$)/
        if processes.match?(reference) || refs.any? { |text| text.match?(reference) } ||
           aliases.any? { |target| target == path.to_s || target.start_with?(prefix) }
          report["protected"][revision] = "referenced"
          next
        end
        linked = StringIO.new
        begin
          stdout, $stdout = $stdout, linked
          keg.unlink(dry_run: true)
        ensure
          $stdout = stdout
        end
        unless linked.string.empty? && !keg.linked? && !keg.optlinked?
          report["protected"][revision] = "linked"
          next
        end
        if open_or_uncertain.call(path)
          report["protected"][revision] = "open-or-uncertain"
          next
        end
        info = path.stat
        fingerprint = [info.dev, info.ino, Digest::SHA256.file(path/"INSTALL_RECEIPT.json").hexdigest].join(":")
        since = idle_since(options.fetch("previous"), revision, fingerprint, now)
        report["idle"][revision] = { "since" => since, "fingerprint" => fingerprint }
        next unless requested || now - since >= 7 * 86_400

        bytes = 0
        Find.find(path.to_s) do |entry|
          stat = File.lstat(entry)
          raise "unsafe-keg-tree" unless stat.dev == info.dev && stat.uid == Process.uid
          bytes += stat.blocks * 512 if stat.file? && stat.nlink == 1
        end
        if !options["dry_run"] && open_or_uncertain.call(path)
          report["protected"][revision] = "open-or-uncertain"
          report["idle"].delete(revision)
          next
        end
        report["eligible"] << revision
        next if options["dry_run"]
        raise "not-current" unless opt.realpath == authoritative && rollback.directory?
        keg.uninstall(raise_failures: true)
        raise "uninstall-incomplete" if path.exist?
        report["removed"] << revision
        report["allocated_bytes_removed"] += bytes
        report["idle"].delete(revision)
      end
      report["missing"] = requested - kegs.map { |p| p.basename.to_s } if requested
    end
  rescue OperationInProgressError
    report["status"] = "deferred"
    report["reason"] = "homebrew-lock-held"
  rescue StandardError => error
    report["status"] = "error"
    report["reason"] = error.instance_of?(RuntimeError) && error.message.match?(/\A[a-z-]+\z/) ? error.message : error.class.name
  end
  puts JSON.generate(report)
end
