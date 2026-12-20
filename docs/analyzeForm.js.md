# Documentation: `backend/routes/analyzeForm.js`

## 1. What it does
`analyzeForm.js` manages the `POST /analyze-form` endpoint. It sanitizes the incoming scanned field metadata (`id`, `label`, `type`, `required`, `options`, `hint`, and `pageTitle`), calls the Gemini REST API (`GEMINI_MODEL` via `x-goog-api-key` header) with a hardened system instruction and JSON response schema, validates and sanitizes the response with `zod`, and returns `AnalyzeFormResponse` (`{ fields, requiredDocuments }`). If `fields` is empty, it returns `{ fields: [], requiredDocuments: [] }` without calling Gemini. On Gemini failure, timeout, or invalid output, it returns `503 ANALYSIS_UNAVAILABLE`.

## 2. How it works technically
- **Express Router:** Exports an Express router mounted on the root application path, with `setCallGemini` / `resetCallGemini` hooks for unit testing.
- **Prompt-Injection Hardening:** Passes `pageTitle` and `fields` strictly as JSON data in the user turn and instructs the model to treat them as untrusted data. Strips `<`, `>`, and control characters from all output strings, drops unknown or duplicate field IDs, and drops `requiredDocuments` that do not reference a real requested field ID.
- **Zero State / Zero Storage:** Operates completely in-memory with zero side effects, database queries, or persistent disk writes, and never logs request bodies or the API key.

## 3. Judge questions with short answers
- **Q: What data does `/analyze-form` return to the student?**
  - **A:** It returns plain-language field explanations in English (and Kannada or Hindi when requested), format-appropriate examples (restricted to real `options` for select/radio fields), the source document when applicable, and a checklist of required documents derived strictly from the scanned fields.
- **Q: Is any personal student data handled or stored in this endpoint?**
  - **A:** No. The endpoint receives only form metadata (`id`, `label`, `type`, `required`, `options`, `hint`, `pageTitle`) and never receives or stores personal student values or profile data.
