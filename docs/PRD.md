# FormFlow — Product Requirements Document (PRD)

**Product:** FormFlow (Student Form Assistant Chrome MV3 Extension + Secure Proxy)  
**Target Users:** Students applying to Indian scholarship, exam, and government portals (e.g., SSP Karnataka, NSP, NTA, UPSC, IBPS, SSC)  
**Derived Strictly From:** Implemented codebase (`extension/`, `backend/`, `contracts/`, `mock-form/`, `fixtures/`)

---

## 1. Personas

1. **Student Applicant (Primary User):**
   - Needs to complete complex scholarship/government portals with unfamiliar terminology, strict document requirements, and rigid photo/signature pixel and KB limits.
   - May be more comfortable reading field guidance in **Kannada (`kn`)** or **Hindi (`hi`)** alongside **English (`en`)**.
   - Requires full control over personal data (local-only storage, clear-data button, explicit review before filling, never auto-submitting).
2. **Developer / Evaluator (Secondary User):**
   - Tests FormFlow against `mock-form/index.html` and `fixtures/` (including `fixtures/security/` adversarial payloads) in either offline dummy mode (`USE_DUMMY_DATA = true`) or live proxy mode (`USE_DUMMY_DATA = false`).

*Explicitly Absent Personas:* There are **no** administrators, reviewers, or multi-tenant workspace owners.

---

## 2. User Stories & Implemented Capabilities

### Epic A: Form Discovery & Multilingual Guidance
- **US-1 (On-Demand Activation):** As a student on a scholarship portal, I click the FormFlow toolbar icon to inject and toggle the floating widget without leaving the page (`background.js` -> `chrome.action.onClicked`).
- **US-2 (Safe Form Scanning):** As a student, FormFlow scans visible inputs, selects, textareas, radio groups, checkboxes, open Shadow Roots, and same-origin iframes—ignoring passwords, hidden fields, and existing values (`scanner.js`).
- **US-3 (Document Checklist):** As a student, I view the **Checklist** tab to see which supporting documents are required and why (`widget.js` -> `buildChecklistView`).
- **US-4 (Multilingual Field Explanations):** As a student, I switch between `EN`, `KN`, and `HI` in the widget header and expand any field in the **Fields** tab to read plain-language explanations, a `SAMPLE` example, and the source document (`widget.js` -> `buildFieldsView`, `switchLanguage`).

### Epic B: Document Upload & Local Profile Extraction
- **US-5 (Validated Document Upload):** As a student, I select a document type (`aadhaar`, `marksheet_10th`, `marksheet_12th`, `income_certificate`, `caste_certificate`) and drag-and-drop or choose a JPEG, PNG, or PDF up to 5 MB (`review.js` -> `renderUploadPanel`). Disguised executables, corrupt images, and oversized files are rejected client-side (`uploadChecks.js`) and server-side (`extractDocument.js`).
- **US-6 (AI Data Extraction & Local Merge):** As a student, extracted fields with confidence >= `0.5` are merged into my local `chrome.storage.local` profile (`formflow_profile_v1`), with Aadhaar strictly truncated to `aadhaarLast4` (`review.js`, `background.js`).
- **US-7 (Data Wipe):** As a student, I can click **Clear my data** in the widget header to immediately delete `formflow_profile_v1` from `chrome.storage.local` (`widget.js` -> `handleClearProfile`, `background.js` -> `clearStoredProfile`).

### Epic C: Review, Autofill & Undo
- **US-8 (Confidence-Scored Review Plan):** As a student on the **Review** tab, I see every scanned field mapped to my profile with a `green` (**Matched**) or `red` (**Missing**) chip and justification (`matcher.js` -> `createFillPlan`, `review.js` -> `renderReviewPanel`).
- **US-9 (Non-Destructive Inline Edits):** As a student, I can edit any value in the Review tab; edits update only the local fill plan (changing its chip to **Edited** / green) without mutating my saved profile (`review.js`).
- **US-10 (Explicit Fill & Red Highlighting):** As a student, clicking **Fill form** populates only `green` fields using framework-safe native setters (`input`/`change`/`blur` events), outlines `red` fields in `#ef4444`, and scrolls to the first missing field (`filler.js` -> `fillFields`).
- **US-11 (One-Click Undo):** As a student, I can click **Undo fill** to restore all modified fields and outlines to their exact pre-fill state (`filler.js` -> `undoFill`).

### Epic D: Photo & Signature Normalization
- **US-12 (Portal-Compliant Image Fixer):** As a student on the **Photo** tab, I select a target portal (`specs.json`, e.g. `ssp-karnataka`, `nsp-national`, `nta-jeemain`, `upsc-online`, `ibps-exam`, `ssc-cgl`), choose **Passport Photo** or **Signature**, upload an image, compare before/after previews (dimensions and KB), and download the EXIF-stripped JPEG (`imageFixer.js`, `imageFixerPanel.js`).

---

## 3. Functional & Non-Functional Requirements

### Functional Requirements
- **FR-1:** Support 10 `FormField` types (`text`, `email`, `tel`, `number`, `date`, `select`, `radio`, `checkbox`, `textarea`, `file`) up to 100 fields per page (`scanner.js`, `contract.json`).
- **FR-2:** Multilingual synonym matching in `matcher.js` (`SYNONYM_DICTIONARY`) covering English, Kannada transliterations (`hesaru`, `thande`, `thaayi`, `linga`, `varshika aadaya`, `vilasa`, `khata sankhye`), and Hindi transliterations (`naam`, `pita ka naam`, `mata ka naam`, `janma dinank`, `aamdani`, `pata`).
- **FR-3:** Format adaptation in `matcher.js` for HTML5 `YYYY-MM-DD` vs `DD/MM/YYYY` / `DD-MM-YYYY`, fuzzy `<select>` / radio option matching, and numeric stripping.
- **FR-4:** Progressive JPEG quality compression (`[0.92, 0.85, 0.75, 0.65, 0.55, 0.45, 0.35]`) with center-crop in `imageFixer.js`.

### Non-Functional Requirements
- **NFR-1 (Privacy):** Zero remote database, zero user login, zero server-side PII/document persistence.
- **NFR-2 (Security):** Closed Shadow DOM (`mode: 'closed'`), `textContent`-only DOM construction (`domUtil.js`), magic-byte file validation, prompt-injection-hardened Gemini Vision system instructions, `ALLOWED_ORIGIN` enforcement, and `secret-scan.js` CI/pre-push check.
- **NFR-3 (Resilience):** 30-second proxy timeout (`REQUEST_TIMEOUT_MS`), graceful offline dummy mode (`USE_DUMMY_DATA`), and no build-step dependencies for the extension.

---

## 4. Explicit Out-of-Scope Items (Intentionally Not Built)

Per `README.md` and `docs/SECURITY.md`:
- **User Accounts / Login / Sessions**
- **Payments / Billing / Subscriptions**
- **Remote Database / Cloud Sync of Student Profiles**
- **Admin Dashboard / Multi-Tenant Management**
- **Automatic Form Submission (`form.submit()`)**
- **Password or Hidden Field Scanning/Filling**
- **Full 12-Digit Aadhaar Storage**
