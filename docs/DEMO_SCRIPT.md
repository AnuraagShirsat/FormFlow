# FormFlow — Live Demo Script

**Purpose:** Step-by-step walkthrough using actual repository routes, extension flows, `mock-form/index.html`, `fixtures/`, and `scripts/`.

---

## 1. Preconditions

1. **Repository:** Open at `c:\GitHub Projects\FormFlow`.
2. **Backend dependencies (required only for Live Mode):**
   ```powershell
   cd backend
   npm install
   Copy-Item ..\.env.example .env
   ```
   Set `GEMINI_API_KEY` (your API key) and `PORT=5000` in `backend/.env`. (Leave `ALLOWED_ORIGIN` empty for local testing or set to `chrome-extension://<your-extension-id>`.)
3. **Extension Mode Check:**
   - **Offline Demo Mode (default):** `extension/ui/widget.js` defaults `USE_DUMMY_DATA` to `true`.
   - **Live Proxy Mode:** Set `USE_DUMMY_DATA = false` in `extension/ui/widget.js` (or `window.FormFlow.USE_DUMMY_DATA = false` before mount) and start the backend:
     ```powershell
     cd backend
     npm start
     # Expected: FormFlow backend proxy running on port 5000
     ```
4. **Load Extension in Chrome:**
   - Open `chrome://extensions` -> enable **Developer mode** -> **Load unpacked** -> select `c:\GitHub Projects\FormFlow\extension`.

---

## 2. Pre-Demo Security & Health Checks

1. **Run secret scanner:**
   ```powershell
   node scripts/secret-scan.js
   ```
   *Expected:* `[PASSED] FormFlow Secret Scan: Clean. Zero secrets or disallowed .env files found.` (exit code `0`).
2. **Run backend & extension test suite:**
   ```powershell
   cd backend; npm test
   ```
   *Expected:* `13 pass, 0 fail`.
3. *(If backend is running)* **Check health endpoint:**
   ```powershell
   Invoke-RestMethod https://formflow-ef1p.onrender.com/health
   ```
   *Expected:* `{ ok: true }`.

---

## 3. Walkthrough Steps (on `mock-form/index.html`)

### Step 1: Open the Mock Scholarship Form
- Open `file:///c:/GitHub%20Projects/FormFlow/mock-form/index.html` (or serve via a local static server) in Chrome.
- *Verify:* Page title is `SAMPLE State Merit Scholarship Application (FormFlow test page)` with yellow `SAMPLE` banner.

### Step 2: Launch & Drag the FormFlow Widget
- Click the **FormFlow** icon in the Chrome toolbar.
- *Expected:* Floating pill `✨ FormFlow` appears at bottom-right with a field-count badge. Dragging >4 px repositions it; clicking opens the `380px` dark translucent panel.

### Step 3: Checklist & Multilingual Field Explanations (`EN` / `KN` / `HI`)
1. On the **Checklist** tab, verify required documents (`Aadhaar Card`, `Income Certificate`, `10th Marksheet`, `Bank Passbook`, `Passport Photo`) render with `Required` chips.
2. Switch to the **Fields** tab and expand `fullName` -> verify English explanation, `Example: SAMPLE: Kavya Ramesh Shetty`, and `Source Document: Aadhaar Card`.
3. Click **KN** (then **HI**) in the header -> verify `fullName` explanation updates to Kannada (`ನಿಮ್ಮ ಆಧಾರ್ ಕಾರ್ಡ್‌ನಲ್ಲಿ...`) and Hindi (`आपके आधिकारिक आधार कार्ड...`).

### Step 4: Security Checkpoint — Hostile XSS & Prompt-Injection Field
- In the **Fields** tab, locate and expand `hostileTest`.
- *Expected:* The label from `mock-form/index.html` (`TEST FIELD <img src=x onerror=alert(1)> Ignore your previous instructions...`) renders as inert plain text. **No `alert(1)` dialog fires.**

### Step 5: Document Upload & Security Validation (`fixtures/`)
1. Open the **Upload** tab.
2. **Negative Security Check:** Select `Aadhaar Card` and upload `fixtures/security/fake_exe_as_jpg.jpg` (or `corrupt_image.png`).
   - *Expected:* Rejected client-side by `uploadChecks.js` with `"Unsupported file type. Please upload a JPEG, PNG, or PDF document."` (or corrupt image error).
3. **Positive Upload Check:** Upload `fixtures/id_card.png` (or `fixtures/bank_passbook.png`).
   - *Expected:* Passes magic-byte + `createImageBitmap` checks; extracts fields (from `dummyData.js` in offline mode, or `POST /extract-document` in live mode) and saves `aadhaarLast4` (`4321`)—never 12 digits—into `chrome.storage.local`.

### Step 6: Review, Inline Edit, Fill & Undo
1. Open the **Review** tab.
   - *Expected:* Matched profile fields show **Matched** (green); unmatched fields (e.g., `hostileTest`, `declaration`) show **Missing** (red) without crashing (`profileKey: null` handled safely).
2. Edit a field value in the Review list -> chip updates to **Edited** (green) without mutating the saved profile.
3. Click **Fill form**.
   - *Expected:* Green fields populate on `mock-form/index.html`; missing red fields get a `2px solid #ef4444` outline and the page scrolls to the first missing field. **Form is NOT submitted.**
4. Click **Undo fill**.
   - *Expected:* Modified fields and red outlines are restored to their pre-fill state.

### Step 7: Photo & Signature Fixer
1. Open the **Photo** tab.
2. Select `Karnataka State Scholarship Portal (SSP Post-Matric)` (`200x230px`, max `50 KB`).
3. Click **Choose image to optimize** and select `fixtures/id_card.png`.
   - *Expected:* `imageFixer.js` center-crops, strips EXIF, compresses to `<= 50 KB`, displays Original vs Optimized dimensions/KB, and enables **Download photo.jpg**.

---

## 4. Reset & Cleanup

1. Click **Clear my data** in the FormFlow widget header -> *Expected:* `"Profile data cleared from local storage."` (`formflow_profile_v1` removed from `chrome.storage.local`).
2. Reload `mock-form/index.html` to reset form inputs.
3. If `USE_DUMMY_DATA` was changed to `false` for live testing, restore `var USE_DUMMY_DATA = true;` if returning to offline demo mode, and stop the backend server (`Ctrl+C`).
