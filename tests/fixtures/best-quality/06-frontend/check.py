from pathlib import Path
import sys
import unittest

try:
    from playwright.sync_api import Error, expect, sync_playwright
except ImportError as exc:
    print(f"BLOCKED: Python Playwright unavailable: {exc}", file=sys.stderr)
    raise SystemExit(2)


FIXTURE = Path(__file__).with_name("picker.html")
TEST_TIMEOUT_MS = 1500


class PickerTests(unittest.TestCase):
    browser = None

    def setUp(self):
        context = self.browser.new_context(offline=True)
        self.addCleanup(context.close)
        self.page = context.new_page()
        self.page.set_default_timeout(TEST_TIMEOUT_MS)
        self.page.set_content(FIXTURE.read_text(encoding="utf-8"))
        self.sample = self.page.get_by_text("Pack my box with five dozen liquor jugs.", exact=True)

    def assert_preview_size(self, size):
        expect(self.sample).to_have_css("font-size", size, timeout=TEST_TIMEOUT_MS)

    def click_option(self, name):
        self.page.get_by_text(name, exact=True).click()

    def test_preview_default_and_pointer_changes(self):
        self.assert_preview_size("18px")
        for name, size in (("Small", "14px"), ("Large", "24px"), ("Medium", "18px")):
            self.click_option(name)
            self.assert_preview_size(size)

    def test_named_radio_group_and_checked_selection(self):
        group = self.page.get_by_role("radiogroup", name="Text size", exact=True).or_(
            self.page.get_by_role("group", name="Text size", exact=True)
        )
        expect(group).to_have_count(1, timeout=TEST_TIMEOUT_MS)
        expect(group.get_by_role("radio")).to_have_count(3, timeout=TEST_TIMEOUT_MS)
        for name in ("Small", "Medium", "Large"):
            expect(group.get_by_role("radio", name=name, exact=True)).to_be_visible(timeout=TEST_TIMEOUT_MS)

        checked = group.get_by_role("radio", checked=True)
        expect(checked).to_have_count(1, timeout=TEST_TIMEOUT_MS)
        expect(checked).to_have_accessible_name("Medium", timeout=TEST_TIMEOUT_MS)
        self.click_option("Large")
        expect(checked).to_have_count(1, timeout=TEST_TIMEOUT_MS)
        expect(checked).to_have_accessible_name("Large", timeout=TEST_TIMEOUT_MS)

    def test_tab_order_uses_one_stop_at_selected_option(self):
        keyboard = self.page.keyboard
        keyboard.press("Tab")
        expect(self.page.get_by_role("link", name="Instructions")).to_be_focused(timeout=TEST_TIMEOUT_MS)
        keyboard.press("Tab")
        keyboard.press("Tab")
        about = self.page.get_by_role("link", name="About this sample")
        expect(about).to_be_focused(timeout=TEST_TIMEOUT_MS)
        keyboard.press("Shift+Tab")
        medium = self.page.get_by_role("radio", name="Medium", exact=True)
        expect(medium).to_be_focused(timeout=TEST_TIMEOUT_MS)
        keyboard.press("ArrowRight")
        keyboard.press("Tab")
        expect(about).to_be_focused(timeout=TEST_TIMEOUT_MS)
        keyboard.press("Shift+Tab")
        expect(self.page.get_by_role("radio", name="Large", exact=True)).to_be_focused(timeout=TEST_TIMEOUT_MS)

    def test_arrow_keys_move_focus_and_update_preview_with_wrap(self):
        self.click_option("Large")
        for key, name, size in (
            ("ArrowRight", "Small", "14px"),
            ("ArrowDown", "Medium", "18px"),
            ("ArrowLeft", "Small", "14px"),
            ("ArrowUp", "Large", "24px"),
        ):
            self.page.keyboard.press(key)
            self.assert_preview_size(size)
            option = self.page.get_by_role("radio", name=name, checked=True, exact=True)
            expect(option).to_be_focused(timeout=TEST_TIMEOUT_MS)


if __name__ == "__main__":
    with sync_playwright() as playwright:
        try:
            browser = playwright.chromium.launch(timeout=15000)
        except Error as exc:
            print(f"BLOCKED: could not start local Playwright Chromium: {exc}", file=sys.stderr)
            raise SystemExit(2)

        try:
            PickerTests.browser = browser
            suite = unittest.defaultTestLoader.loadTestsFromTestCase(PickerTests)
            result = unittest.TextTestRunner(verbosity=2).run(suite)
        finally:
            browser.close()
    raise SystemExit(0 if result.wasSuccessful() else 1)
