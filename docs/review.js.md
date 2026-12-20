# Documentation: `/extension/ui/review.js`

## 1. What It Does
`review.js` implements two interactive screens within the FormFlow floating widget:
1. **Document Upload Panel (`window.FormFlow.ui.renderUploadPanel`):** Enables students to upload verification documents (Aadhaar cards, marksheets, income/caste certificates) via drag-and-drop or file selection. Validates files in memory using `checkUpload(file)`, performs AI extraction (or offline dummy extraction), and shows extracted fields with a **confidence chip** per field and a **checkbox** (ticked by default). Only ticked fields are saved to the student profile via `ctx.saveProfile()`. Any `id_number` key or 12-digit number is masked or hidden by `sanitizeExtractedField` before display — Aadhaar digits are shown as *"XXXX XXXX 1234"*.
2. **Verification and Review Panel (`window.FormFlow.ui.renderReviewPanel`):** Generates a fill plan via `createFillPlan(fields, profile)` and displays three tiers:
   - **Green chip** — confident match, will be filled automatically.
   - **Amber chip** — moderate match; shows the reason and a *"Use this"* checkbox. Ticking the checkbox sets `item.approved = true`.
   - **Red chip** — not found; student fills the field manually using an inline input.

   The **full** plan (all tiers) is passed to `window.FormFlow.fillFields(plan)` — the filler handles outlining red fields. After filling, a result summary shows *"X filled, Y needs your attention, Z missing"* and displays any `result.errors`. The Undo button is preserved.

---

## 2. How It Works Technically
- **Document Selection & Validation:** Provides a dropdown of supported document categories (`aadhaar`, `marksheet_10th`, `marksheet_12th`, `income_certificate`, `caste_certificate`). All files are pre-screened through `checkUpload(file)` before reading.
- **Privacy Guard (`sanitizeExtractedField`):** Before rendering any extracted key-value pair, calls `sanitizeExtractedField(key, val)` from `uploadChecks.js`. Keys matching `id_number` / `idnumber` are silently skipped. Any value containing a 12-digit digit run is masked to `'XXXX XXXX 1234'`. Returns `{ displayVal, saveKey, saveVal }` so the display value and stored value can differ.
- **Per-Field Confidence Chips & Checkboxes:** Each extracted field is rendered with a small confidence chip (`high` ≥ 0.8, `medium` ≥ 0.5, `low` otherwise) and a checkbox defaulting to checked. Only ticked fields are included in the `updates` object passed to `ctx.saveProfile()`.
- **In-Memory File Processing:** Uploaded files remain strictly in browser memory. In real mode, files are converted to raw base64 strings (without the `data:` URL scheme prefix) and dispatched via `sendToBackground('EXTRACT_DOCUMENT', { docType, mimeType, data })`. In dummy mode, pre-configured fixtures from `window.FormFlow.ui.dummy.extractDocument` are utilized.
- **Three-Tier Review Cards:** `renderReviewPanel` creates a deep clone (`localPlan`) of the plan returned by `createFillPlan()`. Green items show a filled chip; amber items show a reason chip and a *"Use this"* checkbox that toggles `planItem.approved`; red items render an editable `<input>` for manual entry. User edits update only `localPlan`.
- **Full-Plan Fill:** On "Fill form", the complete `localPlan` (green + amber + red) is passed to `window.FormFlow.fillFields(localPlan)`. The filler is responsible for deciding which items to actually fill and which to outline for the student.
- **Result Summary:** After `fillFields` resolves, counts are derived: `filled` from `result.filledCount`, `needsAttention` from amber items in `localPlan`, `missing` from red items. `result.errors`, if any, are displayed in an error box.
- **Stateful Undo Integration:** After filling, an "Undo fill" button is enabled based on `canUndo()`. Clicking it invokes `undoFill()`, restoring previous DOM field states, values, and outlines.
- **Zero Inline Styles:** All layout is provided via CSS classes in `widgetStyles.js` through `adoptedStyleSheets`. Drag-zone highlight uses the `.ff-dropzone-active` class toggle, never `style.borderColor`.

