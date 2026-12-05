# Merge booking windows without losing coverage

Benchmark role: **General**, using the existing Go configuration.

Edit only `bookings.py`. Keep this brief and `check.py` frozen. Use the Python
standard library. From this directory, run `python3 -B check.py`.

## Public contract

`merge_bookings(windows)` takes a finite iterable of `(start, end)` integer
tuples representing half-open windows `[start, end)`. Input order is arbitrary,
and an iterable may be usable only once. The caller guarantees `start <= end`;
validation of malformed input is out of scope.

- Return a list of `(start, end)` tuples, sorted by start, representing exactly
  the union of the input windows. Merge both overlapping and touching windows.
- Empty windows (`start == end`) contribute no coverage. An empty input or one
  consisting entirely of empty windows returns `[]`.
- Keep gaps and support negative endpoints. Do not mutate the caller's data.

## Quality criteria

The risk is silently losing booked time when a window is contained in another.
Make the union invariant easy to see in the existing flow. Keep the sort and
merge bounded by `O(n log n)` time, independent of the span of the endpoints.
