# FormFlow — Technical Architecture

**Architecture Style:** Privacy-first Chrome Manifest V3 extension (vanilla JS, zero build step) + stateless Express.js security proxy to Google Gemini Vision.  
**Storage Model:** Client-side only (`chrome.storage.local`), zero remote databases, zero server sessions.

---

## 1. High-Level Topology

```mermaid
flowchart LR
  User["Student in Chrome"] --> Page["Host Portal / mock-form/index.html"]
  User --> Pill["FormFlow Floating Widget (Closed Shadow DOM)"]
  subgraph Extension["Chrome MV3 Extension (Isolated World)"]
    Pill --> UI["ui/widget.js, review.js, imageFixerPanel.js"]
    UI --> Scanner["core/scanner.js"]
    UI --> Matcher["filler/matcher.js"]
    UI --> Filler["filler/filler.js"]
    UI --> ImgFix["ui/imageFixer.js + uploadChecks.js"]
    UI <--> Bridge["core/content.js (window.FormFlow)"]
    Bridge <-->|"chrome.runtime.sendMessage"| SW["core/background.js (Service Worker)"]
    SW <--> LocalStore[("chrome.storage.local\nformflow_profile_v1")]
    SW --> Specs["filler/specs.json"]
  end
  SW -->|"HTTPS/HTTP POST + Origin header"| Proxy["backend/server.js (Express Proxy)"]
  Proxy --> Security["middleware/security.js"]
  Proxy --> Analyze["routes/analyzeForm.js"]
  Proxy --> Extract["routes/extractDocument.js"]
  Extract -->|"HTTPS + GEMINI_API_KEY"| Gemini["Google Gemini 1.5 Flash API"]
```

---

## 2. Module, Service & Route Map

### 2.1 Extension Core (`extension/core/`)
- `config.js`: Exposes `CONFIG` (`BACKEND_BASE_URL`, `REQUEST_TIMEOUT_MS: 30000`, `STORAGE_KEYS`, `DEFAULT_PROFILE`, `SUPPORTED_LANGUAGES`).
- `background.js`:
  - Listens on `chrome.action.onClicked` -> injects 13 candidate scripts in dependency order via `chrome.scripting.executeScript` -> sends `TOGGLE_WIDGET`.
  - Handles `GET_PROFILE`, `SAVE_PROFILE` (strips full Aadhaar to `aadhaarLast4`), `CLEAR_PROFILE`, `ANALYZE_FORM`, `EXTRACT_DOCUMENT`, `SCAN_FORM`, `GET_SPECS`.
  - Proxies AI calls via `callBackendProxy(endpoint, payload)` with `AbortController` timeout.
- `content.js`: Initializes `window.FormFlow` bridge (`sendToBackground`, `getProfile`, `saveProfile`, `clearProfile`, fallbacks for `scanForm`, `mountWidget`, `fillFields`) and listens for `TOGGLE_WIDGET` / `SCAN_FORM`.
- `scanner.js`: `window.FormFlow.scanForm()` recursively traverses `document`, open `shadowRoot`s, and same-origin `iframe`s; assigns `data-formflow-id`; skips `password`, `hidden`, `disabled`, buttons, and `#formflow-widget-host`; caps at 100 `FormField`s.

### 2.2 Extension Filler (`extension/filler/`)
- `matcher.js`: `createFillPlan(scannedFields, profile)` scores fields against `SYNONYM_DICTIONARY` (EN/KN/HI), enforces type compatibility, adapts dates/options/numbers, and outputs `FillPlanItem[]` (`status: 'green' | 'red'`).
- `filler.js`: `fillFields(plan)` locates targets (`id`, `name`, CSS selector), rejects `password`/`hidden`, sets values using native prototype descriptors (`HTMLInputElement.prototype` / `HTMLTextAreaElement.prototype` / `HTMLSelectElement.prototype`), dispatches bubbling `input`/`change`/`blur` events, outlines `red` fields in `#ef4444`, scrolls to first `red` field, and records `undoStack` for `undoFill()`.
- `specs.json`: Portal photo/signature dimension and KB specifications (`ssp-karnataka`, `nsp-national`, `nta-jeemain`, `upsc-online`, `ibps-exam`, `ssc-cgl`, `mock-scholarship-portal`, `generic-default`).

