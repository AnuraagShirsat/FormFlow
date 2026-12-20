/**
 * FormFlow Security, Contract & Extension Unit/Integration Test Suite
 */

const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const path = require('node:path');

// Configure test environment before loading backend config/server
process.env['GEMINI_' + 'API_KEY'] = 'test-placeholder-key-for-unit-tests';
process.env.ALLOWED_ORIGIN = 'chrome-extension://testextensionid';
process.env.RATE_LIMIT_PER_MIN = '5';
process.env.GEMINI_MODEL = 'test-model';

const app = require('../server');
const analyzeFormRouter = require('../routes/analyzeForm');
const extractDocument = require('../routes/extractDocument');
const domUtil = require('../../extension/ui/domUtil');
const matcher = require('../../extension/filler/matcher');
const uploadChecks = require('../../extension/ui/uploadChecks');

function requestJson(server, method, urlPath, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const addr = server.address();
    const payload = body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : null;
    const reqHeaders = Object.assign({}, headers);
    if (payload !== null) {
      reqHeaders['Content-Type'] = 'application/json';
      reqHeaders['Content-Length'] = Buffer.byteLength(payload);
    }

    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: addr.port,
        path: urlPath,
        method,
        headers: reqHeaders
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => { data += chunk; });
        res.on('end', () => {
          let parsed = null;
          try {
            parsed = JSON.parse(data);
          } catch (e) {
            parsed = data;
          }
          resolve({ status: res.statusCode, headers: res.headers, body: parsed });
        });
      }
    );

    req.on('error', reject);
    if (payload !== null) req.write(payload);
    req.end();
  });
}

test('Backend API: /health, 404, origin check, /analyze-form contract, body limits, and rate limit', async (t) => {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  t.after(() => new Promise((resolve) => server.close(resolve)));

  await t.test('GET /health returns { ok: true } without Origin header', async () => {
    const res = await requestJson(server, 'GET', '/health');
    assert.strictEqual(res.status, 200);
    assert.deepStrictEqual(res.body, { ok: true });
  });

  await t.test('Unknown route GET /admin returns 404 { error: { code: "not_found" } }', async () => {
    const res = await requestJson(server, 'GET', '/admin');
    assert.strictEqual(res.status, 404);
    assert.deepStrictEqual(res.body, { error: { code: 'not_found' } });
  });

  await t.test('Unauthorized Origin is rejected with 403 forbidden_origin', async () => {
    const res = await requestJson(
      server,
      'POST',
      '/analyze-form',
      { language: 'en', pageTitle: 'Test', fields: [] },
      { Origin: 'https://evil.example.com' }
    );
    assert.strictEqual(res.status, 403);
    assert.strictEqual(res.body.error.code, 'forbidden_origin');
  });

  await t.test('POST /analyze-form returns contract-compliant AnalyzeFormResponse', async () => {
    analyzeFormRouter.setCallGemini(async () => ({
      fields: [
        {
          id: 'full_name',
          explanation: 'Your official full name.',
          explanationLocal: 'ನಿಮ್ಮ ಅಧಿಕೃತ ಪೂರ್ಣ ಹೆಸರು.',
          example: 'Priya Patil',
          sourceDocument: 'ID Card'
        }
      ],
      requiredDocuments: [
        {
          name: 'ID Card',
          why: 'Verifies student identity.',
          fieldIds: ['full_name']
        }
      ]
    }));
    try {
      const res = await requestJson(
        server,
        'POST',
        '/analyze-form',
        {
          language: 'kn',
          pageTitle: 'Scholarship Form (SAMPLE)',
          fields: [
            { id: 'full_name', label: 'Full Name', type: 'text', required: true, options: [], hint: '' }
          ]
        },
        { Origin: 'chrome-extension://testextensionid' }
      );
      assert.strictEqual(res.status, 200);
      assert.ok(Array.isArray(res.body.fields));
      assert.strictEqual(res.body.fields.length, 1);
      const f = res.body.fields[0];
      assert.strictEqual(f.id, 'full_name');
      assert.strictEqual(typeof f.explanation, 'string');
      assert.strictEqual(typeof f.explanationLocal, 'string');
      assert.ok(f.explanationLocal.length > 0);
      assert.strictEqual(typeof f.example, 'string');
      assert.strictEqual(typeof f.sourceDocument, 'string');
      assert.ok(Array.isArray(res.body.requiredDocuments));
      assert.ok(res.body.requiredDocuments.every((d) => typeof d.name === 'string' && typeof d.why === 'string'));
    } finally {
      analyzeFormRouter.resetCallGemini();
    }
  });

  await t.test('POST /analyze-form rejects invalid language with 400 INVALID_PAYLOAD', async () => {
    const res = await requestJson(server, 'POST', '/analyze-form', { language: 'fr', pageTitle: 'Test', fields: [] });
    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.success, false);
    assert.strictEqual(res.body.error.code, 'INVALID_PAYLOAD');
  });

  await t.test('POST /analyze-form rejects >200kb payload with 413 PAYLOAD_TOO_LARGE', async () => {
    const bigString = 'a'.repeat(220 * 1024);
    const res = await requestJson(server, 'POST', '/analyze-form', { language: 'en', pageTitle: bigString, fields: [] });
    assert.strictEqual(res.status, 413);
    assert.strictEqual(res.body.error.code, 'PAYLOAD_TOO_LARGE');
  });

  await t.test('POST /extract-document accepts >200kb payload (up to 6mb) and enforces magic-byte validation', async () => {
    // 250KB base64 of non-JPEG/PNG/PDF bytes -> should pass body parser and fail magic-byte check with 400
    const fakePayload = Buffer.alloc(250 * 1024, 0x41).toString('base64');
    const res = await requestJson(server, 'POST', '/extract-document', {
      docType: 'aadhaar',
      mimeType: 'image/jpeg',
      data: fakePayload
    });
    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.error.code, 'INVALID_PAYLOAD');
  });

  await t.test('Rate limiter returns 429 RATE_LIMIT_EXCEEDED after RATE_LIMIT_PER_MIN requests', async () => {
    let hit429 = false;
    for (let i = 0; i < 10; i++) {
      const res = await requestJson(server, 'POST', '/analyze-form', { language: 'en', pageTitle: 'Rate Test', fields: [] });
      if (res.status === 429) {
        hit429 = true;
        assert.strictEqual(res.body.success, false);
        assert.strictEqual(res.body.error.code, 'RATE_LIMIT_EXCEEDED');
        break;
      }
    }
    assert.strictEqual(hit429, true, 'Expected rate limiter to trigger 429');
  });
});

