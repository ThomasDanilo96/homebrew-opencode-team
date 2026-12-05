import unittest

from bookings import merge_bookings


class MergeBookingsTests(unittest.TestCase):
    def test_normal_overlaps_and_touching_windows_merge(self):
        windows = [(4, 8), (1, 5), (8, 10)]
        self.assertEqual(merge_bookings(windows), [(1, 10)])
        self.assertEqual(windows, [(4, 8), (1, 5), (8, 10)])

    def test_unsorted_one_shot_input_preserves_gaps_and_negative_endpoints(self):
        windows = iter([(3, 5), (-6, -2), (-2, -1)])
        self.assertEqual(merge_bookings(windows), [(-6, -1), (3, 5)])

    def test_empty_windows_do_not_create_coverage(self):
        self.assertEqual(merge_bookings([]), [])
        self.assertEqual(merge_bookings([(4, 4), (-3, -3)]), [])

    def test_contained_window_does_not_shorten_outer_window(self):
        self.assertEqual(merge_bookings([(4, 6), (0, 10)]), [(0, 10)])

    def test_contained_window_does_not_break_a_later_merge(self):
        self.assertEqual(
            merge_bookings([(1, 10), (2, 4), (7, 12)]),
            [(1, 12)],
        )


if __name__ == "__main__":
    unittest.main(verbosity=2)
