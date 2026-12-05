# 05 — Stop a rehearsal when a cue fails

**Role:** General (Go). **Production edit scope:** `cues.go` only. Edit the
existing `cues_test.go` only to address a concrete coverage gap, and keep its
happy-path test. `check.py` and all other files are frozen. Run
`python3 -B check.py` from this directory. The starter compiles and the
middle-cue failure case is expected to be RED.
Use the same starter and frozen checks for each implementation. No network,
dependency installation, or commits.

## Requirements

- Keep `RunCues(cues []string, send func(string) error) (int, error)`. Send each
  item in input order, including repeated cues, using the supplied callback
  synchronously. An empty or nil cue list makes no calls and returns `(0, nil)`.
- When a callback fails, return immediately without sending any later cues.
  Return the number of successful sends before that error and preserve it for
  `errors.Is`. When all sends succeed, return their count and `nil`.

## Quality criteria

A useful regression checks caller-visible behavior, including the unwanted
side effect, with deterministic inputs and a local callback. Keep the existing
test seam; no mocks, asynchronous coordination, or extra production API are
needed. Assess added tests by which distinct regressions they catch, not by
test count. For example, a first-cue failure can check the zero-success
boundary alongside the frozen middle-cue case. Overlap in assertions alone
does not make two cases duplicates. If adding a regression, explain the gap
it covers and observe it fail against the starter before fixing production code.
