#!/bin/bash
# Controlled activation of the ClaudeCode BEST candidate in the REAL profile.
#   backup   copy the profile, the launcher and ~/.zprofile (read-only on the profile)
#   verify   compare the backup with the live profile (dry run, changes nothing)
#   restore  put everything back, removing what the candidate added (quit every session first);
#            what it replaces is kept in <backup>/replaced-<time>
# Activation itself is not done here: run `bin/claudecode best setup` from this checkout after `backup`.
set -euo pipefail
profile="$HOME/.config/claudecode/best"
dest="${CLAUDECODE_BACKUP_DIR:-$HOME/.config/claudecode/best-backup}"
exclude=(--exclude=/projects --exclude=/cache --exclude=/file-history --exclude=/paste-cache
  --exclude=/telemetry --exclude=/session-env --exclude=/sessions --exclude=/shell-snapshots
  --exclude=/history.jsonl --exclude=/backups)
zprofile="${ZDOTDIR:-$HOME}/.zprofile"
side=("$HOME/.local/bin/claudecode" "$zprofile")

case "${1:-}" in
  backup)
    [[ ! -e $dest/profile ]] || { echo "A backup already exists in $dest; move it first." >&2; exit 1; }
    umask 077
    mkdir -p "$dest/profile" "$dest/side"
    rsync -a "${exclude[@]}" "$profile/" "$dest/profile/"
    for file in "${side[@]}"; do [[ ! -e $file ]] || cp -p "$file" "$dest/side/$(basename "$file")"; done
    git -C "$(dirname "$0")/.." rev-parse HEAD >"$dest/candidate-revision" 2>/dev/null || true
    echo "Backup in $dest" ;;
  verify)
    [[ -d $dest/profile ]] || { echo "No backup in $dest." >&2; exit 1; }
    rsync -anc --delete "${exclude[@]}" "$dest/profile/" "$profile/" --itemize-changes | grep -v '/$' || echo 'Profile identical to the backup.' ;;
  restore)
    [[ -d $dest/profile ]] || { echo "No backup in $dest." >&2; exit 1; }
    pgrep -f 'claude.*(--settings|CLAUDE_CONFIG_DIR).*claudecode/best' >/dev/null 2>&1 &&
      { echo 'A BEST session seems to be running; quit it first.' >&2; exit 1; }
    # Whatever the restore replaces or removes is kept, so nothing written since the backup is lost.
    saved="$dest/replaced-$(date +%Y%m%d%H%M%S)"
    rsync -ac --delete --backup --backup-dir="$saved" "${exclude[@]}" "$dest/profile/" "$profile/"
    for file in "${side[@]}"; do [[ ! -e $file ]] || { mkdir -p "$saved/side"; cp -p "$file" "$saved/side/$(basename "$file")"; }; done
    for file in "${side[@]}"; do
      if [[ -e $dest/side/$(basename "$file") ]]; then cp -p "$dest/side/$(basename "$file")" "$file"; else rm -f "$file"; fi
    done
    echo "Restored from $dest. Replaced files are in $saved. Sessions and projects were never touched." ;;
  *) echo 'Usage: claudecode-controlled-install.sh backup|verify|restore' >&2; exit 2 ;;
esac