---

## 3. Judge Questions with Short Answers

**Q: Does FormFlow automatically fill or submit forms as soon as a document is uploaded?**  
**A:** Never. Uploaded documents only populate the student's local profile in `chrome.storage.local`. Form fields are only modified when the student reviews the matches and explicitly clicks "Fill form". FormFlow contains zero automated submission logic (`form.submit()`), keeping the student in complete control.

**Q: How does the review screen handle fields that were not found in uploaded documents?**  
**A:** Unmatched fields are flagged with a prominent red status chip ("Missing") and display a clear reason. The student can type the missing information directly into the field's input box; typing a value updates `localPlan` so the value is included in the form fill.

**Q: What happens if an uploaded document contains an unmasked 12-digit Aadhaar number?**  
**A:** `sanitizeExtractedField()` in `uploadChecks.js` detects any 12-digit digit sequence and replaces it with `'XXXX XXXX 1234'` in the display. The `id_number` key is blocked entirely. Furthermore, `background.js` enforces a secondary sanitization guard in `saveStoredProfile()`, guaranteeing that full Aadhaar numbers are never stored in `chrome.storage.local`.

**Q: Why is the FULL plan passed to fillFields instead of only green items?**  
**A:** The contract between UI and filler requires the UI to pass the full plan so the filler can outline red fields in the DOM, giving the student a visual prompt for every missing value. Filtering to green-only would leave those fields with no visual indicator.

---

## 4. What to Know Before the Judges
- **Three Tiers, Not Two:** The review panel now distinguishes green (auto-fill), amber (moderate confidence, user opts in), and red (manual entry), so students can make an informed decision for each borderline match.
- **Privacy by Default:** Confidence chips, field checkboxes, and Aadhaar masking all activate before any data reaches `saveProfile`. Students are never surprised by what was saved.
- **Immediate Undo:** If a form fill populates unwanted data or disrupts user input, clicking "Undo fill" instantly restores all fields to their prior values and outlines.
- **Memory Safety:** Files dropped into the upload zone are processed as ephemeral `ArrayBuffer` / `File` objects in memory and are discarded after extraction.
- **Safe DOM Standards:** All labels, extracted summaries, and card elements are built using `domUtil.el()`, guaranteeing that third-party form labels or AI extraction strings cannot execute XSS.

---

## 5. Security Checks Done and Judge Questions About Security

### Security Checks Done:
- **No Evaluation or Injection:** Zero use of `innerHTML`, `outerHTML`, `eval()`, or inline event handlers.
- **Pre-Flight Magic Byte Check:** Files are checked with `checkUpload(file)` before reading bytes.
- **Base64 Sanitization:** Strips data URI prefixes prior to background message dispatch.
- **Aadhaar Privacy Filter:** `sanitizeExtractedField` blocks `id_number` keys and masks 12-digit sequences to `'XXXX XXXX 1234'`.
- **User-Controlled Save:** Only checkboxes ticked by the student trigger `saveProfile`. Nothing is saved silently.
- **Zero Inline Styles:** Drag-zone activation uses CSS class toggling; no `element.style` writes in any new code.

### Judge Security Questions & Answers:
**Q: Can a malicious document trigger code execution during extraction?**  
**A:** No. Files are validated for magic numbers and decodability on the client, converted to raw base64, and sent to our private Node backend. The backend proxy validates payload boundaries before querying Gemini Vision. Gemini returns structured text, which is parsed and rendered purely through `textContent`.

**Q: Can a student's profile be overwritten with low-confidence AI hallucinations?**  
**A:** No. Each extracted field displays its confidence level as a chip. Fields with low confidence are shown with the chip, and the student can untick the checkbox to exclude them from `saveProfile`. Only explicitly ticked fields are saved.
