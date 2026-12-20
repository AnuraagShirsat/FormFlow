# FormFlow System, API & Data Contract

**Version:** 1.0.0  
**Canonical Schema:** [contracts/contract.json](file:///c:/GitHub%20Projects/FormFlow/contracts/contract.json) (JSON Schema Draft-07) & [contracts/contract.md](file:///c:/GitHub%20Projects/FormFlow/contracts/contract.md)  
**Scope:** Authoritative contract between the Chrome MV3 extension (`/extension`) and the stateless Node.js/Express backend proxy (`/backend`), noting verified implementations and active discrepancies.

---

## 1. Auth, Session & Origin Access Contract

- **User Authentication / Sessions:** **None.** FormFlow intentionally has no login, no user accounts, no cookies, no JWTs, and no database (`backend/server.js`, `docs/SECURITY.md`).
- **Role / Admin Access:** **None.** There are no roles or admin routes. Unknown routes return `404` via `notFoundHandler` (`backend/middleware/security.js`):
  ```json
  { "error": { "code": "not_found" } }
  ```
- **Origin & CORS Enforcement (`backend/middleware/security.js` -> `verifyOrigin`):**
  - `GET /health` always bypasses origin checks and returns `200 { "ok": true }`.
  - If `ALLOWED_ORIGIN` is configured:
    - Requests with an `Origin` header not equal to `ALLOWED_ORIGIN` are rejected with `403`:
      ```json
      { "error": { "code": "forbidden_origin", "message": "Origin not allowed" } }
      ```
    - When `NODE_ENV === "production"`, requests without an `Origin` header are rejected with `403 { "error": { "code": "forbidden_origin", "message": "Origin header required" } }`.
  - Allowed origins receive `Access-Control-Allow-Methods: GET, POST, OPTIONS`, `Access-Control-Allow-Headers: Content-Type`, and `Vary: Origin`. `OPTIONS` returns `204`.
- **Rate Limiting:**
  - `express-rate-limit` is wired in `backend/server.js` using `config.rateLimitPerMin` (default `30` requests/minute per IP, skipping `GET /health`). Exceeding the limit returns `429`:
    ```json
    { "success": false, "error": { "code": "RATE_LIMIT_EXCEEDED", "message": "Too many requests. Please wait a minute and try again." } }
    ```
## 1. What It Does
The FormFlow contract establishes the authoritative interface boundary across all extension components and the Node.js backend proxy:
- Defines the `FormField` specification capturing inputs without collecting passwords, hidden inputs, or user values.
- Specifies API request/response payloads for `/analyze-form` (`explanation`, `explanationLocal`, `example`, `sourceDocument`, `requiredDocuments`) and `/extract-document`.
- Defines the canonical 21-key `Profile` schema persisted in `chrome.storage.local`, including the new keys: `state`, `district`, `rollNumber`, and `bankName`. Full 12-digit Aadhaar numbers are strictly forbidden (`aadhaarLast4` only).
- Defines the three-tier `FillPlanItem` specification: `status: "green" | "amber" | "red"`, including the optional `approved` boolean flag for amber items.
- Defines the full-plan execution contract for `window.FormFlow.fillFields(plan)`, returning `{ filledCount, skippedCount, missingCount, errors: [] }`.
- Defines internal Chrome runtime message types and standardized success/error reply envelopes.

---

## 2. How It Works Technically
- **JSON Schema Validation:** Defined in [contract.json](file:///c:/GitHub%20Projects/FormFlow/contracts/contract.json) conforming to JSON Schema Draft-07, supporting schema validation across backend routes and client scripts.
- **Specification Documentation:** Detailed in human-readable Markdown in [contract.md](file:///c:/GitHub%20Projects/FormFlow/contracts/contract.md) with types, constraints, descriptions, and synthetic sample objects.
- **Three-Tier Match Review:**
  - `"green"`: High confidence match; filled automatically when the student clicks "Fill form".
  - `"amber"`: Medium confidence match; requires student review, filled only when `approved === true`.
  - `"red"`: Missing or low confidence match; never filled, visibly outlined in red with automatic scroll to the first red field.
- **Full-Plan Return Contract:** `window.FormFlow.fillFields(plan)` receives the complete plan and returns `{ filledCount, skippedCount, missingCount, errors: [] }`. An item only increments `filledCount` if the element value actually changed.
- **Zero-Trust Data Minimization:** Restricts national identification strictly to `aadhaarLast4` (exactly 4 digits).

---

## 2. Configuration & Environment Variable Contract

Defined in `.env.example` and loaded by `backend/lib/config.js`:

| Variable | Required | Default | Behavior / Constraints |
| :--- | :--- | :--- | :--- |
| `GEMINI_API_KEY` | **Yes** | *(none)* | `backend/lib/config.js` calls `process.exit(1)` at startup if missing/empty. Never logged or exposed to extension. |
| `GEMINI_MODEL` | No | `gemini-1.5-flash` | Configured in `config.js` and read via `process.env.GEMINI_MODEL` in `extractDocument.js`. |
| `ALLOWED_ORIGIN` | No (prod recommended) | `""` | Exact origin string, e.g. `chrome-extension://<extension-id>`. Empty string disables origin restriction. |
| `PORT` | No | `5000` | Parsed as integer (`parseInt(..., 10)`). |
| `RATE_LIMIT_PER_MIN` | No | `30` | Parsed as integer in `config.js` and enforced by `express-rate-limit` in `backend/server.js`. |

Extension config (`extension/core/config.js`):
- `BACKEND_BASE_URL`: `'http://localhost:5000'`
- `PRODUCTION_BASE_URL`: `'https://formflow-backend.example.com'`
- `REQUEST_TIMEOUT_MS`: `30000` (30s `AbortController` timeout in `background.js`)
- `STORAGE_KEYS`: `{ PROFILE: 'formflow_profile_v1', SETTINGS: 'formflow_settings_v1' }`
- `SUPPORTED_LANGUAGES`: `['en', 'kn', 'hi']`

---

## 3. Core Data Schemas (`contracts/contract.json`)

### 3.1 `FormField` (Scanner Output -> `POST /analyze-form`)
- `additionalProperties: false`
- Required: `id`, `label`, `type`, `required`, `options`, `hint`
- Properties:
  - `id`: `string`, maxLength `64`
  - `label`: `string`, maxLength `200`
  - `type`: `"text" | "email" | "tel" | "number" | "date" | "select" | "radio" | "checkbox" | "textarea" | "file"`
  - `required`: `boolean`
  - `options`: `string[]`, maxItems `50`, item maxLength `100`
  - `hint`: `string`, maxLength `200`
- **Invariants:** Never includes `password` or `hidden` inputs; never includes existing user field values.

### 3.2 `Profile` (`chrome.storage.local` under `formflow_profile_v1`)
- `additionalProperties: false`
- Required keys (all nullable `string | null`): `fullName`, `fatherName`, `motherName`, `dob` (`^\d{4}-\d{2}-\d{2}$`), `gender` (`"Male" | "Female" | "Other" | null`), `category` (max 50), `annualIncome` (max 20), `aadhaarLast4` (`^\d{4}$`), `mobile` (`^[6-9]\d{9}$`), `email` (max 100), `address` (max 300), `pincode` (`^\d{6}$`), `bankAccount` (max 30), `ifsc` (`^[A-Z]{4}0[A-Z0-9]{6}$`), `course` (max 100), `institution` (max 150), `marks` (max 20).
- **Privacy Guarantee:** Full 12-digit Aadhaar is never stored; `background.js` (`saveStoredProfile`) converts `aadhaar` -> `aadhaarLast4`.

### 3.3 `FillPlanItem` (`matcher.js` -> `review.js` -> `filler.js`)
- `additionalProperties: false`
- Required: `fieldId` (`string`, max 64), `profileKey` (`string | null`, max 50), `value` (`string | number | boolean | null`), `confidence` (`number`, `0..1`), `status` (`"green" | "red"`), `reason` (`string`, max 300).

### 3.4 `PortalSpecItem` (`extension/filler/specs.json`)
- Required: `id`, `name`, `photo` (`{ widthPx, heightPx, maxKB, formats }`), `signature` (`{ widthPx, heightPx, maxKB, formats }`), `sourceUrl`, `lastVerified`, `verified`, optional `notes`.
**Q: What is the purpose of the new `amber` status in `FillPlanItem`?**  
**A:** In high-stakes scholarship applications, guessing values with moderate confidence can cause application rejection. The `amber` status flags fields that need human review (such as fuzzy name matches or document roll numbers). These fields are only populated if the student explicitly marks them `approved: true` in the review UI.

**Q: Why was `missingCount` added to the `fillFields` return shape?**  
**A:** Returning `{ filledCount, skippedCount, missingCount, errors: [] }` provides full transparency. The UI widget can display how many fields were filled, how many were skipped by the student, and how many are missing required data, giving students confidence in what was changed.

**Q: Why are `state`, `district`, `rollNumber`, and `bankName` included in the Profile schema?**  
**A:** Indian state and central scholarship portals (e.g. SSP Karnataka, NSP) require domicile state, district, academic roll number, and DBT bank name to disburse funds. Standardizing these 4 keys in the contract allows automatic mapping from marks cards and bank passbooks.

---

## 4. What to Know Before the Judges
- **Synthetic Sample Labeling:** Every sample value in `contract.json` and `contract.md` is explicitly labelled `(SAMPLE)`. Zero real PII exists in the repository.
- **Single Source of Truth:** Maintained by Anuraag under `/contracts`. Teammates submit proposed contract changes via `docs/contract-requests.md`.
- **Zero Auto-Submit:** FormFlow strictly forbids programmatic form submission (`form.submit()`); human agency is preserved.

---

## 4. Backend HTTP API Contract

### 4.1 `GET /health`
- **Response `200`:** `{ "ok": true }`

### 4.2 `POST /analyze-form`
- **Request (`AnalyzeFormRequest`):**
  - `language`: `"en" | "kn" | "hi"`
  - `pageTitle`: `string` (max 200)
  - `fields`: `FormField[]` (max 100)
- **Contract Response `200` (`AnalyzeFormResponse`):**
  - `fields`: `Array<{ id, explanation, explanationLocal, example, sourceDocument }>`
  - `requiredDocuments`: `Array<{ name, why }>`
- **Current Implementation (`backend/routes/analyzeForm.js`):**
  - Contract-compliant stub returning `{ fields: [{ id, explanation, explanationLocal, example, sourceDocument }], requiredDocuments: [{ name, why }] }` for `en`, `kn`, and `hi` (with `400 INVALID_PAYLOAD` for invalid `language` or non-array `fields`). Does not yet call Gemini API.

### 4.3 `POST /extract-document` (also mounted at `POST /` in `extractDocument.js`)
- **Request (`ExtractDocumentRequest`):**
  - `docType`: Contract allows `aadhaar | marksheet_10th | marksheet_12th | income_certificate | caste_certificate | photo | signature`. *(Implementation in `extractDocument.js` also permits `marksheet`, `bank_passbook`, `id_card`.)*
  - `mimeType`: `"image/jpeg" | "image/png" | "application/pdf"`
  - `data`: Base64-encoded file payload without `data:` URI prefix.
- **Validation & Lifecycle Guarantees (`extractDocument.js`):**
  - Pre-decode and post-decode size cap: `MAX_DECODED_BYTES = 4 * 1024 * 1024` (4 MB). `backend/server.js` scopes `express.json({ limit: '6mb' })` to `/extract-document` (4 MB decoded + base64 overhead) while keeping `200kb` on all other routes.
  - Magic-byte verification (`detectRealMimeType`) must match declared `mimeType`.
  - In-memory only; never written to disk; never logged.
  - Gemini Vision system prompt treats document strictly as untrusted data; output keys filtered by `ALLOWED_KEYS_BY_DOC_TYPE` and regex-validated (`FORMAT_PATTERNS`).
- **Response `200` (`ExtractDocumentResponse`):**
  - `{ docType: string, fields: { [key: string]: { value: string | number | null, confidence: number } } }`

---

## 5. Chrome Extension Internal Messaging Contract

Handled by `extension/core/background.js` (`chrome.runtime.onMessage`):

| Message `type` | Payload | Response |
| :--- | :--- | :--- |
| `GET_PROFILE` | *(none)* | `{ success: true, profile: Profile }` |
| `SAVE_PROFILE` | `{ updates: Partial<Profile> }` or `Partial<Profile>` | `{ success: true, profile: Profile }` |
| `CLEAR_PROFILE` | *(none)* | `{ success: boolean }` |
| `ANALYZE_FORM` | `AnalyzeFormRequest` | `{ success: true, data: AnalyzeFormResponse }` or `{ success: false, error }` |
| `EXTRACT_DOCUMENT` | `ExtractDocumentRequest` | `{ success: true, data: ExtractDocumentResponse }` or `{ success: false, error }` |
| `SCAN_FORM` | *(none; forwards to active tab)* | `{ success: true, fields: FormField[] }` or `{ success: false, error }` |
| `GET_SPECS` | *(none)* | `{ success: true, data: { specs: PortalSpecItem[] } }` or `{ success: false, error }` |
| *(unknown)* | — | `{ success: false, error: { code: 'UNKNOWN_MESSAGE_TYPE', message } }` |

Content script messages (`extension/core/content.js`):
- `TOGGLE_WIDGET` -> calls `window.FormFlow.mountWidget()`, replies `{ success: true, action: 'MOUNTED_OR_TOGGLED' }`.
- `SCAN_FORM` -> calls `window.FormFlow.scanForm()`, replies `{ success: true, fields }`.

---

## 6. Error Handling & Status Codes

- **Contract (`contracts/contract.json` -> `ErrorResponse`):** `{ success: false, error: { code: string, message: string } }`.
- **Actual Backend Middleware (`backend/middleware/security.js`):** Returns `{ error: { code, message? } }` for `403` (`forbidden_origin`), `404` (`not_found`), `400` (`bad_request` for malformed JSON), `500` (`internal_error`), and `{ success: false, error: { code: 'PAYLOAD_TOO_LARGE', message } }` for `413` (`entity.too.large`).
- **Actual `extractDocument.js`:** Returns `400 { error: { code: 'INVALID_PAYLOAD' | 'UNSUPPORTED_DOC_TYPE', message } }`, `502 { error: { code: 'AI_EXTRACTION_FAILED', message } }`, `500 { error: { code: 'INTERNAL_ERROR', message } }`.
- **Background Proxy Wrapper (`background.js` -> `callBackendProxy`):** Normalizes any non-2xx HTTP response or network/timeout failure (`REQUEST_TIMEOUT`, `NETWORK_ERROR`) into `{ success: false, error: { code, message } }`.

---

## 7. Design Rationale & Security Notes (Merged from Original `docs/contract.md`)

- **Aadhaar Last-4 Minimization:** Government portals only require the last 4 digits for DBT/UIDAI validation; `background.js`, `review.js`, and `extractDocument.js` strip full 12-digit numbers to `aadhaarLast4`.
- **Isolated Execution World:** Host webpage scripts cannot inspect `window.FormFlow` or `chrome.storage.local` because Chrome MV3 content scripts run in an isolated world.
- **Human-in-the-Loop Agency:** `fillFields(plan)` runs only on explicit `"Fill form"` click, populates only `status: "green"` items, and never calls `form.submit()`.
### Security Checks Done:
- **Schema Validation:** Validated `contract.json` syntax and draft-07 compatibility.
- **Password Exclusion Invariant:** Confirmed that passwords and hidden fields are excluded from `FormField`.
- **Aadhaar Regex Enforcement:** Verified that `aadhaarLast4` strictly enforces `^\d{4}$`.
- **Error Sanitization:** Universal error response shape guarantees zero stack traces or internal server error leaks.

### Judge Security Questions & Answers:
**Q: How does the contract prevent cross-site data theft?**  
**A:** The student profile contract stipulates storage exclusively in `chrome.storage.local`. The extension has no external sync API, no remote user database, and runs in an isolated extension world.

**Q: What prevents a prompt injection in form fields from overriding contract constraints?**  
**A:** The contract restricts string lengths (max 200 chars for labels, max 50 for options), and system prompts treat input text as passive data. The client review screen ensures the student reviews and approves values before they are written.