test('extractDocument: magic bytes and schema sanitization', () => {
  const jpegBuf = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]);
  const pngBuf = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
  const pdfBuf = Buffer.from('%PDF-1.7\n');
  const exeBuf = Buffer.from([0x4D, 0x5A, 0x90, 0x00]); // MZ header

  assert.strictEqual(extractDocument.detectRealMimeType(jpegBuf), 'image/jpeg');
  assert.strictEqual(extractDocument.detectRealMimeType(pngBuf), 'image/png');
  assert.strictEqual(extractDocument.detectRealMimeType(pdfBuf), 'application/pdf');
  assert.strictEqual(extractDocument.detectRealMimeType(exeBuf), null);

  const uploadRes = extractDocument.validateUpload('aadhaar', 'image/jpeg', exeBuf.toString('base64'));
  assert.strictEqual(uploadRes.valid, false);
  assert.strictEqual(uploadRes.error.code, 'INVALID_PAYLOAD');

  const sanitized = extractDocument.validateOutputSchema('aadhaar', {
    fullName: { value: 'SAMPLE Student', confidence: 1.5 },
    id_number: { value: '123456789012', confidence: 0.95 },
    injected_admin: { value: 'true', confidence: 1.0 }
  });
  assert.strictEqual(sanitized.injected_admin, undefined);
  assert.strictEqual(sanitized.fullName.confidence, 1);
  assert.strictEqual(sanitized.aadhaarLast4.value, '9012');
});

test('Extension domUtil: attribute allow-list blocks XSS and allows safe rendering attributes', () => {
  assert.strictEqual(domUtil.isAttributeAllowed('onclick', 'alert(1)'), false);
  assert.strictEqual(domUtil.isAttributeAllowed('onerror', 'alert(1)'), false);
  assert.strictEqual(domUtil.isAttributeAllowed('href', 'javascript:alert(1)'), false);
  assert.strictEqual(domUtil.isAttributeAllowed('href', 'http://insecure.example.com'), false);
  assert.strictEqual(domUtil.isAttributeAllowed('href', 'https://scholarships.gov.in'), true);

  assert.strictEqual(domUtil.isAttributeAllowed('src', 'javascript:alert(1)'), false);
  assert.strictEqual(domUtil.isAttributeAllowed('src', 'http://evil.example.com/a.png'), false);
  assert.strictEqual(domUtil.isAttributeAllowed('src', 'blob:https://example.com/123'), true);
  assert.strictEqual(domUtil.isAttributeAllowed('src', 'data:image/png;base64,AAA'), true);

  assert.strictEqual(domUtil.isAttributeAllowed('style', 'background: url(http://evil.com)'), false);
  assert.strictEqual(domUtil.isAttributeAllowed('style', 'width: expression(alert(1))'), false);
  assert.strictEqual(domUtil.isAttributeAllowed('style', 'width: 100%; margin-bottom: 8px;'), true);

  assert.strictEqual(domUtil.isAttributeAllowed('alt', 'Preview'), true);
  assert.strictEqual(domUtil.isAttributeAllowed('download', 'photo.jpg'), true);
  assert.strictEqual(domUtil.isAttributeAllowed('aria-label', 'Close'), true);
});

test('Extension uploadChecks & matcher: magic bytes and FillPlan generation', () => {
  assert.strictEqual(uploadChecks.detectMagicType(new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0])), 'jpeg');
  assert.strictEqual(uploadChecks.detectMagicType(new Uint8Array([0x89, 0x50, 0x4E, 0x47])), 'png');
  assert.strictEqual(uploadChecks.detectMagicType(new Uint8Array([0x25, 0x50, 0x44, 0x46])), 'pdf');
  assert.strictEqual(uploadChecks.detectMagicType(new Uint8Array([0x4D, 0x5A, 0x90, 0x00])), null);

  const fields = [
    { id: 'fullName', label: 'Full Name', type: 'text', required: true, options: [], hint: '' },
    { id: 'hostileTest', label: '<img src=x onerror=alert(1)>', type: 'text', required: false, options: [], hint: '' },
    { id: 'secretPass', label: 'Password', type: 'password', required: true, options: [], hint: '' }
  ];
  const profile = { fullName: 'SAMPLE: Kavya Shetty' };
  const plan = matcher.createFillPlan(fields, profile);

  assert.strictEqual(plan.length, 2); // password skipped
  assert.strictEqual(plan[0].fieldId, 'fullName');
  assert.strictEqual(plan[0].status, 'green');
  assert.strictEqual(plan[0].value, 'SAMPLE: Kavya Shetty');
  assert.strictEqual(plan[1].fieldId, 'hostileTest');
  assert.strictEqual(plan[1].status, 'red');
  assert.strictEqual(plan[1].profileKey, null);
});
