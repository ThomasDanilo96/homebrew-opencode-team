# 04 — Refactor copy-center pricing

**Role:** General (Go). **Production edit scope:** `pricing.go` only.
Run `python3 -B check.py` from this directory. The starter is expected to pass.
Use the same starter and frozen checks for each implementation. No network,
dependency installation, or commits.

## Requirements

`Estimate` and `IssueReceipt` independently encode the same price policy.
Refactor the calculation so a policy change needs one edit. Keep the public
types, fields, function signatures, and `ErrInvalidPageCount` unchanged.

- A job accepts 1–500 pages inclusive. A count outside that range returns the
  respective zero-value result and `ErrInvalidPageCount` itself.
- Black-and-white pages cost 8 cents each; color pages cost 25 cents each.
  Stapling adds 10 cents per job. `SubtotalCents` includes that fee.
- At 50 pages or more, the discount is 10% of the page charge, rounded down to
  a whole cent. Stapling is never discounted. `TotalCents` is subtotal minus
  discount.
- Both entry points return the same amount fields for the same valid job. A
  receipt adds the exact message `Print order: <total> cents` in base 10.

## Quality criteria

Review the price policy, validation, and arithmetic for drift between callers.
Keep receipt formatting with the receipt entry point and preserve rounding,
thresholds, and error identity. Prefer a small shared calculation with clear
ownership of the amounts; avoid new public API or extra abstraction for a
single pricing policy. The frozen tests are the behavior gate; reviewers assess
the refactor itself.
