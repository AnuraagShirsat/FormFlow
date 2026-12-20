const test = require('node:test');
const assert = require('node:assert/strict');
const domUtil = require('../../extension/ui/domUtil.js');

const {
  getNextSavedScrollTop,
  computeRestoredScrollTop,
  computeRevealCardScrollTop
} = domUtil;

test('same-tab restore returns saved scrollTop when within maxScroll', () => {
  const restored = computeRestoredScrollTop(240, 'fields', 'fields', 500, true);
  assert.equal(restored, 240);
});

test('tab change resets restored scrollTop to 0', () => {
  const restored = computeRestoredScrollTop(240, 'fields', 'checklist', 500, true);
  assert.equal(restored, 0);
});

test('saved scrollTop is clamped to maxScroll', () => {
  const restored = computeRestoredScrollTop(620, 'fields', 'fields', 380, true);
  assert.equal(restored, 380);
});

test('loading/error or missing body does not overwrite saved scrollTop', () => {
  const fakeLoadingBody = { scrollTop: 0 };
  assert.equal(getNextSavedScrollTop(275, fakeLoadingBody, false), 275);
  assert.equal(getNextSavedScrollTop(275, null, true), 275);

  const fakeContentBody = { scrollTop: 310 };
  assert.equal(getNextSavedScrollTop(275, fakeContentBody, true), 310);

  // Loading/error body also restores 0 instead of applying saved scroll
  assert.equal(computeRestoredScrollTop(275, 'fields', 'fields', 500, false), 0);
});

test('card fully or partially below viewport scrolls down just enough', () => {
  // Viewport shows [100, 400] (height 300). Card is at [360, 480] (height 120).
  // Minimum scroll to show bottom (480) is 480 - 300 = 180.
  const next = computeRevealCardScrollTop(100, 300, 360, 120);
  assert.equal(next, 180);
});

test('card already visible in viewport does not scroll', () => {
  // Viewport shows [100, 400]. Card is at [150, 270].
  const next = computeRevealCardScrollTop(100, 300, 150, 120);
  assert.equal(next, 100);
});

test('card taller than viewport aligns its top to top of viewport', () => {
  // Viewport height 300, current scroll 100. Card is at [250, 650] (height 400).
  const next = computeRevealCardScrollTop(100, 300, 250, 400);
  assert.equal(next, 250);
});
