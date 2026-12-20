# AGENTS.md — Working Rules for Coding Agents in FormFlow

This repository implements **FormFlow**, a privacy-first Chrome Manifest V3 extension with a stateless Node.js/Express backend proxy that helps students understand and fill scholarship and government application forms.

---

## 1. Repository Layout & Ownership Boundaries

| Path | Purpose | Primary Owner |
| :--- | :--- | :--- |
| `extension/manifest.json` | Chrome MV3 manifest (`activeTab`, `storage`, `scripting`) | Anuraag |
| `extension/core/` | `config.js`, `background.js` (SW), `content.js` (bridge), `scanner.js` (DOM/Shadow/iframe scanner) | Anuraag |
| `extension/filler/` | `matcher.js` (synonym matching & `FillPlanItem[]`), `filler.js` (DOM fill & undo), `specs.json` (portal photo/sig specs) | Kartik |
| `extension/ui/` | `domUtil.js`, `uploadChecks.js`, `dummyData.js`, `imageFixer.js`, `imageFixerPanel.js`, `review.js`, `widget.js`, `widgetStyles.js` | Himani |
| `backend/` | Express proxy (`server.js`, `lib/config.js`, `middleware/security.js`, `routes/analyzeForm.js`, `routes/extractDocument.js`) | Ivan (`extractDocument.js`: Kartik) |
| `contracts/` | `contract.json` (JSON Schema Draft-07) and `contract.md` (shared API/data contract) | Anuraag |
| `mock-form/` | `index.html` — synthetic scholarship test form with hostile XSS/prompt-injection test field | Himani |
| `fixtures/` | Synthetic `SAMPLE` documents (`.png`, `.pdf`), expected JSONs (`fixtures/expected/`), security test payloads (`fixtures/security/`) | Kartik |
| `scripts/` | `secret-scan.js` (pre-push secret scanner), `scanner-test.html` (standalone scanner harness) | Anuraag |
| `docs/` | Technical docs, canonical contract (`docs/contract.md`), security threat model (`SECURITY.md`), integration checklist (`INTEGRATION.md`) | Shared |

---

## 2. Local Setup, Run, Lint & Test Commands

### Backend Proxy (`backend/`)

#### Deploying the backend
- Create a Render Web Service from `render.yaml` (at the repo root).
- Set `GEMINI_API_KEY` and `ALLOWED_ORIGIN=chrome-extension://<EXTENSION_ID>` in the Render dashboard, then verify `https://<RENDER_URL>/health` returns `{"ok":true}`.
- `ALLOWED_ORIGIN` must match the extension ID in `chrome://extensions` exactly; when `NODE_ENV=production`, the backend rejects requests without an `Origin` header (except `GET /health`).
- Free-tier cold start: the first request after inactivity can take 30–60 seconds.

#### Local development (optional)
- **Node/npm setup:**
  ```powershell
  cd backend
  npm install
  Copy-Item ..\.env.example .env
  # Populate GEMINI_API_KEY in backend/.env (required at startup by backend/lib/config.js)
  ```
- **Start server** (listens on `PORT`, default `5000`):
  ```powershell
  npm start
  # Runs: node server.js
  ```
- **Run backend tests** (from `backend/`):
  ```powershell
  npm test
  # Runs: node --test test/**/*.test.js
  ```
  Or from repo root:
  ```powershell
  node --test backend/test/sanity.test.js backend/test/security.test.js
  ```

### Chrome Extension (`extension/`)
- **No build step:** All extension files are vanilla JS/JSON loaded directly.
- **Load unpacked:** Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select `extension/`.
- **Offline vs Live mode:** `extension/ui/widget.js` defaults `USE_DUMMY_DATA` to `true` (overridable via `window.FormFlow.USE_DUMMY_DATA = false`) so offline demo flows work without a running backend. Set to `false` when testing live proxy calls against `https://formflow-ef1p.onrender.com` (or a local backend).

### Security & Verification Scripts
- **Secret scan (run before every commit/push):**
  ```powershell
  node scripts/secret-scan.js
  ```
  Exits with code `1` if any Google API key, OpenAI-style secret key, non-empty Gemini API key assignment, private key header, or non-`.env.example` `.env*` file is present (see `scripts/secret-scan.js`).
- **Linting:** No ESLint/Prettier config or lint script is configured in `package.json` or `backend/package.json`.

---

## 3. Core Architectural & Security Invariants (DO NOT VIOLATE)

