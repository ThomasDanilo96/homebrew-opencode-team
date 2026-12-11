#!/usr/bin/env python3
"""Non-deleting profile maintenance. Dry-run permits only lock/state metadata.

Session reports are advisory, never deletion eligibility. SQLite logical pages
are not disk bytes: WAL, filesystem allocation and open readers differ.
"""

import argparse
import codecs
import contextlib
import errno
import fcntl
import gzip
import hashlib
import json
import math
import os
import pwd
import re
import shutil
import signal
import sqlite3
import stat
import subprocess
import sys
import tempfile
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path

PROFILES = ("best", "free")
SNAPSHOTS = "snapshots-v1"
SNAPSHOT_NAME = r"[0-9]{20}-[a-f0-9]{32}"
AGE_MS = 90 * 86400 * 1000
SNAPSHOT_BUDGET = 600


def reason_label(error):
    """Controlled reason tag; never leak arbitrary exception strings."""
    if len(error.args) == 1 and error.args[0] in (
            "backup-deadline", "checksum-deadline", "logical-checksum-deadline",
            "snapshot-publish-deadline", "snapshot-retention-deadline",
            "snapshot-recovery-deadline", "snapshot-codec-deadline", "snapshot-not-standalone",
            "integrity-check-failed", "invalid-manifest", "checksum-mismatch",
            "profile-mismatch", "rowid-fully-shadowed", "insufficient-space",
            "symlink", "not-directory", "not-safe-regular-file", "not-owned",
            "not-private", "writable-by-others", "unknown-profile",
            "not-retired-snapshot", "unexpected-snapshot-files"):
        return error.args[0]
    name = type(error).__name__
    if isinstance(error, TimeoutError):
        return "deadline"
    if isinstance(error, sqlite3.Error):
        code = getattr(error, "sqlite_errorcode", None)
        if code is not None:
            # Extended codes retain the primary code in the low byte; Python
            # 3.9 has neither these exception attributes nor SQLITE_* constants.
            return {5: "busy", 6: "busy", 9: "deadline", 10: "io-error",
                    13: "insufficient-space"}.get(code & 255, "database")
        message = str(error)
        if message in ("database is locked", "database table is locked",
                       "database schema is locked", "database is busy") or message.startswith(
                           ("database table is locked: ", "database schema is locked: ")):
            return "busy"
        if message == "interrupted":
            return "deadline"
        return "database"
    if isinstance(error, OSError):
        if error.errno == errno.ENOSPC:
            return "insufficient-space"
        if error.errno == errno.EIO:
            return "io-error"
        return "os-error"
    if isinstance(error, ValueError):
        return "invalid"
    return name


def safe_path(path, directory=False, private=False):
    """Reject links throughout the path; protected leaves must be user-owned."""
    path = Path(os.path.abspath(path))
    for entry in reversed((path, *path.parents)):
        try:
            info = entry.lstat()
        except FileNotFoundError:
            continue
        if stat.S_ISLNK(info.st_mode):
            raise ValueError("symlink")
        is_directory = entry != path or directory
        if is_directory:
            if not stat.S_ISDIR(info.st_mode):
                raise ValueError("not-directory")
        elif not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
            raise ValueError("not-safe-regular-file")
        if entry == path:
            if info.st_uid != os.getuid():
                raise ValueError("not-owned")
            if private and info.st_mode & 0o077:
                raise ValueError("not-private")
            if info.st_mode & 0o022:
                raise ValueError("writable-by-others")
    return path


def private_directory(path):
    path = safe_path(path, directory=True, private=True)
    # mkdir(parents=True) ignores mode for intermediate directories.
    missing = []
    current = path
    while not current.exists():
        missing.append(current)
        current = current.parent
    for entry in reversed(missing):
        entry.mkdir(mode=0o700)
    return safe_path(path, directory=True, private=True)


