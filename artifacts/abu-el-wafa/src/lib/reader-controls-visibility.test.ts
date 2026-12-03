import assert from 'node:assert/strict';
import test from 'node:test';
import {
  nextFullscreenPageControlsLevel,
  nextReaderControlsVisibility,
  normalizeReaderControlsVisibility,
} from './reader-controls-visibility';

test('the fullscreen page-controls arrow cycles three stages and then collapses', () => {
  let level = nextFullscreenPageControlsLevel(0);
  assert.equal(level, 1, 'first tap shows zoom and fit');
  level = nextFullscreenPageControlsLevel(level);
  assert.equal(level, 2, 'second tap switches to the rotate tools');
  level = nextFullscreenPageControlsLevel(level);
  assert.equal(level, 0, 'third tap collapses everything');
  assert.equal(nextFullscreenPageControlsLevel(1), 2);
  assert.equal(nextFullscreenPageControlsLevel(2), 0);
});

test('non-PDF surfaces keep their two-stage zoom/collapse cycle', () => {
  assert.equal(nextFullscreenPageControlsLevel(0, true), 2);
  assert.equal(nextFullscreenPageControlsLevel(1, true), 0);
  assert.equal(nextFullscreenPageControlsLevel(2, true), 0);
});

test('the reader bar keeps its own three stages', () => {
  assert.deepEqual(nextReaderControlsVisibility({ collapseLevel: 0, collapseDirection: 'expand' }), { collapseLevel: 1, collapseDirection: 'expand' });
  assert.deepEqual(nextReaderControlsVisibility({ collapseLevel: 1, collapseDirection: 'expand' }), { collapseLevel: 2, collapseDirection: 'collapse' });
  assert.deepEqual(nextReaderControlsVisibility({ collapseLevel: 2, collapseDirection: 'collapse' }), { collapseLevel: 0, collapseDirection: 'expand' });
  assert.deepEqual(normalizeReaderControlsVisibility({}, true), { collapseLevel: 1, collapseDirection: 'expand' });
});
