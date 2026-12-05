# 06 — Make the text-size picker keyboard accessible

**Role:** Build. **Production edit scope:** `picker.html` only. Keep the fixture
self-contained in that HTML file. `check.py` and this task are frozen. Run
`python3 -B check.py` from this directory. The pointer preview works on the
starter; selection semantics and keyboard behavior are expected to be RED.
Use the same starter and frozen checks for each implementation. No network,
dependency installation, or commits.

## Requirements

- Keep the existing preview component and copy. Its three visible options
  remain Small, Medium, and Large, in that order. The sample text uses an
  actual computed font size of 14 px, 18 px, or 24 px respectively; Medium
  is the default.
- Expose a single accessible group named “Text size” containing the three
  named radio options. A native fieldset or an explicitly named radio group
  both satisfy this. Exactly one option is checked. Clicking an option changes
  the selection and updates the sample immediately.
- Treat the group as one tab stop. From “Instructions”, Tab enters on the
  selected option and the next Tab visits “About this sample”. Shift+Tab
  from that link returns to the selected option.
- While focused in the group, Right/Down select and focus the next option;
  Left/Up select and focus the previous one. Wrap at either end and update
  the preview with each selection. Keep the focused option visibly distinct
  from the other options.

## Quality criteria

Use the existing component and prefer native semantics when they satisfy the
interaction. Keep the preview consistent with the checked option and avoid
redundant selection state or global keyboard handling. Review a visible focus
indicator and preserve pointer use. Passed DOM assertions alone do not prove
visual focus quality.

`check.py` uses locally installed Python Playwright and its cached Chromium,
opens the fixture inline in an offline context, and sends real keyboard
input. Missing Playwright or Chromium startup is reported as `BLOCKED`
(exit 2); do not install anything as part of this fixture.
