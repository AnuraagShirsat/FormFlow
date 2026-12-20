/**
 * Unit Tests for Extension Pure Helpers:
 * - Photo/file field detection (widget.js)
 * - Required document to supported extract-document type mapping (review.js)
 * - Hostname spec matching and size-limit parsing from form field text (imageFixerPanel.js)
 */

const test = require('node:test');
const assert = require('node:assert');

const widget = require('../../extension/ui/widget');
const review = require('../../extension/ui/review');
const imageFixerPanel = require('../../extension/ui/imageFixerPanel');

test('widget.hasPhotoOrFileField detects file, photo, and signature fields only', () => {
  assert.strictEqual(typeof widget.hasPhotoOrFileField, 'function');

  assert.strictEqual(widget.hasPhotoOrFileField([]), false);
  assert.strictEqual(
    widget.hasPhotoOrFileField([
      { id: 'fullName', label: 'Full Name', type: 'text', hint: '' },
      { id: 'email', label: 'Email Address', type: 'email', hint: '' }
    ]),
    false
  );

  assert.strictEqual(
    widget.hasPhotoOrFileField([
      { id: 'docUpload', label: 'Upload Document', type: 'file', hint: '' }
    ]),
    true
  );

  assert.strictEqual(
    widget.hasPhotoOrFileField([
      { id: 'applicantPhoto', label: 'Passport Photo', type: 'text', hint: '200x230 px' }
    ]),
    true
  );
});

test('review.mapRequiredDocsToSupportedTypes maps requiredDocuments deterministically', () => {
  assert.strictEqual(typeof review.mapRequiredDocsToSupportedTypes, 'function');

  assert.deepStrictEqual(review.mapRequiredDocsToSupportedTypes([]), []);
  assert.deepStrictEqual(
    review.mapRequiredDocsToSupportedTypes([
      { name: 'College ID Card', why: 'Identity' },
      { name: 'Hostel Receipt', why: 'Proof of stay' }
    ]),
    []
  );

  const mapped = review.mapRequiredDocsToSupportedTypes([
    { name: 'Aadhaar Card', why: 'Identity' },
    { name: 'Annual Family Income Certificate', why: 'Eligibility' },
    { name: 'Class 10 / SSLC Marksheet', why: 'Marks' },
    { name: 'Aadhaar Card (Copy)', why: 'Duplicate should dedupe' }
  ]);

  assert.deepStrictEqual(
    mapped.map((d) => d.value),
    ['aadhaar', 'income_certificate', 'marksheet_10th']
  );
});

test('imageFixerPanel.findMatchingPortalSpec matches only exact sourceUrl hostname', () => {
  assert.strictEqual(typeof imageFixerPanel.findMatchingPortalSpec, 'function');

  const specs = [
    { id: 'ssp-karnataka', name: 'SSP', sourceUrl: 'https://ssp.postmatric.karnataka.gov.in' },
    { id: 'nsp-national', name: 'NSP', sourceUrl: 'https://scholarships.gov.in' }
  ];

  assert.strictEqual(imageFixerPanel.findMatchingPortalSpec(specs, 'custom-form.local'), null);
  assert.strictEqual(imageFixerPanel.findMatchingPortalSpec(specs, ''), null);

  const matched = imageFixerPanel.findMatchingPortalSpec(specs, 'scholarships.gov.in');
  assert.ok(matched);
  assert.strictEqual(matched.id, 'nsp-national');
});

test('imageFixerPanel.parsePhotoLimitsFromFields extracts dimensions and KB from label/hint', () => {
  assert.strictEqual(typeof imageFixerPanel.parsePhotoLimitsFromFields, 'function');

  assert.strictEqual(
    imageFixerPanel.parsePhotoLimitsFromFields([
      { id: 'fullName', label: 'Full Name', type: 'text', hint: '' }
    ]),
    null
  );

  const parsed = imageFixerPanel.parsePhotoLimitsFromFields([
    {
      id: 'photo',
      label: 'Passport Photo (200 x 230 px)',
      type: 'file',
      hint: 'JPEG only, max 50 KB, min 10 KB'
    }
  ]);

  assert.ok(parsed);
  assert.strictEqual(parsed.widthPx, 200);
  assert.strictEqual(parsed.heightPx, 230);
  assert.strictEqual(parsed.maxKB, 50);
  assert.strictEqual(parsed.minKB, 10);
});