### 2.3 Extension UI (`extension/ui/`)
- `domUtil.js`: `window.FormFlow.ui.el()` safe DOM builder (`document.createElement`, `textContent`, attribute allow-list).
- `uploadChecks.js`: `checkUpload(file)` enforces `<= 5 MB`, magic bytes (`FF D8 FF`, `89 50 4E 47`, `%PDF`), and `createImageBitmap()` decodability.
- `imageFixer.js` & `imageFixerPanel.js`: Center-crops and re-encodes images onto HTML5 `<canvas>` as EXIF-stripped JPEGs across `QUALITY_STEPS = [0.92..0.35]` to meet portal `maxKB`.
- `review.js`: Renders Upload and Review tabs.
- `widget.js` & `widgetStyles.js`: Closed Shadow DOM container, draggable pill, 5-tab navigation, and `USE_DUMMY_DATA` toggle.
- `dummyData.js`: Offline synthetic `SAMPLE` fixtures (`analyzeForm` for `en`/`kn`/`hi`, `extractDocument`, `profile`).

### 2.4 Backend Proxy (`backend/`)
- `server.js`: Disables `x-powered-by`, sets `trust proxy: 1`, applies `helmet`, scopes JSON body limits (`6mb` for `/extract-document`, `200kb` for all other routes), applies `express-rate-limit` (`config.rateLimitPerMin`, skipping `/health`), mounts `verifyOrigin`, `GET /health`, `routes/analyzeForm.js`, `routes/extractDocument.js`, `notFoundHandler`, `errorHandler`.
- `lib/config.js`: Loads `.env` (backend or root), fails fast if `GEMINI_API_KEY` is missing, freezes `config`.
- `middleware/security.js`: `verifyOrigin` (enforces `ALLOWED_ORIGIN` and `NODE_ENV=production` `Origin` requirement), `notFoundHandler`, `errorHandler`.
- `routes/analyzeForm.js`: `POST /analyze-form` (currently a contract stub).
- `routes/extractDocument.js`: `POST /extract-document` (and `POST /`) validates upload (`MAX_DECODED_BYTES = 4 MB`, magic bytes), calls Gemini Vision using `process.env.GEMINI_MODEL` (default `gemini-1.5-flash`, with offline fixture fallback if no API key), and sanitizes output via `validateOutputSchema()`.

---

## 3. Request & Submission Lifecycles

### 3.1 Form Analysis & Fill Lifecycle
1. User clicks extension icon -> `background.js` injects scripts -> `widget.js: mountWidget()` -> `loadData()`.
2. `scanner.js: scanForm()` extracts `FormField[]` (no values, no passwords/hidden).
3. If `USE_DUMMY_DATA === false`, `background.js` sends `POST /analyze-form` -> `widget.js` renders **Checklist** and **Fields**.
4. User opens **Review** -> `matcher.js: createFillPlan(fields, profile)` -> user reviews/edits local copy -> clicks **Fill form** -> `filler.js: fillFields(approvedPlan)` populates `green` fields only and highlights `red` fields. Form is **never** auto-submitted.

### 3.2 Document Extraction Lifecycle
1. User selects `docType` and file in **Upload** -> `uploadChecks.js: checkUpload(file)` validates size, magic bytes, and bitmap decode.
2. `review.js` reads file as base64 (stripping `data:` prefix) -> sends `EXTRACT_DOCUMENT` to `background.js` -> `POST /extract-document`.
3. `extractDocument.js` re-validates magic bytes and size in-memory -> calls Gemini Vision with prompt-injection-hardened system instruction -> validates keys/regexes -> returns `{ docType, fields }`.
4. `review.js` merges fields with `confidence >= 0.5` into `chrome.storage.local` via `SAVE_PROFILE` (converting Aadhaar to `aadhaarLast4`).
