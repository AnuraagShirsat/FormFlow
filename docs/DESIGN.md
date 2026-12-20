# FormFlow Design System — "Civic Ledger"

**Direction:** Direction 1 — *Civic Ledger*  
**Canonical Token File:** [src/styles/tokens.css](file:///c:/GitHub%20Projects/FormFlow/src/styles/tokens.css)  
**Target Surface:** Chrome MV3 closed Shadow DOM floating widget (`extension/ui/widget.js`, `widgetStyles.js`, `review.js`, `imageFixerPanel.js`) + host-page fill/highlight feedback (`extension/filler/filler.js`).

---

## 1. Identity

- **Metaphor:** A crisp, stamped notary’s folio sitting beside a cluttered government or scholarship portal—warm gazetted paper, carbon ink rules, and a single vermilion official stamp.
- **Core Personality:** Authoritative, Tactile, Unmistakable.
- **Design Principles:**
  1. **Figure–Ground Clarity on Any Portal:** Solid warm-paper surfaces (`#FAF7F2`) with `1.5px` ink borders and hard `3px` offset shadows detach cleanly from bright white/blue government portals (`SSP`, `NSP`, `NTA`) and remain legible from 20 feet away on a projector.
  2. **Zero-Ambiguity Verification:** Students see every field’s state (`Matched`, `Needs Review`, `Missing`) at a glance, with explicit human-in-the-loop controls (`Fill form`, `Undo fill`, `Clear my data`) and zero auto-submission.
  3. **Multilingual Equality:** English (`EN`), Kannada (`ಕನ್ನಡ`), and Hindi (`हिंदी`) share equal typographic hierarchy and generous line-height (`1.6`) without clipping vowel signs or diacritics.

---

## 2. Colour Tokens (Hex)

Strictly **8 hex tokens** with **1 interactive/brand accent** (`#C2410C`).

| Token | Hex | Role & Usage |
| :--- | :--- | :--- |
| `--ff-color-bg` | `#FAF7F2` | Warm Gazetted Paper — panel background, floating trigger pill base |
| `--ff-color-surface` | `#FFFFFF` | Crisp Folio Sheet — form inputs, expanded accordion rows, preview frames |
| `--ff-color-surface-alt` | `#F0EBE1` | Manila Tab Strip — header bar, tab bar, summary strip, disabled buttons |
| `--ff-color-ink` | `#1C1917` | Carbon Ink — primary text, `1.5px` structural borders, hard offset shadows |
| `--ff-color-ink-muted` | `#57534E` | Graphite Note — helper text, field reasons, KB/dimension metadata |
| `--ff-color-accent` | `#C2410C` | **Vermilion Stamp (Single Accent)** — primary CTA (`Fill form`, `Download`), active tab indicator, active language pill, focus ring, `Needs Review` / unverified spec highlight |
| `--ff-color-status-ok` | `#15803D` | Verified Seal Green — `Matched` / `Ready` / `Required` chips, Local Proxy Active dot, valid upload/KB pass |
| `--ff-color-status-miss` | `#B91C1C` | Missing / Danger Crimson — `Missing` chips, host-page missing-field outline, upload/proxy errors, `Clear my data` |

---

## 3. Typography

### Font Families & Weights
- **Display / Header (`--ff-font-display`):** `Fraunces` — weights `600` (SemiBold), `700` (Bold) for the widget brand title (`FormFlow`) and section headers.
- **UI / Body & Indic Scripts (`--ff-font-sans`):** `Plus Jakarta Sans` — weights `400`, `500`, `600`, `700` paired with `Noto Sans`, `Noto Sans Kannada`, and `Noto Sans Devanagari` (`400`, `600`, `700`) so `EN`, `KN`, and `HI` render crisply regardless of host-page fonts.

### Type Scale & Line Height
| Token | Size | Line Height | Usage |
| :--- | :--- | :--- | :--- |
| `--ff-text-xs` | `11px` | `1.3` | Status chips, pill count badge, language buttons, proxy status dot label |
| `--ff-text-sm` | `12px` | `1.5` (`1.6` Indic) | Field explanations, match reasons, source document, KB/px readouts |
| `--ff-text-base` | `14px` | `1.5` (`1.6` Indic) | Default body, inputs, buttons, tab labels |
| `--ff-text-md` | `15px` | `1.3` | Expanded field titles, checklist document names |
| `--ff-text-lg` | `18px` | `1.3` | Widget header title (`FormFlow`) |

### Google Fonts `<link>` (HTML / Local Bundle Reference)
```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:wght@600;700&family=Noto+Sans+Devanagari:wght@400;600;700&family=Noto+Sans+Kannada:wght@400;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
```
> **Shadow DOM Note:** `extension/ui/widgetStyles.js` applies styles via `new CSSStyleSheet().replaceSync()` with zero remote CSS imports inside `adoptedStyleSheets`. For offline/CSP-safe extension builds, bundle the `.woff2` subsets or rely on the `Noto Sans` system fallbacks defined in `--ff-font-sans`.

---

## 4. Spacing, Radius, Elevation & Motion

### Spacing (`4px` Base Grid)
- `--ff-space-1`: `4px` (chip gaps, compact inline spacing)
- `--ff-space-2`: `8px` (row vertical gap, control group gap)
- `--ff-space-3`: `12px` (list row padding `10px 12px`, tab bar padding)
- `--ff-space-4`: `16px` (header/body/footer horizontal padding, panel viewport gutter)
- `--ff-space-5`: `20px` (dropzone vertical padding)
- `--ff-space-6`: `24px` (`:host` bottom/right viewport offset)

### Radius
- `--ff-radius-none`: `0px` (ledger row dividers, left-accent indicator bars)
- `--ff-radius-xs`: `2px` (status chips, language switcher buttons, `<input>`, `<select>`)
- `--ff-radius-sm`: `4px` (expanded `.ff-panel`, `.ff-btn`, dropzone)
- `--ff-radius-pill`: `9999px` (`.ff-pill` floating trigger only)

### Elevation & Borders
- **Zero blur:** No `backdrop-filter`, no translucent `rgba()` surfaces.
- **Structural borders:** `--ff-border-ink` (`1.5px solid #1C1917`) on the outer panel, pill, inputs, and primary/secondary buttons; `--ff-border-hairline` (`1px solid #1C1917`) between ledger rows.
- **Offset ink shadows:**
  - `--ff-shadow-ink-md` (`3px 3px 0 #1C1917`) on `.ff-panel` and `.ff-pill`.
  - `--ff-shadow-ink-sm` (`2px 2px 0 #1C1917`) on `.ff-btn-primary`.

### Motion
- `--ff-duration-fast`: `120ms` (button stamp press `translate(2px, 2px)`, hover border/fill)
- `--ff-duration-base`: `180ms` (accordion expand, panel open/close)
- `--ff-ease-stamp`: `cubic-bezier(0.2, 0.8, 0.2, 1)`

---

## 5. Layout Rules

- **Host & Isolation:** `:host` fixed at `bottom: 24px; right: 24px; z-index: 2147483647` inside `attachShadow({ mode: 'closed' })`.
- **Panel Geometry:** `width: 380px; max-width: calc(100vw - 32px); max-height: 540px;` flex column with:
  1. **Sticky Header:** Brand title (`Fraunces`), clickable **Local Proxy Active** status dot (`#15803D` in live mode, `#57534E` in offline dummy mode, revealing privacy tooltip), `EN | ಕನ್ನಡ | हिंदी` segmented control, `Clear my data` action, and Close (`✕`).
  2. **Tab Bar (`role="tablist"`):** 5 W3C ARIA tabs (`Checklist`, `Fields`, `Upload`, `Review`, `Photo`) grouped into the 3-stage student flow: Discover (`Checklist`, `Fields`) → Prepare (`Upload`, `Photo`) → Fill (`Review`).
  3. **Scrollable Body (`.ff-body`):** Ledger rows separated by `1px` ink dividers (`--ff-border-hairline`) rather than nested rounded cards.
  4. **Sticky Action Footer (on `Review`):** Anchors `Fill form (matched/total)` and `Undo fill` so the primary CTA never scrolls out of reach.
- **Host-Page Visual Sync:** Hovering or clicking a field row in `Fields` or `Review` scrolls smoothly to the target host `<input>` and applies a temporary highlight; clicking `Fill form` populates `green` fields and outlines `red` missing fields on the host page in `2px solid #B91C1C`.

---

## 6. Components & All States

| Component | Default | Hover | Active / Selected | Focus-Visible | Disabled / Error |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Floating Edge Pill** (`.ff-pill`) | `--ff-color-bg` fill, `1.5px` ink border, `3px 3px 0` shadow, `--ff-color-accent` count badge | `translate(-1px, -1px)`, border `--ff-color-accent` | `translate(2px, 2px)`, `--ff-shadow-none` | `2px solid #C2410C` (`2px` offset) | Dragging: `cursor: grabbing`, clamped to `16px` viewport margin |
| **Language Switcher** (`.ff-lang-btn`) | `--ff-color-surface`, `1px` ink border, `--ff-color-ink-muted` | `--ff-color-ink` text | `--ff-color-accent` fill, `--ff-color-on-accent` text | `2px solid #C2410C` | — |
| **Tab Item** (`.ff-tab`) | Transparent on `--ff-color-surface-alt`, `--ff-color-ink-muted` | `--ff-color-ink` text, subtle `--ff-color-surface` fill | `--ff-color-ink` bold text + `3px solid #C2410C` bottom bar | `2px solid #C2410C` | Roving `tabindex="0"` on active, `"-1"` on inactive |
| **Primary CTA** (`.ff-btn-primary`) | `--ff-color-accent` fill, `--ff-color-on-accent` text, `1.5px` ink border, `2px 2px 0` shadow | Darkened stamp press readiness | `translate(2px, 2px)`, `--ff-shadow-none` | `2px solid #1C1917` | `--ff-color-surface-alt` fill, `--ff-color-ink-muted` text, `cursor: not-allowed` |
| **Secondary / Danger CTA** | Secondary: `--ff-color-surface`, `1.5px` ink border; Danger (`Clear my data`): `--ff-color-surface`, `1.5px solid #B91C1C`, `#B91C1C` text | Secondary: `--ff-color-surface-alt`; Danger: `#B91C1C` fill, `#FFFFFF` text | `translate(1px, 1px)` | `2px solid #C2410C` | Disabled (`Undo fill` when `!canUndo()`): `opacity: 0.45`, `cursor: not-allowed` |
| **Confidence / Field Row** | `--ff-color-surface` (or `--ff-color-bg` collapsed), `1px` bottom ink divider | `--ff-color-surface-alt` | Expanded: `3px solid #C2410C` left bar + `?` plain-language block | `2px solid #C2410C` | **Matched:** `#15803D` chip; **Needs Review / Edited:** `#C2410C` chip + left bar; **Missing:** `#B91C1C` chip + border |
| **Dropzone & Media Normalizer** | `--ff-color-surface`, `1.5px dashed #1C1917` | Border `--ff-color-accent` | Drag-over: `--ff-color-surface-alt` + `2px dashed #C2410C` | `2px solid #C2410C` | Invalid magic bytes / >5 MB / unverified spec: `#B91C1C` or `#C2410C` banner |
| **Editable Review Input** | `--ff-color-surface`, `1.5px` ink border, `2px` radius | Border `--ff-color-ink` | Border `--ff-color-accent` | `2px solid #C2410C` | Missing value: `1.5px solid #B91C1C` |

---

## 7. Do / Don't (Explicit NEVER List)

- **DO** use CSS custom properties from `src/styles/tokens.css` for every colour, font, radius, border, shadow, and spacing value.
- **DO** preserve `window.FormFlow.ui.el()` (`textContent` only) and `adoptedStyleSheets` inside the closed Shadow DOM.
- **DO** keep `Matched` (`#15803D`), `Needs Review / Accent` (`#C2410C`), and `Missing` (`#B91C1C`) visually distinct by both colour *and* text label.
- **NEVER** use `backdrop-filter: blur()`, translucent `rgba()` panel backgrounds, or glassmorphism.
- **NEVER** use purple/blue gradients, neon glows, or `rounded-xl` (`12px`–`16px`) cards everywhere.
- **NEVER** use `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `eval()`, or `new Function()`.
- **NEVER** auto-submit a form (`form.submit()`), scan/fill `password` or `hidden` inputs, or store full 12-digit Aadhaar numbers.
