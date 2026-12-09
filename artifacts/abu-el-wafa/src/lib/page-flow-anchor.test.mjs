import assert from 'node:assert/strict';
import test from 'node:test';
import {
  capturePageFlowGeometryAnchor,
  pageFlowGeometryScrollPosition,
} from './page-flow-anchor.ts';

test('geometry changes before the anchor page preserve its pixel offset', () => {
  const before = {
    horizontal: false,
    tops: [0, 900, 1800, 2700],
    lefts: [0, 0, 0, 0],
    ws: [600, 600, 600, 600],
    hs: [900, 900, 900, 900],
  };
  const anchor = capturePageFlowGeometryAnchor(before, 2192, 0, new Set([0, 1]));
  const after = {
    ...before,
    tops: [0, 750, 1500, 2400],
    hs: [750, 750, 900, 900],
  };
  assert.deepEqual(anchor, {
    anchorPage: 3,
    anchorOffset: 392 / 900,
    anchorOffsetPx: 392,
    horizontal: false,
    preserveFraction: false,
  });
  assert.equal(pageFlowGeometryScrollPosition(after, anchor), 1892);
});

test('a changed anchor page preserves its normalized position', () => {
  const before = {
    horizontal: false,
    tops: [0, 900],
    lefts: [0, 0],
    ws: [600, 600],
    hs: [900, 900],
  };
  const anchor = capturePageFlowGeometryAnchor(before, 450, 0, new Set([0]));
  const after = { ...before, hs: [1200, 900], tops: [0, 1200] };
  assert.equal(pageFlowGeometryScrollPosition(after, anchor), 600);
});

test('geometry anchors fall back to their fraction when the flow axis changes', () => {
  const before = {
    horizontal: false,
    tops: [0, 900],
    lefts: [0, 0],
    ws: [600, 600],
    hs: [900, 900],
  };
  const anchor = capturePageFlowGeometryAnchor(before, 450);
  const after = {
    horizontal: true,
    tops: [0, 0],
    lefts: [0, 700],
    ws: [700, 700],
    hs: [500, 500],
  };
  assert.equal(pageFlowGeometryScrollPosition(after, anchor), 350);
});
