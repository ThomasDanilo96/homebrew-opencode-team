from collections.abc import Iterable


def merge_bookings(windows: Iterable[tuple[int, int]]) -> list[tuple[int, int]]:
    """Return the merged coverage of half-open booking windows."""
    merged: list[tuple[int, int]] = []
    for start, end in sorted(windows):
        if start == end:
            continue
        if merged and start <= merged[-1][1]:
            merged[-1] = (merged[-1][0], end)
        else:
            merged.append((start, end))
    return merged
