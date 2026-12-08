import test from 'node:test';
import assert from 'node:assert/strict';
import {
  collapseWorkspacePane,
  splitPaneToCollapseFromPointer,
  splitRatioFromPointer,
} from './split-divider-ratio.mjs';

test('RTL side-by-side split follows the physical divider direction', () => {
  assert.equal(splitRatioFromPointer(0.2, 'vertical', 'rtl'), 0.8);
  assert.equal(splitRatioFromPointer(0.8, 'vertical', 'rtl'), 0.2);
});

test('LTR side-by-side split keeps its existing direction', () => {
  assert.equal(splitRatioFromPointer(0.2, 'vertical', 'ltr'), 0.2);
  assert.equal(splitRatioFromPointer(0.8, 'vertical', 'ltr'), 0.8);
});

test('top-and-bottom split is unaffected by RTL text direction', () => {
  assert.equal(splitRatioFromPointer(0.2, 'horizontal', 'rtl'), 0.2);
  assert.equal(splitRatioFromPointer(0.8, 'horizontal', 'rtl'), 0.8);
});

test('pointer positions stay within the supported pane size limits', () => {
  assert.equal(splitRatioFromPointer(-1, 'vertical', 'ltr'), 0.08);
  assert.equal(splitRatioFromPointer(2, 'vertical', 'ltr'), 0.92);
  assert.equal(splitRatioFromPointer(Number.NaN, 'vertical', 'ltr'), 0.5);
});

test('edge collapse follows the physical pane edge in RTL and LTR layouts', () => {
  assert.equal(splitPaneToCollapseFromPointer(0.01, 'vertical', 'ltr'), 'primary');
  assert.equal(splitPaneToCollapseFromPointer(0.99, 'vertical', 'ltr'), 'secondary');
  assert.equal(splitPaneToCollapseFromPointer(0.01, 'vertical', 'rtl'), 'secondary');
  assert.equal(splitPaneToCollapseFromPointer(0.99, 'vertical', 'rtl'), 'primary');
  assert.equal(splitPaneToCollapseFromPointer(0.01, 'horizontal', 'rtl'), 'primary');
  assert.equal(splitPaneToCollapseFromPointer(0.99, 'horizontal', 'rtl'), 'secondary');
  assert.equal(splitPaneToCollapseFromPointer(0.08, 'vertical', 'ltr'), null);
});

test('collapsing a pane keeps its document open and promotes the surviving view', () => {
  const layout = {
    openIds: ['primary-doc', 'secondary-doc'],
    primaryId: 'primary-doc',
    secondaryId: 'secondary-doc',
    activePane: 'secondary',
    mode: 'split',
    orientation: 'vertical',
    ratio: 0.35,
    syncScroll: false,
    syncZoom: false,
    maximizedPane: null,
  };
  const collapseSecondary = collapseWorkspacePane(layout, 'secondary');
  assert.equal(collapseSecondary.mode, 'single');
  assert.equal(collapseSecondary.primaryId, 'primary-doc');
  assert.equal(collapseSecondary.secondaryId, null);
  assert.deepEqual(collapseSecondary.openIds, ['primary-doc', 'secondary-doc']);

  const collapsePrimary = collapseWorkspacePane(layout, 'primary');
  assert.equal(collapsePrimary.primaryId, 'secondary-doc');
  assert.equal(collapsePrimary.primaryViewSource, 'secondary');
  assert.deepEqual(collapsePrimary.openIds, ['primary-doc', 'secondary-doc']);
});