1. **Zero Auto-Submit:** Never call `form.submit()` or programmatically click submit buttons. Form population in `extension/filler/filler.js` (`fillFields`) must only occur after explicit user click on `"Fill form"` in `extension/ui/review.js`.
2. **Never Scan/Fill Passwords, Hidden Inputs, or Existing Values:**
   - `extension/core/scanner.js` (`isElementSkipped`) must always skip `type="password"`, `type="hidden"`, disabled/hidden elements, action buttons, and `#formflow-widget-host` / `[data-formflow-ui]`.
   - `scanner.js` must never read `.value` or `.checked` from target form controls.
   - `extension/filler/filler.js` (`isSafeElement`) must reject `password` and `hidden` inputs.
3. **Aadhaar Data Minimization (`aadhaarLast4` only):**
   - Full 12-digit Aadhaar numbers must **never** be persisted in `chrome.storage.local` or returned in `Profile`.
   - `extension/core/background.js` (`saveStoredProfile`), `extension/ui/review.js` (`processExtractionResults`), and `backend/routes/extractDocument.js` (`validateOutputSchema`) strip full Aadhaar numbers down to `aadhaarLast4`.
4. **Closed Shadow DOM & XSS-Safe DOM Construction:**
   - `extension/ui/widget.js` mounts exclusively inside `hostElement.attachShadow({ mode: 'closed' })` using `adoptedStyleSheets`.
   - Never use `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `eval()`, or `new Function()`. Construct UI nodes via `window.FormFlow.ui.el()` (`extension/ui/domUtil.js`), which uses `textContent` and an attribute allow-list (blocking `on*` handlers and non-`https:` `href`s).
5. **Stateless Backend Proxy & No Direct AI Calls from Extension:**
   - Extension must never hold `GEMINI_API_KEY` or call `generativelanguage.googleapis.com` directly.
   - `backend/` has no database, no login/sessions, no cookies, no payments, and no admin routes. Unknown routes return `404 { error: { code: "not_found" } }`.
6. **File Upload Defense-in-Depth:**
   - Client (`extension/ui/uploadChecks.js`) and server (`backend/routes/extractDocument.js`) both inspect magic bytes (`FF D8 FF` JPEG, `89 50 4E 47` PNG, `%PDF-` PDF) rather than trusting filename extensions or browser MIME types.
7. **No `web_accessible_resources` Exposure:**
   - `extension/manifest.json` intentionally omits `web_accessible_resources` so host pages cannot fingerprint or read extension assets (`filler/specs.json` is fetched by `background.js` via `GET_SPECS`; offline fixtures live in `extension/ui/dummyData.js`).

---

## 4. Non-Destructive Edit Rules & Where to Look First

- **Contract-first changes:** Before changing any message type, API payload, `FormField`, `Profile`, `FillPlanItem`, or `PortalSpecItem` shape, inspect [contracts/contract.json](file:///c:/GitHub%20Projects/FormFlow/contracts/contract.json) and [contracts/contract.md](file:///c:/GitHub%20Projects/FormFlow/contracts/contract.md).
- **Keep `backend/.env` out of Git:** Only `.env.example` may be committed. Never commit real keys or real student PII; all test fixtures must be synthetic and labelled `SAMPLE`.
- **Where to look before changing behavior:**
  - **Form scanning / Shadow DOM / iframe traversal:** [extension/core/scanner.js](file:///c:/GitHub%20Projects/FormFlow/extension/core/scanner.js)
  - **Extension message routing / `chrome.storage.local`:** [extension/core/background.js](file:///c:/GitHub%20Projects/FormFlow/extension/core/background.js)
  - **Content script injection order & `window.FormFlow` bridge:** [extension/core/background.js](file:///c:/GitHub%20Projects/FormFlow/extension/core/background.js#L151-L185), [extension/core/content.js](file:///c:/GitHub%20Projects/FormFlow/extension/core/content.js)
  - **Field matching & fill plan:** [extension/filler/matcher.js](file:///c:/GitHub%20Projects/FormFlow/extension/filler/matcher.js)
  - **DOM fill & undo:** [extension/filler/filler.js](file:///c:/GitHub%20Projects/FormFlow/extension/filler/filler.js)
  - **Widget UI, upload, review, photo fixer:** [extension/ui/widget.js](file:///c:/GitHub%20Projects/FormFlow/extension/ui/widget.js), [extension/ui/review.js](file:///c:/GitHub%20Projects/FormFlow/extension/ui/review.js), [extension/ui/imageFixerPanel.js](file:///c:/GitHub%20Projects/FormFlow/extension/ui/imageFixerPanel.js)
  - **Backend security & routes:** [backend/server.js](file:///c:/GitHub%20Projects/FormFlow/backend/server.js), [backend/middleware/security.js](file:///c:/GitHub%20Projects/FormFlow/backend/middleware/security.js), [backend/routes/analyzeForm.js](file:///c:/GitHub%20Projects/FormFlow/backend/routes/analyzeForm.js), [backend/routes/extractDocument.js](file:///c:/GitHub%20Projects/FormFlow/backend/routes/extractDocument.js)