@contextlib.contextmanager
def locked(state):
    state = safe_path(state, directory=True)
    if not state.exists():
        state = private_directory(state)
    path = safe_path(state / "maintenance.lock", private=True)
    fd = os.open(path, os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
    try:
        info = os.fstat(fd)
        if (not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid()
                or info.st_nlink != 1 or info.st_mode & 0o077):
            raise ValueError("unsafe-lock")
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield fd
    finally:
        # Never truncate or unlink: waiters must observe the same inode.
        os.close(fd)


def database_path(path):
    path = safe_path(path)
    for suffix in ("-wal", "-shm", "-journal"):
        safe_path(Path(str(path) + suffix))
    return path


@contextlib.contextmanager
def connect(path, mode="ro", immutable=False):
    path = database_path(path)
    uri = path.as_uri() + "?mode=" + mode
    if immutable:
        # Dry-run preflights WAL first. This also prevents SHM writes if journal
        # mode changes between preflight and opening this advisory reader.
        uri += "&immutable=1"
    connection = sqlite3.connect(uri,
                                 uri=True, timeout=0, isolation_level=None)
    try:
        yield connection
    finally:
        try:
            if connection.in_transaction:
                connection.rollback()
        finally:
            connection.close()


def columns(connection, table):
    # All identifiers are constants supplied by this module.
    return {row[1] for row in connection.execute(f'PRAGMA table_info("{table}")')}


def dry_run_wal(path):
    """Even mode=ro changes WAL read marks in -shm; defer rather than write."""
    with path.open("rb") as source:
        header = source.read(20)
    return header[18:20] == b"\x02\x02" or Path(str(path) + "-wal").exists()


def session_report(path, dry_run=False):
    path = database_path(path)
    if not path.exists():
        return {"status": "missing"}
    if dry_run and dry_run_wal(path):
        return {"status": "deferred-wal-read-only"}
    with connect(path, immutable=dry_run) as connection:
        connection.execute("BEGIN")
        required = ("id", "parent_id", "fork_session_id", "time_created", "time_updated", "time_idle",
                    "time_viewed", "time_archived", "idle_outcome", "time_suspended",
                    "time_compacting", "resume_attempts")
        available = columns(connection, "session_v2")
        if not set(required) <= available:
            raise ValueError("unknown-session-schema")
        selected = (*required, *(("pinned",) if "pinned" in available else ()))
        rows = [dict(zip(selected, row)) for row in connection.execute(
            "SELECT " + ",".join(selected) + " FROM session_v2")]
        parents = {row["id"]: row["id"] for row in rows}

        def root(key):
            while parents[key] != key:
                parents[key] = parents[parents[key]]
                key = parents[key]
            return key

        protected = set()
        cutoff = int(time.time() * 1000) - AGE_MS
        times = ("time_created", "time_updated", "time_idle", "time_viewed", "time_archived")
        for row in rows:
            key = row["id"]
            if not isinstance(key, str):
                raise ValueError("unknown-session-id")
            timestamps = [row[name] for name in times]
            if (any(not isinstance(value, (int, float)) or value <= 0 or value >= cutoff
                    for value in timestamps)
                    or row["idle_outcome"] not in ("succeeded", "failed", "interrupted")
                    or row["time_suspended"] is not None
                    or row.get("pinned", 0) != 0
                    or row["time_compacting"] is not None
                    or row["resume_attempts"] != 0):
                protected.add(key)
            for dependency in (row["parent_id"], row.get("fork_session_id")):
                if dependency is not None:
                    if dependency not in parents:
                        protected.add(key)
                    else:
                        parents[root(key)] = root(dependency)
        tables = {row[0] for row in connection.execute(
            "SELECT name FROM sqlite_schema WHERE type='table'")}
        # OpenCode migration 20261025154125 removes session_pending.
        if "session_inbox" not in tables:
            raise ValueError("missing-activity-schema")
        for table in ("session_inbox", "session_pending", "session_execution_claim", "session_use"):
            if table not in tables:
                continue
            if "session_id" not in columns(connection, table):
                raise ValueError("unknown-activity-schema")
            for (key,) in connection.execute(f'SELECT session_id FROM "{table}"'):
                if key not in parents:
                    raise ValueError("unknown-activity-reference")
                protected.add(key)
        families = {root(key) for key in protected}
        count = sum(root(key) in families for key in parents)
        return {"status": "advisory-only", "total": len(rows), "protected": count,
                "potential_review": len(rows) - count}


def quick_check(connection):
    if connection.execute("PRAGMA quick_check").fetchall() != [("ok",)]:
        raise ValueError("integrity-check-failed")


def checksum(path, deadline=None):
    digest = hashlib.sha256()
    with safe_path(path, private=True).open("rb") as source:
        for block in iter(lambda: source.read(1024 * 1024), b""):
            if deadline is not None and time.monotonic() >= deadline:
                raise TimeoutError("checksum-deadline")
            digest.update(block)
    return digest.hexdigest()


def logical_checksum(connection, deadline=None):
    """Hash typed rows losslessly, including NUL text, BLOBs and row identity."""
    digest = hashlib.sha256()
    schema = connection.execute(
        "SELECT type,name,tbl_name,sql FROM sqlite_schema ORDER BY type,name").fetchall()
    digest.update(repr(schema).encode("utf-8"))
    for kind, name, _, _ in schema:
        if kind != "table":
            continue
        quoted = '"' + name.replace('"', '""') + '"'
        cols = {row[1].lower() for row in connection.execute(f"PRAGMA table_info({quoted})")}
        # rowid aliases can be shadowed by actual columns; pick one that isn't.
        rowid_alias = None
        for candidate in ("rowid", "_rowid_", "oid"):
            if candidate not in cols:
                rowid_alias = candidate
                break
        # index_info accepts a WITHOUT ROWID table name and returns its PK.
        without_rowid = connection.execute(f"PRAGMA index_info({quoted})").fetchone() is not None
        if rowid_alias is None and not without_rowid:
            raise ValueError("rowid-fully-shadowed")
        selected = "*" if without_rowid else f"{rowid_alias},*"
        rows = connection.execute(f"SELECT {selected} FROM " + quoted)
        hashes = []
        for row in rows:
            if deadline is not None and time.monotonic() >= deadline:
                raise TimeoutError("logical-checksum-deadline")
            # Preserve rc2's exact tuple repr without allocating a second full
            # BLOB representation. bytes repr selects double quotes only when
            # single quotes occur and double quotes do not.
            row_digest = hashlib.sha256(b"(")
            for index, value in enumerate(row):
                if index:
                    row_digest.update(b", ")
                if isinstance(value, bytes):
                    escaped = codecs.escape_encode(value)[0]
                    if b"'" in value and b'"' not in value:
                        row_digest.update(b'b"')
                        row_digest.update(escaped.replace(b"\\'", b"'"))
                        row_digest.update(b'"')
                    else:
                        row_digest.update(b"b'")
                        row_digest.update(escaped)
                        row_digest.update(b"'")
                    del escaped
                else:
                    row_digest.update(repr(value).encode("utf-8"))
            row_digest.update(b",)" if len(row) == 1 else b")")
            hashes.append(row_digest.digest())
        digest.update(name.encode("utf-8") + b"\0")
        for value in sorted(hashes):
            digest.update(value)
    return digest.hexdigest()


def check_gzip(path, expected, deadline, output=None):
    digest = hashlib.sha256()
    remaining = shutil.disk_usage(output.parent).free - 1024 * 1024 if output else 0
    with gzip.open(safe_path(path, private=True), "rb") as source, contextlib.ExitStack() as stack:
        target = stack.enter_context(os.fdopen(os.open(
            output, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb")) if output else None
        for block in iter(lambda: source.read(1024 * 1024), b""):
            if deadline is not None and time.monotonic() >= deadline:
                raise TimeoutError("checksum-deadline")
            digest.update(block)
            if target:
                remaining -= len(block)
                if remaining < 0:
                    raise OSError("insufficient-space")
                target.write(block)
        if digest.hexdigest() != expected:
            raise ValueError("checksum-mismatch")
        if target:
            target.flush()
            os.fsync(target.fileno())


def check_snapshot_sqlite(database, deadline):
    with connect(database, immutable=True) as connection:
        if deadline is not None:
            connection.set_progress_handler(lambda: int(time.monotonic() >= deadline), 100)
        quick_check(connection)


def verify_snapshot(directory, deadline=None):
    directory = safe_path(directory, directory=True, private=True)
    manifest_path = safe_path(directory / "manifest.json", private=True)
    if manifest_path.stat().st_size > 4096:
        raise ValueError("invalid-manifest")
    manifest = json.loads(manifest_path.read_text())
    if (manifest.get("format") != SNAPSHOTS or manifest.get("profile") not in PROFILES
            or any(not re.fullmatch(r"[a-f0-9]{64}", manifest.get(key, ""))
                   for key in ("sha256", "logical_sha256"))):
        raise ValueError("invalid-manifest")
    database = safe_path(directory / "database.db", private=True)
    compressed = safe_path(directory / "database.db.gz", private=True)
    if any((directory / (database.name + suffix)).exists()
           or (directory / (database.name + suffix)).is_symlink()
           for suffix in ("-wal", "-shm", "-journal")):
        raise ValueError("snapshot-not-standalone")
    if database.exists() or not compressed.exists():
        if checksum(database, deadline) != manifest["sha256"]:
            raise ValueError("checksum-mismatch")
        check_snapshot_sqlite(database, deadline)
    if compressed.exists():
        # A gzip payload is published only after a byte-identical SQLite
        # restore passed quick_check. Revalidate every decoded byte on read.
        check_gzip(compressed, manifest["sha256"], deadline)
    return manifest


def sync_directory(directory, private=True):
    fd = os.open(safe_path(directory, directory=True, private=private),
                 os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def remove_retired_snapshot(directory):
    """A durable retirement rename is the receipt for retrying partial removal."""
    directory = safe_path(directory, directory=True, private=True)
    if not re.fullmatch(r"\.retired-" + SNAPSHOT_NAME, directory.name):
        raise ValueError("not-retired-snapshot")
    children = list(directory.iterdir())
    if not {child.name for child in children} <= {"database.db", "database.db.gz", "manifest.json"}:
        raise ValueError("unexpected-snapshot-files")
    for child in children:
        safe_path(child, private=True)
    sync_directory(directory.parent)
    for child in children:
        child.unlink()
    sync_directory(directory)
    directory.rmdir()
    sync_directory(directory.parent)


def remove_pending_snapshot(directory):
    """Return logical bytes removed, or None for an unrecognized staging tree."""
    try:
        directory = safe_path(directory, directory=True, private=True)
        children = list(directory.iterdir())
        if not {child.name for child in children} <= {
            "database.db", "database.db.gz", "database.db-journal", "database.db-wal",
            "database.db-shm", "manifest.json",
        }:
            return None
        size = sum(safe_path(child, private=True).stat().st_size for child in children)
    except ValueError:
        return None
    for child in children:
        child.unlink()
    directory.rmdir()
    return size


def repack_snapshot(directory, encoding, deadline, verified=None):
    """Commit a verified replacement before unlinking the previous representation."""
    manifest = verified if verified is not None else verify_snapshot(directory, deadline)
    raw = safe_path(directory / "database.db", private=True)
    compressed = safe_path(directory / "database.db.gz", private=True)
    keep, remove = (compressed, raw) if encoding == "gzip" else (raw, compressed)
    if not remove.exists():
        return 0
    before = remove.stat().st_blocks * 512
    stage = directory.parent / (".pending-" + uuid.uuid4().hex)
    stage.mkdir(mode=0o700)
    try:
        if not keep.exists():
            candidate = stage / keep.name
            restored = stage / raw.name
            if encoding == "gzip":
                fd = os.open(candidate, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
                with raw.open("rb") as source, os.fdopen(fd, "wb") as target:
                    with gzip.GzipFile(filename="", fileobj=target, mode="wb", compresslevel=1, mtime=0) as writer:
                        for block in iter(lambda: source.read(1024 * 1024), b""):
                            if time.monotonic() >= deadline:
                                raise TimeoutError("snapshot-codec-deadline")
                            writer.write(block)
                    target.flush()
                    os.fsync(target.fileno())
                if candidate.stat().st_blocks * 512 >= before:
                    return 0
            check_gzip(candidate if encoding == "gzip" else compressed, manifest["sha256"], deadline, restored)
            check_snapshot_sqlite(restored, deadline)
            candidate.rename(keep)
            before -= keep.stat().st_blocks * 512
        # If interrupted before the unlink, next time both payloads must
        # independently match the same manifest before either can be removed.
        sync_directory(directory)
        remove.unlink()
        sync_directory(directory)
        return before
    finally:
        remove_pending_snapshot(stage)


def snapshot(path, state, profile, budget=30, compress=False):
    started = time.monotonic()
    deadline = started + budget
    published = False
    phase = "verify"
    timing: dict[str, float] = {}
    t0 = started
    temporary = None
    primary_error = None
    try:
        path = database_path(path)
        if not path.exists():
            return {"status": "missing"}
        if profile not in PROFILES:
            raise ValueError("unknown-profile")
        state = safe_path(state, directory=True)
        snapshots = private_directory(state / SNAPSHOTS)
        directory = private_directory(snapshots / profile)
        existing = []
        abandoned = []
        ignored = 0
        # Only directories named by this implementation and with verified receipts.
        for entry in directory.iterdir():
            if re.fullmatch(r"\.retired-" + SNAPSHOT_NAME, entry.name):
                phase = "retired-recovery"
                verify_started = t0
                t0 = time.monotonic()
                if t0 >= deadline:
                    raise TimeoutError("snapshot-recovery-deadline")
                remove_retired_snapshot(entry)
                timing["retired_recovery_ms"] = timing.get("retired_recovery_ms", 0) + round(
                    (time.monotonic() - t0) * 1000, 3)
                t0 = verify_started
                phase = "verify"
                continue
            if re.fullmatch(r"\.pending-[a-f0-9]{32}", entry.name):
                abandoned.append(entry)
                continue
            if not re.fullmatch(SNAPSHOT_NAME, entry.name):
                ignored += 1
                continue
            manifest = verify_snapshot(entry, deadline)
            if manifest["profile"] != profile:
                raise ValueError("profile-mismatch")
            existing.append((entry, manifest))
        timing["verify_existing_ms"] = round((time.monotonic() - t0) * 1000, 3)
        # The maintenance lock excludes other writers. Preserve staging if no
        # verified published backup exists, or if its contents are unexpected.
        phase = "pending-recovery"
        t0 = time.monotonic()
        pending_reclaimed = 0
        for entry in abandoned:
            if time.monotonic() >= deadline:
                raise TimeoutError("snapshot-recovery-deadline")
            removed = remove_pending_snapshot(entry) if existing else None
            if removed is None:
                ignored += 1
            else:
                pending_reclaimed += removed
        if abandoned and existing:
            sync_directory(directory)
        pending = directory / (".pending-" + uuid.uuid4().hex)
        pending.mkdir(mode=0o700)
        temporary = pending
        database = temporary / "database.db"
        phase = "backup"
        t0 = time.monotonic()
        with connect(path) as source:
            # Pin the WAL read view so concurrent commits cannot restart every
            # backup step indefinitely; this transaction is read-only.
            source.execute("BEGIN")
            size = source.execute("PRAGMA page_count").fetchone()[0]
            size *= source.execute("PRAGMA page_size").fetchone()[0]
            if shutil.disk_usage(directory).free < size + 1024 * 1024:
                raise OSError("insufficient-space")
            fd = os.open(database, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            os.close(fd)

            def progress(status, remaining, total):
                if time.monotonic() >= deadline:
                    raise TimeoutError("backup-deadline")

            with contextlib.closing(sqlite3.connect(database)) as target:
                source.backup(target, pages=128, progress=progress, sleep=0.01)
                source.rollback()
                # Backup inherits WAL mode; published snapshots are standalone.
                target.execute("PRAGMA journal_mode=DELETE").fetchall()
                target.set_progress_handler(lambda: int(time.monotonic() >= deadline), 100)
                timing["backup_ms"] = round((time.monotonic() - t0) * 1000, 3)
                phase = "integrity"
                t0 = time.monotonic()
                quick_check(target)
                timing["integrity_ms"] = round((time.monotonic() - t0) * 1000, 3)
                phase = "logical"
                t0 = time.monotonic()
                logical = logical_checksum(target, deadline)
        timing["logical_ms"] = round((time.monotonic() - t0) * 1000, 3)
        # Some SQLite builds leave an orphaned SHM after leaving WAL mode.
        # This is our unpublished target, closed and confirmed in DELETE mode.
        shm = safe_path(Path(str(database) + "-shm"), private=True)
        if shm.exists():
            shm.unlink()
        phase = "checksum"
        t0 = time.monotonic()
        digest_size = database.stat().st_size
        digest = checksum(database, deadline)
        timing["checksum_ms"] = round((time.monotonic() - t0) * 1000, 3)
        report = {"status": "unchanged", "ignored_artifacts": ignored, "retired_bytes": 0,
                  "pending_reclaimed_bytes": pending_reclaimed}
        survivors = sorted(existing, key=lambda item: item[0].name)[-3:]
        if not any(manifest["logical_sha256"] == logical for _, manifest in survivors):
            phase = "publish"
            t0 = time.monotonic()
            if time.monotonic() >= deadline:
                raise TimeoutError("snapshot-publish-deadline")
            manifest = {"format": SNAPSHOTS, "profile": profile, "sha256": digest,
                        "logical_sha256": logical}
            receipt = temporary / "manifest.json"
            fd = os.open(receipt, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            with os.fdopen(fd, "w") as output:
                json.dump(manifest, output)
                output.flush()
                os.fsync(output.fileno())
            with database.open("rb") as output:
                os.fsync(output.fileno())
            # Keep taking verified raw backups when there is too little space
            # for both the gzip candidate and its independent SQLite restore.
            if compress and shutil.disk_usage(directory).free >= 2 * digest_size + 1024 * 1024:
                phase = "codec"
                repack_snapshot(temporary, "gzip", deadline, verified=manifest)
                phase = "publish"
            sync_directory(temporary)
            final = directory / (f"{time.time_ns():020d}-" + uuid.uuid4().hex)
            temporary.rename(final)
            existing.append((final, manifest))
            published = True
            report.update(status="created", snapshot_bytes=digest_size,
                          snapshot_stored_bytes=sum(file_bytes(final / name)
                                                    for name in ("database.db", "database.db.gz")))
            timing["publish_ms"] = round((time.monotonic() - t0) * 1000, 3)
        phase = "retention"
        t0 = time.monotonic()
        sync_directory(directory)
        # Reuse this locked run's verification, including on an unchanged retry.
        # Retire atomically before unlinking, so partial removal cannot masquerade
        # as a damaged published snapshot and block all future backups.
        for entry, _ in sorted(existing, key=lambda item: item[0].name)[:-3]:
            if time.monotonic() >= deadline:
                raise TimeoutError("snapshot-retention-deadline")
            safe_path(entry, directory=True, private=True)
            retired = entry.with_name(".retired-" + entry.name)
            size = sum(file_bytes(entry / name) for name in ("database.db", "database.db.gz"))
            entry.rename(retired)
            remove_retired_snapshot(retired)
            report["retired_bytes"] += size
        timing["retention_ms"] = round((time.monotonic() - t0) * 1000, 3)
        report["timing_ms"] = timing
        return report
    except Exception as error:
        primary_error = error
        timing[("verify_existing" if phase == "verify" else phase.replace("-", "_")) + "_ms"] = round(
            (time.monotonic() - t0) * 1000, 3)
        error.__dict__.update(phase=phase, published=published,
                              snapshot_reason=reason_label(error), timing_ms=timing)
        raise
    finally:
        # Cleanup is restricted to this call's unpublished, exclusive artifacts.
        cleanup_started = time.monotonic()
        try:
            if temporary is not None and temporary.exists():
                if remove_pending_snapshot(temporary) is None:
                    raise ValueError("unexpected-snapshot-files")
        except Exception as error:
            timing["cleanup_ms"] = round((time.monotonic() - cleanup_started) * 1000, 3)
            if primary_error is not None:
                primary_error.__dict__.update(cleanup_error_type=type(error).__name__,
                                              cleanup_reason=reason_label(error))
            else:
                error.__dict__.update(phase="cleanup", published=published,
                                      snapshot_reason=reason_label(error), timing_ms=timing)
                raise


def file_bytes(path):
    path = safe_path(path)
    return path.stat().st_size if path.exists() else 0


RECLAIM_SECONDS = 0.25
CHECKPOINT_RESERVE_SECONDS = 0.05


def reclaim(path, dry_run=False):
    path = database_path(path)
    if not path.exists():
        return {"status": "missing"}
    if dry_run and dry_run_wal(path):
        return {"status": "deferred-wal-read-only", "committed_pages": 0,
                "file_bytes_before": file_bytes(path),
                "wal_bytes_before": file_bytes(Path(str(path) + "-wal"))}
    committed_pages = 0
    deadline = time.monotonic() + RECLAIM_SECONDS
    result: dict[str, object] = {"file_bytes_before": file_bytes(path),
                               "wal_bytes_before": file_bytes(Path(str(path) + "-wal"))}
    try:
        with connect(path, "ro" if dry_run else "rw", immutable=dry_run) as connection:
            result["page_size"] = connection.execute("PRAGMA page_size").fetchone()[0]
            result["freelist_before"] = connection.execute("PRAGMA freelist_count").fetchone()[0]
            auto = connection.execute("PRAGMA auto_vacuum").fetchone()[0]
            result["status"] = "dry-run" if dry_run else "not-configured" if auto != 2 else "ok"
            if not dry_run and auto == 2:
                vacuum_deadline = deadline
                if connection.execute("PRAGMA journal_mode").fetchone()[0] == "wal":
                    # Do not let a maintenance commit also run an implicit
                    # checkpoint. This setting is local to this connection.
                    connection.execute("PRAGMA wal_autocheckpoint=0")
                    vacuum_deadline -= CHECKPOINT_RESERVE_SECONDS
                connection.set_progress_handler(lambda: int(time.monotonic() >= vacuum_deadline), 100)
                interrupted = False
                try:
                    while committed_pages < 16384 and time.monotonic() < vacuum_deadline:
                        # In rollback mode, acquire the commit lock before doing work;
                        # otherwise a reader can force rollback after vacuuming pages.
                        connection.execute("BEGIN EXCLUSIVE")
                        before = connection.execute("PRAGMA freelist_count").fetchone()[0]
                        if before == 0:
                            connection.rollback()
                            break
                        pages = min(64, 16384 - committed_pages)
                        connection.execute(f"PRAGMA incremental_vacuum({pages})").fetchall()
                        after = connection.execute("PRAGMA freelist_count").fetchone()[0]
                        connection.commit()
                        committed_pages += max(0, before - after)
                        if before == after:
                            break
                        time.sleep(0.001)
                except sqlite3.OperationalError as error:
                    if reason_label(error) != "deadline":
                        raise
                    interrupted = True
                finally:
                    connection.set_progress_handler(None, 0)
                # Release any interrupted transaction before PASSIVE.
                if interrupted:
                    connection.rollback()
                if interrupted or time.monotonic() >= vacuum_deadline:
                    result["status"] = "deferred"
                    result["reason"] = "deadline"
                    result["vacuum_stop"] = "sqlite-interrupted" if interrupted else "time-slice"
            result["freelist_after"] = connection.execute("PRAGMA freelist_count").fetchone()[0]
            if not dry_run:
                # PASSIVE never waits for readers/writers or truncates WAL. Defer a
                # large checkpoint rather than let it exceed this run's page budget.
                wal = file_bytes(Path(str(path) + "-wal"))
                page_size = connection.execute("PRAGMA page_size").fetchone()[0]
                if time.monotonic() >= deadline:
                    result["checkpoint_status"] = "deferred"
                    result["checkpoint_reason"] = "deadline"
                elif wal > 32 + 16384 * (page_size + 24):
                    result["checkpoint_status"] = "deferred"
                    result["checkpoint_reason"] = "page-budget"
                else:
                    result["checkpoint"] = list(connection.execute(
                        "PRAGMA wal_checkpoint(PASSIVE)").fetchone())
    except sqlite3.OperationalError as error:
        reason = reason_label(error)
        if reason not in ("busy", "deadline"):
            raise
        result["status"] = "deferred"
        result["reason"] = reason
    result["file_bytes_after"] = file_bytes(path)
    result["wal_bytes_after"] = file_bytes(Path(str(path) + "-wal"))
    result["committed_pages"] = committed_pages
    return result


def run_command(args, timeout, *, pass_fds=()):
    # Allowlist rather than attempting to enumerate every credential variable.
    environment = {key: os.environ[key] for key in
                   ("HOME", "PATH", "TMPDIR", "OPENCODE_TEAM_HOME") if key in os.environ}
    environment.update(HOMEBREW_NO_AUTO_UPDATE="1", HOMEBREW_NO_ANALYTICS="1",
                       HOMEBREW_NO_ENV_HINTS="1")
    process = subprocess.Popen(args, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                               text=True, env=environment, start_new_session=True, pass_fds=pass_fds)
    try:
        output, _ = process.communicate(timeout=timeout)
    except subprocess.TimeoutExpired:
        try:
            os.killpg(process.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        process.communicate()
        raise
    if process.returncode:
        raise subprocess.CalledProcessError(process.returncode, args)
    return output


RECEIPT_TEMP_PREFIX = ".maintenance-receipt-"
BUILD_SCRATCH = "build-scratch"
TEMP_RETENTION_DAYS = 7


def maintenance_locations():
    home = Path(os.environ["HOME"])
    team = os.environ.get("OPENCODE_TEAM_HOME")
    data = Path(team) / "data" if team else home / ".local/share/opencode-team"
    state = Path(team) / "state" if team else home / ".local/state/opencode-team"
    return data, state / "maintenance"


def build_has_references(path):
    lsof = shutil.which("lsof")
    if not lsof:
        return True
    try:
        result = subprocess.run([lsof, "-nP", "-w", "-Fpn", "+D", str(path)],
                                capture_output=True, timeout=6)
    except (OSError, subprocess.SubprocessError):
        return True
    if result.stderr or result.returncode not in (0, 1):
        return True
    if not result.stdout:
        return result.returncode != 1
    # This probe runs under the workspace lease. Its own lock descriptor is
    # not a consumer; a different PID or any other open path still protects it.
    fields = [line for line in result.stdout.splitlines() if not re.fullmatch(rb"f[0-9]+", line)]
    return fields != [f"p{os.getpid()}".encode(), b"n" + os.fsencode(path / "maintenance.lock")]


def build_allocated_bytes(path, deadline=None):
    """Reject foreign/mounted directories; count only unshared regular files."""
    device = path.stat().st_dev
    allocated = 0
    pending = [path]
    while pending:
        if deadline is not None and time.monotonic() >= deadline:
            raise TimeoutError("scratch-scan-deadline")
        entry = pending.pop()
        info = entry.lstat()
        if info.st_dev != device or info.st_uid != os.getuid():
            raise ValueError("foreign-build-scratch")
        if stat.S_ISDIR(info.st_mode):
            pending.extend(entry.iterdir())
        elif stat.S_ISREG(info.st_mode) and info.st_nlink == 1:
            allocated += info.st_blocks * 512
    return allocated


def run_in_build_scratch(command):
    _, state = maintenance_locations()
    root = private_directory(state / BUILD_SCRATCH)
    ready = root / uuid.uuid4().hex
    scratch = ready.with_name(".init-" + ready.name)
    scratch.mkdir(mode=0o700)
    try:
        with locked(scratch) as fd:
            scratch.rename(ready)
            scratch = ready
            # The inherited lease survives the Python launcher if abruptly killed.
            return subprocess.run([*command, str(scratch)], pass_fds=(fd,)).returncode
    finally:
        try:
            with locked(scratch):
                build_allocated_bytes(scratch)
                shutil.rmtree(scratch)
        except (OSError, ValueError):
            # A surviving child or failed cleanup is left for nightly retention.
            print("Build scratch retained for maintenance.", file=sys.stderr)


def retire_build_scratch(state, dry_run, now=None):
    root = safe_path(state / BUILD_SCRATCH, directory=True, private=True)
    now = int(time.time()) if now is None else now
    result = {"eligible": 0, "removed": 0, "allocated_bytes_removed": 0}
    if not root.exists():
        return result
    deadline = time.monotonic() + 30
    for scratch in root.iterdir():
        if time.monotonic() >= deadline:
            break
        if not re.fullmatch(r"[a-f0-9]{32}", scratch.name):
            continue
        try:
            safe_path(scratch, directory=True, private=True)
            if not safe_path(scratch / "maintenance.lock", private=True).is_file():
                continue
            with locked(scratch):
                marker = safe_path(scratch / "idle-since", private=True)
                if build_has_references(scratch):
                    if not dry_run and marker.exists():
                        marker.unlink()
                    continue
                if not marker.exists():
                    if not dry_run:
                        fd = os.open(marker, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
                        with os.fdopen(fd, "w") as stream:
                            stream.write(str(now))
                    continue
                if marker.stat().st_size > 20 or not 0 < int(marker.read_text()) <= now - TEMP_RETENTION_DAYS * 86400:
                    continue
                allocated = build_allocated_bytes(scratch, deadline)
                if not dry_run and build_has_references(scratch):
                    marker.unlink()
                    continue
                result["eligible"] += 1
                if not dry_run:
                    shutil.rmtree(scratch)
                    result["removed"] += 1
                    result["allocated_bytes_removed"] += allocated
        except TimeoutError:
            break
        except (BlockingIOError, ValueError, FileNotFoundError):
            continue
    return result


def uv_cache_path(data):
    return data / "dependencies/uv-cache"


def space_sample(data, state):
    """Count regular files in maintenance scope; never follow links."""
    seen = set()
    allocated = 0
    try:
        directories = [state / SNAPSHOTS, state / "logs", uv_cache_path(data)]
        files = [state / "last-scheduled.json", state / "last-manual.json", state / "rollback-keg.tar.gz",
                 *state.glob(RECEIPT_TEMP_PREFIX + "*")]
        for profile in PROFILES:
            db = data / profile / "data/opencode/opencode.db"
            files.extend(Path(str(db) + suffix) for suffix in ("", "-wal", "-shm", "-journal"))
            directories.append(state.parent / profile / "serena/logs")
        pending = [safe_path(path, directory=True) for path in directories]
        pending.extend(safe_path(path) for path in files)
        while pending:
            path = pending.pop()
            try:
                info = path.lstat()
            except FileNotFoundError:
                continue
            if stat.S_ISDIR(info.st_mode):
                pending.extend(path.iterdir())
            elif stat.S_ISREG(info.st_mode):
                key = (info.st_dev, info.st_ino)
                if key not in seen:
                    seen.add(key)
                    allocated += info.st_blocks * 512
    except (OSError, ValueError):
        allocated = None
    try:
        volume = os.statvfs(state)
        available = volume.f_bavail * volume.f_frsize
    except OSError:
        available = None
    return {"allocated_bytes": allocated, "volume_available_bytes": available}


def retire_receipt_staging(state, dry_run):
    """Only callers holding the maintenance lock may retire receipt staging."""
    count = reclaimed = 0
    for path in state.iterdir():
        if not re.fullmatch(re.escape(RECEIPT_TEMP_PREFIX) + r"[a-z0-9_]{8}", path.name):
            continue
        try:
            path = safe_path(path, private=True)
            size = path.stat().st_size
        except ValueError:
            continue
        count += 1
        if not dry_run:
            path.unlink()
            reclaimed += size
        if count == 64:
            break
    if count and not dry_run:
        sync_directory(state, private=False)
    return count, reclaimed


def prune_uv_cache(data, dry_run):
    try:
        cache = safe_path(uv_cache_path(data), directory=True)
        if not safe_path(cache / "CACHEDIR.TAG").is_file():
            return "not-configured"
        # This cache is only for Team provisioning. Centralized environments
        # or a Serena installation linked back into the cache are not evictable.
        tools = safe_path(cache.parent / "serena", directory=True)
        if not safe_path(tools / "serena-agent/pyvenv.cfg").is_file() or any(
                cache.glob("environments-*")) or any(
                item.is_symlink() and item.resolve().is_relative_to(cache) for item in tools.rglob("*")):
            return "protected"
    except (OSError, RuntimeError, ValueError):
        return "protected"
    uv = shutil.which("uv")
    if not uv:
        return "unavailable"
    if dry_run:
        return "would-prune"
    try:
        # uv owns the cache locks. Do not select --ci, --force or a shared cache.
        run_command([uv, "--no-config", "--offline", "cache", "prune", "--cache-dir", str(cache)], timeout=10)
    except subprocess.TimeoutExpired:
        return "deferred"
    return "ok"


def cache_cleanup(dry_run, state=None, data=None):
    pending, receipt_bytes = retire_receipt_staging(state, dry_run) if state else (0, 0)
    summary = {"status": "dry-run" if dry_run else "ok", "receipt_staging_files": pending,
               "receipt_staging_reclaimed_bytes": receipt_bytes}
    if state:
        summary["build_scratch"] = retire_build_scratch(state, dry_run)
    if data:
        summary["uv_prune"] = prune_uv_cache(data, dry_run)
    args = ["/bin/bash", str(Path(__file__).absolute().with_name("disk-cleanup.sh")), "--team-only"]
    if dry_run:
        args.append("--dry-run")
    output = run_command(args, timeout=300)
    return {**summary,
            "candidate_bytes": sum(map(int, re.findall(r"\bcandidate_bytes=(\d+)", output))),
            "reclaimed_bytes": sum(map(int, re.findall(r"\breclaimed_bytes=(\d+)", output))),
            "log_allocated_bytes_removed": sum(map(int, re.findall(r"\ballocated_bytes_removed=(\d+)", output))),
            "skipped": sum(line.startswith("SKIP ") for line in output.splitlines())}


def save_receipt(state, origin, receipt):
    destination = safe_path(state / f"last-{origin}.json", private=True)
    fd, temporary = tempfile.mkstemp(prefix=RECEIPT_TEMP_PREFIX, dir=state)
    try:
        with os.fdopen(fd, "w") as stream:
            json.dump(receipt, stream, sort_keys=True)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary, destination)
        # Older Team installs created the owned state directory with 0755.
        # The receipt is 0600; the directory must still not be writable by others.
        sync_directory(state, private=False)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def update_check(dry_run):
    if dry_run:
        return {"status": "would-check"}
    try:
        output = run_command(["brew", "outdated", "--json=v2", "--formula"], timeout=15)
    except FileNotFoundError:
        return {"status": "unavailable"}
    data = json.loads(output)
    if not isinstance(data.get("formulae"), list):
        raise ValueError("unknown-update-response")
    outdated = sum(formula.get("name") in ("opencode", "opencode-team")
                   for formula in data["formulae"])
    return {"status": "informational", "outdated_count": outdated}


def update_enabled(state):
    marker = safe_path(state.parent / "update.json", private=True)
    if not marker.exists():
        return False
    if marker.stat().st_size <= 1024:
        preference = json.loads(marker.read_text())
        if isinstance(preference, dict) and type(preference.get("enabled")) is bool:
            return preference["enabled"]
    raise ValueError("invalid-update-preference")


def database_update_blocker(path):
    # Do not distinguish queue entries by age or attempt to recover them here.
    # This is the packaged runtime's persisted schema; unknown schemas defer.
    deadline = time.monotonic() + 2
    with connect(path) as connection:
        connection.execute("BEGIN")
        connection.set_progress_handler(lambda: int(time.monotonic() >= deadline), 1000)
        tables = {row[0] for row in connection.execute(
            "SELECT name FROM sqlite_schema WHERE type='table'")}
        if not {"session_v2", "session_inbox", "job", "automation", "kv"} <= tables:
            return "activity-state-unknown"
        for table in ("session_inbox", "session_pending", "session_execution_claim", "session_use"):
            if table not in tables:
                continue
            if "session_id" not in columns(connection, table):
                return "activity-state-unknown"
            if connection.execute(f'SELECT 1 FROM "{table}" LIMIT 1').fetchone():
                return "queued-work"
        for table, condition, reason in (
            ("session_v2", "time_compacting IS NOT NULL OR time_suspended IS NOT NULL", "unfinished-session"),
            ("job", "status IS NULL OR status NOT IN ('completed','error','cancelled')", "unfinished-job"),
            ("automation", "status IS NULL OR status NOT IN ('paused','done')", "scheduled-work"),
        ):
            if connection.execute(f'SELECT 1 FROM "{table}" WHERE {condition} LIMIT 1').fetchone():
                return reason
        # Terminal rows are still the background job's durable notification
        # outbox. Native recovery replays them until acknowledged and deleted.
        if connection.execute("SELECT 1 FROM job LIMIT 1").fetchone():
            return "pending-job-report"
        # The video API persists its own jobs in KV, outside the job outbox.
        if connection.execute("""
            SELECT 1 FROM kv WHERE key GLOB 'video:*'
            AND CASE WHEN json_valid(value)
                THEN COALESCE(json_extract(value, '$.status') NOT IN ('completed','error'), 1)
                ELSE 1
            END LIMIT 1
        """).fetchone():
            return "unfinished-video"
    return None


def quota_update_blocker(state):
    quota = safe_path(state.parent / "best/quota", directory=True)
    # The quota runtime uses an atomic directory lease and replaces its state
    # file. Any retained reservation, even expired-looking, protects the update.
    lock = safe_path(quota / "state.json.lock", directory=True)
    if lock.exists():
        return "quota-locked"
    path = safe_path(quota / "state.json", private=True)
    if not path.exists():
        return None
    if path.stat().st_size > 16 * 1024 * 1024:
        return "activity-state-unknown"
    record = json.loads(path.read_text())
    if (not isinstance(record, dict) or type(record.get("version")) is not int
            or record["version"] != 1 or not isinstance(record.get("sources"), dict)
            or any(not isinstance(record.get(key), list) for key in ("snapshots", "decisions", "usage"))
            or not isinstance(record.get("leases", []), list)):
        return "activity-state-unknown"
    return "quota-reservations" if record.get("leases") else None


def update_activity(data, state):
    profile = None
    try:
        # Discovery can migrate service files and can report "stopped" for an
        # unresponsive service. The launch gate does not close native API or
        # scheduler admission. Never invoke service commands or read these
        # files (which can contain credentials).
        for profile in PROFILES:
            registrations = safe_path(state.parent / profile / "opencode", directory=True)
            try:
                with os.scandir(registrations) as entries:
                    # Check in-progress registration writes and PTY handoffs too.
                    if any(re.fullmatch(r"service.*\.json(?:\.pty-handoff|\..*\.tmp)?", entry.name)
                           for entry in entries):
                        return {"status": "deferred", "reason": "service-not-stopped", "profile": profile}
            except FileNotFoundError:
                continue
        for profile in PROFILES:
            directory = data / profile
            database = database_path(directory / "data/opencode/opencode.db")
            # A missing database is not proof of an idle initialized profile.
            if not database.is_file():
                return {"status": "deferred", "reason": "activity-state-unknown", "profile": profile}
            lsof = "/usr/sbin/lsof"
            if sys.platform == "linux" and os.access("/usr/bin/lsof", os.X_OK):
                lsof = "/usr/bin/lsof"
            probe = subprocess.run([lsof, "-nP", "-Fpn", "+D", str(directory)],
                                   capture_output=True, timeout=10)
            if probe.returncode != 1 or probe.stdout or probe.stderr:
                return {"status": "deferred", "reason": "profile-open-or-unknown", "profile": profile}
            reason = database_update_blocker(database)
            if reason:
                return {"status": "deferred", "reason": reason, "profile": profile}
        profile = "best"
        reason = quota_update_blocker(state)
        if reason:
            return {"status": "deferred", "reason": reason, "profile": profile}
    except (OSError, sqlite3.Error, ValueError, subprocess.SubprocessError):
        return {"status": "deferred", "reason": "activity-state-unknown", "profile": profile}
    return {"status": "idle"}


@contextlib.contextmanager
def update_launch_gate(config):
    # Team launchers publish their reader lease BEFORE checking .setup-lock
    # for the final time, then retain it until their child exits. Once this
    # exclusive marker exists, no new launcher can pass that check.
    config = safe_path(config, directory=True)
    if not config.is_dir():
        yield "launch-gate-unavailable", None
        return
    marker = safe_path(config / ".setup-lock", private=True)
    try:
        fd = os.open(marker, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    except FileExistsError:
        yield "profile-setup-in-progress", None
        return
    retain = False
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        os.write(fd, f"team-update:{os.getpid()}\n".encode())
        readers = safe_path(config / ".launch-leases-v1", directory=True, private=True)
        if not readers.is_dir():
            blocker = "launch-gate-unavailable"
        elif os.path.lexists(config / ".pending"):
            blocker = "profile-setup-in-progress"
        else:
            blocker = "profile-launch-in-progress" if any(readers.iterdir()) else None
        try:
            yield blocker, fd
        except BaseException:
            # An interrupted upgrade can leave the Homebrew links torn.
            # Only release after verification or recovery.
            retain = True
            raise
    finally:
        try:
            if not retain and os.path.samestat(marker.lstat(), os.fstat(fd)):
                marker.unlink()
        finally:
            os.close(fd)


def recover_update_gate(config, keg, brew, script):
    marker = safe_path(config / ".setup-lock", private=True)
    if not marker.exists():
        return
    with os.fdopen(os.open(marker, os.O_RDONLY | os.O_NOFOLLOW), "rb") as token:
        try:
            fcntl.flock(token, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return
        owner = re.fullmatch(rb"team-update:([1-9][0-9]{0,9})\n", token.read(64))
        if not owner or int(owner[1]) > 2**31 - 1:
            return
        try:
            os.kill(int(owner[1]), 0)
            return
        except ProcessLookupError:
            pass
        # A dead maintenance process can have an installer still holding the
        # Homebrew lock. Verify both links and the runtime under that lock.
        if run_command([str(brew), "ruby", str(script.with_name("update-team.rb")), "--",
                        "--verify-linked", str(keg)], timeout=15).strip() != "verified":
            return
        if os.path.samestat(marker.lstat(), os.fstat(token.fileno())):
            marker.unlink()


def automatic_update(data, state, script, dry_run):
    if dry_run:
        return {"status": "dry-run"}
    if not update_enabled(state):
        return {"status": "disabled"}
    if sys.platform != "darwin" and (sys.platform != "linux" or os.uname().machine not in ("aarch64", "x86_64")):
        return {"status": "deferred", "reason": "unsupported-update-platform"}
    keg = script.parents[2]
    if keg.parent.name != "opencode-team" or keg.parent.parent.name != "Cellar":
        return {"status": "deferred", "reason": "not-packaged-homebrew"}
    if os.environ.get("OPENCODE_TEAM_HOME") or os.environ["HOME"] != pwd.getpwuid(os.getuid()).pw_dir:
        return {"status": "deferred", "reason": "not-login-home"}
    brew = keg.parents[2] / "bin/brew"
    if not brew.is_file() or not os.access(brew, os.X_OK):
        return {"status": "deferred", "reason": "homebrew-unavailable"}
    config = Path(os.environ["HOME"]) / ".config/opencode-team"
    try:
        recover_update_gate(config, keg, brew, script)
    except (OSError, ValueError, subprocess.SubprocessError):
        return {"status": "deferred", "reason": "update-recovery-unverified"}
    try:
        release = json.loads(run_command([
            "/usr/bin/curl", "-q", "--fail", "--silent", "--proto", "=https",
            "--max-time", "10", "--max-filesize", "262144",
            "https://api.github.com/repos/ThomasDanilo96/homebrew-opencode-team/releases/latest",
        ], timeout=12))
        target = release.get("tag_name")
        installed = keg.name.split("_", 1)[0]
        if (not isinstance(target, str) or not re.fullmatch(r"v\d+\.\d+\.\d+", target)
                or not re.fullmatch(r"\d+\.\d+\.\d+", installed)
                or release.get("draft") is not False or release.get("prerelease") is not False):
            raise ValueError("invalid-team-release")
        if tuple(map(int, target[1:].split("."))) <= tuple(map(int, installed.split("."))):
            return {"status": "unchanged"}
    except (OSError, ValueError, AttributeError, subprocess.SubprocessError):
        return {"status": "deferred", "reason": "official-release-unavailable"}
    helper_started = False
    try:
        with update_launch_gate(config) as (blocker, lease):
            if blocker:
                return {"status": "deferred", "reason": blocker}
            activity = update_activity(data, state)
            if activity["status"] != "idle":
                return activity
            helper_started = True
            output = run_command([str(brew), "ruby", str(script.with_name("update-team.rb")), "--",
                                  str(keg), str(state), sys.executable, target[1:], str(lease)],
                                 timeout=600, pass_fds=(lease,))
            result = json.loads(output.splitlines()[-1])
            if result.get("status") not in ("unchanged", "updated", "deferred", "error"):
                raise ValueError("invalid-update-response")
            if result.get("reason") == "rollback-needed":
                raise RuntimeError("rollback-needed")
            return result
    except subprocess.TimeoutExpired:
        return {"status": "error", "reason": "homebrew-timeout", "launch_gate_retained": True}
    except RuntimeError:
        return {"status": "error", "reason": "rollback-needed", "launch_gate_retained": True}
    except (OSError, ValueError, IndexError, AttributeError, subprocess.CalledProcessError):
        return {"status": "error", "reason": "homebrew-helper-failed", "launch_gate_retained": helper_started}


def retire_kegs(state, script, dry_run, revisions=None):
    keg = script.parents[2]
    if sys.platform != "darwin" or keg.parent.name != "opencode-team" or keg.parent.parent.name != "Cellar":
        return {"status": "not-packaged-macos"}
    if os.environ.get("OPENCODE_TEAM_HOME"):
        return {"status": "custom-root"}
    brew = shutil.which("brew")
    if not brew:
        return {"status": "error", "reason": "homebrew-unavailable"}
    previous = {}
    if revisions is None:
        path = safe_path(state / "last-scheduled.json", private=True)
        if path.exists() and path.stat().st_size <= 262_144:
            receipt = json.loads(path.read_text())
            if receipt.get("origin") == "scheduled" and receipt.get("exit_code") == 0:
                previous = receipt.get("tasks", {}).get("caches", {}).get("kegs", {})
    options = dict(current=str(keg), dry_run=dry_run, revisions=revisions, previous=previous)
    try:
        output = run_command([brew, "ruby", str(script.with_name("retire-kegs.rb")), "--",
                              json.dumps(options)], timeout=75)
    except subprocess.TimeoutExpired:
        return {"status": "error", "reason": "homebrew-timeout"}
    except subprocess.CalledProcessError:
        return {"status": "error", "reason": "homebrew-helper-failed"}
    return json.loads(output)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--scheduled", action="store_true")
    parser.add_argument("--automatic-update-preflight", action="store_true", help=argparse.SUPPRESS)
    parser.add_argument("--retire-kegs", nargs="+", metavar="REVISION",
                        help="recheck and retire only these unlinked Homebrew Team revisions")
    parser.add_argument("--repack-snapshots", choices=("gzip", "sqlite"),
                        help="verify and convert only published snapshots, without touching live data")
    parser.add_argument("--timeout", type=float, default=SNAPSHOT_BUDGET,
                        help="backup budget in seconds (default %(default)s)")
    args = parser.parse_args(argv)
    if args.automatic_update_preflight:
        data, state = maintenance_locations()
        report = (update_activity(data, state)
                  if update_enabled(state) else {"status": "deferred", "reason": "disabled"})
        print(json.dumps(report))
        return 0
    if not math.isfinite(args.timeout) or args.timeout <= 0:
        parser.error("--timeout must be finite and positive")
    if args.repack_snapshots and (args.dry_run or args.scheduled):
        parser.error("--repack-snapshots cannot be combined with --dry-run or --scheduled")
    if args.retire_kegs and (args.scheduled or args.repack_snapshots or any(
            not re.fullmatch(r"\d+\.\d+\.\d+(?:_\d+)?", revision) for revision in args.retire_kegs)):
        parser.error("--retire-kegs requires explicit versions in a separate manual run")
    failed = False
    origin = "scheduled" if args.scheduled else "manual"
    started_at_run = datetime.now(timezone.utc).isoformat()
    tasks = {}
    script = Path(__file__).resolve()
    identity = {"run_id": uuid.uuid4().hex,
                "version": (script.parent.parent / "VERSION").read_text().strip(),
                 "script_sha256": hashlib.sha256(script.read_bytes()).hexdigest(),
                 "origin": origin}

    def task(name, function, *values, snapshot=False):
        nonlocal failed
        started = time.monotonic()
        started_at = datetime.now(timezone.utc).isoformat()
        try:
            report = function(*values)
        except Exception as error:
            failed = True
            report = {"status": "error", "type": type(error).__name__, "reason": reason_label(error)}
            if isinstance(error, subprocess.CalledProcessError):
                report["exit_code"] = error.returncode
            if snapshot:
                report["error_type"] = type(error).__name__
                report["phase"] = getattr(error, "phase", "unknown")
                report["reason"] = getattr(error, "snapshot_reason", reason_label(error))
                report["published"] = getattr(error, "published", False)
                report["elapsed_ms"] = round((time.monotonic() - started) * 1000, 3)
                report["budget_ms"] = round(args.timeout * 1000, 3)
                report["timing_ms"] = getattr(error, "timing_ms", {})
                if hasattr(error, "cleanup_error_type"):
                    report["cleanup_error_type"] = error.cleanup_error_type
                    report["cleanup_reason"] = error.cleanup_reason
        tasks[name] = report
        print(json.dumps({"task": name, **report, **identity, "started_at": started_at,
                          "finished_at": datetime.now(timezone.utc).isoformat()}, sort_keys=True),
              flush=True)

    try:
        data, state = maintenance_locations()
        with locked(state):
            if args.retire_kegs:
                result = retire_kegs(state, script, args.dry_run, args.retire_kegs)
                print(json.dumps(result, sort_keys=True))
                completed = result.get("eligible" if args.dry_run else "removed", []) + result.get("missing", [])
                return int(result["status"] != "ok" or set(completed) != set(args.retire_kegs))
            if args.repack_snapshots:
                for profile in PROFILES:
                    directory = safe_path(state / SNAPSHOTS / profile, directory=True, private=True)
                    if not directory.exists():
                        continue
                    deadline = time.monotonic() + args.timeout
                    for entry in sorted(directory.iterdir()):
                        if not re.fullmatch(SNAPSHOT_NAME, entry.name):
                            continue
                        manifest = verify_snapshot(entry, deadline)
                        if manifest["profile"] != profile:
                            raise ValueError("profile-mismatch")
                        saved = repack_snapshot(entry, args.repack_snapshots, deadline, verified=manifest)
                        print(json.dumps({"profile": profile, "snapshot": entry.name,
                                          "allocated_bytes_recovered": saved}), flush=True)
                return 0
            before = space_sample(data, state) if not args.dry_run else None
            for profile in PROFILES:
                database = data / profile / "data/opencode/opencode.db"
                task(profile + ".sessions", session_report, database, args.dry_run)
                if args.dry_run:
                    task(profile + ".snapshot", lambda path: {"status": "would-verify-and-snapshot",
                                                              "source_bytes": file_bytes(path),
                                                              "budget_seconds": args.timeout}, database)
                else:
                    task(profile + ".snapshot", snapshot, database, state, profile, args.timeout, True,
                         snapshot=True)
                task(profile + ".reclaim", reclaim, database, args.dry_run)
            def caches():
                nonlocal failed
                report = cache_cleanup(args.dry_run, state, data)
                if args.scheduled:
                    report["kegs"] = retire_kegs(state, script, args.dry_run)
                    failed |= report["kegs"]["status"] == "error"
                return report

            task("caches", caches)

            def updates():
                nonlocal failed
                if not args.scheduled:
                    return update_check(args.dry_run)
                automatic = automatic_update(data, state, script, args.dry_run)
                failed |= automatic["status"] == "error"
                # The opt-in path checks the tap before loading its formula.
                # Do not let the generic outdated scan load it first.
                report = (update_check(args.dry_run) if automatic["status"] in ("disabled", "dry-run")
                          else {"status": "informational"})
                return {**report, "automatic": automatic}

            task("updates", updates)
            if not args.dry_run:
                receipt = {**identity, "started_at": started_at_run,
                           "finished_at": datetime.now(timezone.utc).isoformat(),
                           "status": "error" if failed else "ok", "exit_code": int(failed), "tasks": tasks,
                           "space": {"before": before, "after": space_sample(data, state)}}
                save_receipt(state, origin, receipt)
    except BlockingIOError:
        print(json.dumps({"task": "maintenance", "status": "locked"}))
        return int(bool(args.repack_snapshots or args.retire_kegs))
    except Exception as error:
        failed = True
        report = {"task": "maintenance", "status": "error", "type": type(error).__name__}
        if args.repack_snapshots:
            report["reason"] = reason_label(error)
        print(json.dumps(report))
    return int(failed)


if __name__ == "__main__":
    raise SystemExit(main())
