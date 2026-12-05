# Allocate a workspace's stock as a batch

Benchmark role: **Build**.

Edit only `allocations.py`. Keep this brief and `check.py` frozen. Use the
Python standard library. All data is synthetic and in memory. From this
directory, run `python3 -B check.py`.

## Public contract

`allocate(stockroom, *, actor, workspace, lines)` accepts a list of
`(item_code, quantity)` tuples. The caller supplies the actor identity from its
authenticated context. `Stockroom.editors` authorizes exact `(workspace, actor)`
pairs and `Stockroom.stock` stores integer balances by `(workspace, item_code)`.
Keep those interfaces and the existing `AllocationRefused.code` contract.

1. If the actor is not an editor of the requested workspace, raise
   `AllocationRefused("forbidden")` before checking lines or stock.
2. Refuse an empty list or a quantity that is not a positive built-in `int`
   (including booleans) with `AllocationRefused("invalid_request")`. Tuple shape
   and string identifiers are supplied by the caller and need no validation.
3. Check every requested item in the requested workspace only. If any item is
   absent there, raise `AllocationRefused("item_not_found")`, regardless of
   whether it exists elsewhere. This check takes precedence over available stock.
4. Combine repeated item codes when checking stock. If any total exceeds the
   available quantity, raise `AllocationRefused("insufficient_stock")`.
5. Otherwise decrement only the requested workspace's balances by the combined
   quantities, preserve all keys (even when a balance reaches zero), and
   return `None`. Any refusal leaves stock and authorization unchanged.

## Quality criteria

Keep authorization and stock selection explicitly scoped to the requested
workspace. The main risks are leaking whether an item exists elsewhere and
leaving partial deductions after a refusal. Keep validation separate from
mutation and retain the existing data structures. Calls are synchronous;
concurrent mutation and persistence are outside the fixture's scope.
