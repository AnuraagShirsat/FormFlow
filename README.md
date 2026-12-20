# FormFlow

FormFlow is a privacy-first Chrome Manifest V3 extension designed to help students easily and accurately fill complex scholarship and government application forms. 

Operating directly on application portals via an isolated Shadow DOM floating widget, FormFlow:
- **Scans form fields** and identifies required supporting documents.
- **Explains each field** in plain language across multiple languages (**English**, **Kannada**, and **Hindi**).
- **Extracts student data** from uploaded documents using Google Gemini Vision via a secure, private local Node.js proxy.
- **Provides a transparent review screen** highlighting fields by confidence (green = confident match, amber = needs user review, red = missing data) so students remain in full control.
- **Normalizes photo and signature uploads** to strictly meet portal file type and size constraints.
- **Fills forms strictly on demand**: Form fields are populated ONLY when the student explicitly clicks "Fill Form". **It never auto-submits any form.**

> **Privacy & Security Notice:** FormFlow requires **no login**, **no payments**, **no remote database**, and **no admin area**. The extension never contacts Gemini directly; all AI requests route through our Node proxy where API keys remain protected. All test data consists strictly of synthetic mock records labelled **SAMPLE**.

---

## Folder Owners

| Folder | Owner | Scope & Responsibility |
| :--- | :--- | :--- |
| `/extension/core` | **Anuraag** | Extension lifecycle, background service worker, storage, and proxy communication. |
| `/extension/ui` | **Himani** | Floating widget UI (Shadow DOM), multilingual explanations, review screen. |
| `/extension/filler` | **Kartik** | Form field scanning, profile data mapping, photo/signature normalizer, autofill engine. |
| `/backend` | **Ivan** *(Kartik owns `/backend/routes/extractDocument.js` only)* | Secure Node.js proxy holding Gemini API key, request validation, rate limiting. |
| `/contracts` | **Anuraag only** | JSON schemas, interface definitions, and request/response contracts. |
| `/mock-form` | **Himani** | Realistic mock scholarship and government portal forms for testing and demo. |
| `/fixtures` | **Kartik** | Sample test documents and synthetic assets labelled SAMPLE. |
| `/docs` | **Shared / Documentation** | Technical specs, judge Q&A guides, and security audit checklists. |
| `/scripts` | **Anuraag** | Development, testing, and contract verification scripts. |

---

## How to Load the Extension

1. Open Google Chrome and navigate to `chrome://extensions`.
2. Enable **Developer mode** using the toggle in the top-right corner.
3. Click the **Load unpacked** button.
4. Select the `extension` folder inside this repository:
   ```text
   /path/to/FormFlow/extension
   ```
5. The FormFlow icon will appear in your Chrome toolbar. When visiting supported scholarship or mock portals, the FormFlow floating widget will initialize.

---

## Deploying the backend

The extension talks to the hosted backend at `https://formflow-ef1p.onrender.com` by default (`extension/core/config.js`). To deploy your own instance on Render:

1. Create a new **Web Service** in the Render dashboard from [`render.yaml`](render.yaml).
2. In the Render dashboard environment settings, set:
   - `GEMINI_API_KEY`: your Google Gemini API key
   - `ALLOWED_ORIGIN`: `chrome-extension://<EXTENSION_ID>` (must match your loaded extension's ID in `chrome://extensions` **exactly**)
   - `GEMINI_MODEL` *(required)*: set `GEMINI_MODEL` to a current model from Google AI Studio that supports JSON output with a response schema
   - `GEMINI_FALLBACK_MODEL` *(optional)*: a second current model from Google AI Studio that supports JSON output with a response schema
3. Deploy and verify the health endpoint returns `{"ok":true}`:
   ```bash
   curl https://<RENDER_URL>/health
   ```

> **Production Notes:**
> - With `NODE_ENV=production`, the backend rejects any request without an `Origin` header (except `GET /health`), and `ALLOWED_ORIGIN` must match `chrome-extension://<EXTENSION_ID>` exactly.
> - **Free-tier cold start:** On Render's free tier, the first request after inactivity can take 30–60 seconds while the service wakes up.

---

## Local development (optional)

If you prefer to run the backend proxy locally instead of using the hosted service:

1. Navigate to the backend directory:
   ```bash
   cd backend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Set up the environment variables:
   ```bash
   cp ../.env.example .env
   ```
   Add your Gemini API key and configuration inside `backend/.env`:
   ```env
   GEMINI_API_KEY=
   GEMINI_MODEL=<current-model-supporting-json-schema>
   GEMINI_FALLBACK_MODEL=
   ALLOWED_ORIGIN=chrome-extension://<your-extension-id>
   PORT=5000
   RATE_LIMIT_PER_MIN=30
   ```
4. Start the proxy server:
   ```bash
   npm start
   ```
   The backend will start listening at `http://localhost:5000`.

---

## Pre-Push Security Verification

To safeguard against accidental leaks of API credentials or unauthorized environment files, all contributors must execute the automated secret scan prior to committing or pushing code:

```bash
node scripts/secret-scan.js
```

This dependency-free script inspects the repository and extension for Google API keys, OpenAI keys, unmasked Gemini keys, private key headers, and unapproved `.env` files. If any violation is detected, the script exits with code 1. See [SECURITY.md](file:///c:/GitHub%20Projects/FormFlow/docs/SECURITY.md) for full threat modeling.
