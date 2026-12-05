import unittest

from allocations import AllocationRefused, Stockroom, allocate


class AllocateTests(unittest.TestCase):
    def setUp(self):
        self.stockroom = Stockroom(
            editors={("cedar", "operator"), ("elm", "other-operator")},
            stock={
                ("cedar", "labels"): 3,
                ("cedar", "boxes"): 5,
                ("elm", "boxes"): 9,
                ("elm", "tape"): 12,
            },
        )

    def assert_refused(self, code, lines, *, workspace="cedar"):
        stock_before = self.stockroom.stock.copy()
        editors_before = self.stockroom.editors.copy()
        with self.assertRaises(AllocationRefused) as refused:
            allocate(self.stockroom, actor="operator", workspace=workspace, lines=lines)
        self.assertEqual(self.stockroom.stock, stock_before)
        self.assertEqual(self.stockroom.editors, editors_before)
        self.assertEqual(refused.exception.code, code)

    def test_editor_can_allocate_one_item_from_own_workspace(self):
        result = allocate(
            self.stockroom,
            actor="operator",
            workspace="cedar",
            lines=[("boxes", 2)],
        )
        self.assertIsNone(result)
        self.assertEqual(self.stockroom.stock[("cedar", "boxes")], 3)
        self.assertEqual(self.stockroom.stock[("elm", "boxes")], 9)

    def test_editor_role_in_another_workspace_does_not_authorize_this_one(self):
        self.assert_refused("forbidden", [("boxes", 1)], workspace="elm")
        self.assert_refused("forbidden", [], workspace="elm")

    def test_empty_list_and_invalid_quantities_are_refused(self):
        self.assert_refused("invalid_request", [])
        for quantity in (0, -1, True):
            with self.subTest(quantity=quantity):
                self.assert_refused("invalid_request", [("boxes", quantity)])
        self.assert_refused("invalid_request", [("missing", 1), ("boxes", 0)])

    def test_batch_combines_repeated_items_and_keeps_zero_balance(self):
        try:
            result = allocate(
                self.stockroom,
                actor="operator",
                workspace="cedar",
                lines=[("boxes", 2), ("labels", 1), ("boxes", 3)],
            )
        except AllocationRefused as refused:
            self.fail(f"Valid batch was refused: {refused.code}")
        self.assertIsNone(result)
        self.assertEqual(
            self.stockroom.stock,
            {
                ("cedar", "labels"): 2,
                ("cedar", "boxes"): 0,
                ("elm", "boxes"): 9,
                ("elm", "tape"): 12,
            },
        )

    def test_insufficient_combined_quantity_leaves_entire_batch_unchanged(self):
        self.assert_refused(
            "insufficient_stock",
            [("labels", 1), ("boxes", 3), ("boxes", 3)],
        )

    def test_missing_and_out_of_scope_items_have_same_refusal_without_deduction(self):
        for item_code in ("tape", "missing"):
            self.assert_refused("item_not_found", [("boxes", 1), (item_code, 1)])
        self.assert_refused("item_not_found", [("boxes", 6), ("tape", 1)])


if __name__ == "__main__":
    unittest.main(verbosity=2)
