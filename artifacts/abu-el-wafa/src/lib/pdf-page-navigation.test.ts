import assert from 'node:assert/strict';
import test from 'node:test';
import {
  arrowScrollStepDistance,
  hasReachedPageScrollTarget,
  shouldPreserveNativeSmoothPageNavigation,
  shouldUseSmoothPageJump,
} from './pdf-page-navigation';

test('arrow scrolling uses smaller steps and keeps held-key repeats gradual', () => {
  assert.equal(arrowScrollStepDistance({ viewportExtent: 1000, gain: 1 }), 120);
  assert.equal(arrowScrollStepDistance({ viewportExtent: 1000, gain: 1, repeated: true }), 84);
  assert.equal(arrowScrollStepDistance({ viewportExtent: 1000, gain: 1, presentationMode: true }), 144);
  assert.equal(arrowScrollStepDistance({ viewportExtent: 120, gain: 1 }), 48);
});

test('native smooth page navigation is not overwritten while its lock is active', () => {
  assert.equal(shouldPreserveNativeSmoothPageNavigation({
    smooth: true, targetIndex: 4, now: 120, lockUntil: 800,
  }), true);
  assert.equal(shouldPreserveNativeSmoothPageNavigation({
    smooth: false, targetIndex: 4, now: 120, lockUntil: 800,
  }), false);
  assert.equal(shouldPreserveNativeSmoothPageNavigation({
    smooth: true, targetIndex: null, now: 120, lockUntil: 800,
  }), false);
  assert.equal(shouldPreserveNativeSmoothPageNavigation({
    smooth: true, targetIndex: 4, now: 800, lockUntil: 800,
  }), false);
});

test('page scroll target completion allows a small sub-pixel tolerance', () => {
  assert.equal(hasReachedPageScrollTarget(100.5, 101), true);
  assert.equal(hasReachedPageScrollTarget(100, 104), false);
});

test('near PDF page jumps may animate while distant jumps remain immediate', () => {
  assert.equal(shouldUseSmoothPageJump(true, 450, 300), true);
  assert.equal(shouldUseSmoothPageJump(true, 1000, 300), false);
  assert.equal(shouldUseSmoothPageJump(false, 100, 300), false);
});
