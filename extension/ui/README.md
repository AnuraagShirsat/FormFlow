# Extension UI (/extension/ui)

**Owner:** Himani

## Scope & Responsibilities
- Floating widget injected into scholarship/government form pages using isolated Shadow DOM.
- Multilingual explanations for scanned form fields (English, Kannada, Hindi).
- Document upload and scanning checklist interface.
- Verification and review screen (green = matched, red = missing or low confidence).
- UI safety: Strict adherence to DOM manipulation via safe DOM APIs (`textContent`, `createElement`), zero use of `innerHTML`.

## Widget Dismiss & Restore Behavior
- **Panel `✕` button:** Collapses the expanded assistant panel back down to the floating `"✨ FormFlow"` pill (`state.isOpen = false`).
- **Pill `✕` button:** Fully removes the FormFlow widget host from the page (`dismissWidget()`), clearing any active cold-start timer and resetting mounted DOM references.
- **Keyboard dismiss:** Pressing `Escape` while the panel is closed and the floating pill has focus also dismisses the widget.
- **Restoring the widget:** Clicking the FormFlow browser toolbar icon sends `TOGGLE_WIDGET` and re-mounts a fresh widget onto the page.
