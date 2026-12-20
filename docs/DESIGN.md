# FormFlow — UX, UI & Interaction Design Specification

**Scope:** Derived directly from `extension/ui/widget.js`, `extension/ui/widgetStyles.js`, `extension/ui/domUtil.js`, `extension/ui/review.js`, `extension/ui/imageFixerPanel.js`, and `extension/filler/filler.js`.

---

## 1. Visual System & Shadow DOM Isolation

- **Host & Isolation (`widget.js`):**
  - Mounted as `<div id="formflow-widget-host" data-formflow-ui="true">` appended to `document.body`.
  - Uses `attachShadow({ mode: 'closed' })` and `shadowRoot.adoptedStyleSheets` (`widgetStyles.js`). Host page CSS cannot leak in, and host page scripts cannot query inside the ShadowRoot.
- **Positioning & Dimensions (`widgetStyles.js`):**
  - `:host` fixed at `bottom: 24px; right: 24px; z-index: 2147483647;`.
  - Floating pill (`.ff-pill`): `border-radius: 9999px`, `rgba(15, 23, 42, 0.90)` with `backdrop-filter: blur(8px)`, sky-blue badge (`.ff-pill-badge`, `#38bdf8`) showing detected/analyzed field count.
  - Expanded panel (`.ff-panel`): `width: 380px`, `max-width: calc(100vw - 32px)`, `max-height: 540px`, `border-radius: 14px`, dark slate translucent surface (`rgba(15, 23, 42, 0.96)`, `backdrop-filter: blur(16px)`).
- **Typography & Script Support:**
  - `system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Kannada", "Noto Sans Devanagari", sans-serif` — explicitly supports Latin, Kannada, and Devanagari scripts.
- **Status & Action Tokens:**
  - Primary accent: `#38bdf8` (`ff-btn-primary`, active tab, active language button).
  - Green/Matched chip (`.ff-chip-green`): `#4ade80` text on `rgba(34, 197, 94, 0.2)`.
  - Red/Missing/Error chip (`.ff-chip-red`): `#f87171` text on `rgba(239, 68, 68, 0.2)`.
  - Danger button (`.ff-btn-danger`): `rgba(239, 68, 68, 0.25)` for `"Clear my data"`.

---

## 2. Navigation & Screen Responsibilities

1. **Floating Pill (`pillButton`):**
   - Draggable via pointer events (`setupDragging`: threshold `> 4px` distinguishes drag from click, clamped within viewport bounds).
   - Click or `Enter`/`Space` toggles `state.isOpen`.
2. **Widget Header (`buildHeader`):**
   - Brand title: `✨ FormFlow`
   - Language switcher: `EN` | `KN` | `HI` (`.ff-lang-btn`, active gets `.ff-lang-active`)
   - `"Clear my data"` button (`handleClearProfile`)
   - Close button (`✕`, sets `state.isOpen = false`)
3. **Tab Bar (`buildTabList`) — 5 Tabs:**
   - **Checklist (`checklist`):** Renders `requiredDocuments` cards (`doc.name`, `Required` green chip, `doc.why`). Empty state: `"No required documents found for this form."`
   - **Fields (`fields`):** Renders expandable accordion cards for each `field.id`. Clicking/pressing `Enter`/`Space` toggles `state.selectedFieldId` to reveal localized explanation, `Example`, and `Source Document`.
   - **Upload (`upload` -> `review.js: renderUploadPanel`):**
     - Document category `<select>` (`aadhaar`, `marksheet_10th`, `marksheet_12th`, `income_certificate`, `caste_certificate`).
     - Dashed drag-and-drop region + `"Choose document file"` button (`JPEG, PNG, or PDF up to 5 MB`).
     - Status banner + extracted fields list with confidence percentages.
   - **Review (`review` -> `review.js: renderReviewPanel`):**
     - Generates `FillPlanItem[]` via `createFillPlan(fields, profile)`.
     - Renders editable `<input type="text">` per field with **Matched** (green), **Edited** (green), or **Missing** (red) chip and reason text.
     - Action bar: `"Fill form"` (primary) and `"Undo fill"` (disabled when `!canUndo()`).
   - **Photo (`photo` -> `imageFixerPanel.js: renderFixerPanel`):**
     - Portal selector (`ssp-karnataka`, `nsp-national`, etc.) with unverified-spec warning banner when `spec.verified === false`.
     - Mode toggle: **Passport Photo** vs **Signature**.
     - `"Choose image to optimize"` -> side-by-side Original vs Optimized preview cards (pixel dimensions + KB vs `maxKB`) + `"Download photo.jpg"` / `"Download signature.jpg"`.

---

## 3. Widget, Form & Validation States

- **Loading State:** Displays `"Loading form guidance..."` (`.ff-loading`) during `loadData()` or `switchLanguage()`.
- **Error State:** Displays `state.errorMessage` in `.ff-empty` (e.g., proxy offline or timeout).
- **Host Page Visual Feedback (`filler.js`):**
  - **Green fields:** Populated with native value setters + `input`/`change`/`blur` events; any prior red outline is cleared.
  - **Red fields:** Skipped for fill; outlined on the host page with `2px solid #ef4444` (`outlineOffset: 2px`); page smoothly scrolls to and focuses the first red element.
- **Security Rendering Invariant (`domUtil.js`):**
  - All text is assigned via `textContent`. Hostile labels like `TEST FIELD <img src=x onerror=alert(1)> ...` in `mock-form/index.html` render strictly as inert literal text.
  - `domUtil.isAttributeAllowed()` allows `alt` and `download`, restricts `src` to `blob:`, `data:image/`, `chrome-extension://`, and `https:` schemes, restricts `href` to `https:`, and allows `style` only when free of `url(`, `expression(`, `javascript:`, `@import`, and `<`.

---

## 4. Accessibility & Responsiveness

- **W3C ARIA Tab Pattern (`widget.js`):**
  - `role="dialog"` on `.ff-panel`, `role="tablist"` on `.ff-tablist`, `role="tab"` with `aria-selected`, `aria-controls`, roving `tabindex` (`0` / `-1`), and `role="tabpanel"` with `aria-labelledby`.
  - Keyboard navigation: `ArrowRight`, `ArrowLeft`, `Home`, `End` switch tabs and move focus.
  - Focus ring: `button:focus-visible, [tabindex]:focus-visible { outline: 2px solid #38bdf8 !important; outline-offset: 2px !important; }`.
- **Responsiveness:**
  - `.ff-panel` uses `width: 380px; max-width: calc(100vw - 32px); max-height: 540px;` with scrollable `.ff-body` (`overflow-y: auto`) and horizontally scrollable `.ff-tablist`.
