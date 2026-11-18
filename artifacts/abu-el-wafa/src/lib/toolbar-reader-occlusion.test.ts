import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  computeBottomDockReaderInset,
  computeToolbarReaderInsets,
  NO_TOOLBAR_READER_INSETS,
  observeToolbarPositionTransitions,
  restoreUninsetReaderRect,
  shouldReserveToolbarReaderSpace,
} from './toolbar-reader-occlusion';

const reader = { left: 0, top: 0, right: 1000, bottom: 700 };

describe('toolbar dock space applies to reader surfaces', () => {
  it('reserves space for PDF pages and both light and dark whiteboards', () => {
    assert.equal(shouldReserveToolbarReaderSpace('page', 'pdf'), true);
    assert.equal(shouldReserveToolbarReaderSpace('board', 'pdf'), true);
    assert.equal(shouldReserveToolbarReaderSpace('board', 'pptx'), true);
    assert.equal(shouldReserveToolbarReaderSpace('page', 'pptx'), false);
  });
});

describe('docked Floating Bar reader insets', () => {
  it('reserves only the covered edge for each dock direction', () => {
    assert.deepEqual(computeToolbarReaderInsets({
      dock: 'top', reader, toolbar: { left: 0, top: 10, right: 1000, bottom: 72 },
    }), { top: 72, right: 0, bottom: 0, left: 0 });
    assert.deepEqual(computeToolbarReaderInsets({
      dock: 'right', reader, toolbar: { left: 940, top: 100, right: 1000, bottom: 500 },
    }), { top: 0, right: 60, bottom: 0, left: 0 });
    assert.deepEqual(computeToolbarReaderInsets({
      dock: 'bottom', reader, toolbar: { left: 0, top: 650, right: 1000, bottom: 700 },
    }), { top: 0, right: 0, bottom: 50, left: 0 });
    assert.deepEqual(computeToolbarReaderInsets({
      dock: 'left', reader, toolbar: { left: 8, top: 100, right: 64, bottom: 500 },
    }), { top: 0, right: 0, bottom: 0, left: 64 });
  });

  it('does not reserve space for a floating, dragged, or non-overlapping bar', () => {
    const toolbar = { left: 20, top: 20, right: 300, bottom: 70 };
    assert.deepEqual(computeToolbarReaderInsets({ dock: 'float', reader, toolbar }), NO_TOOLBAR_READER_INSETS);
    assert.deepEqual(computeToolbarReaderInsets({ dock: 'top', reader, toolbar, dragging: true }), NO_TOOLBAR_READER_INSETS);
    assert.deepEqual(computeToolbarReaderInsets({
      dock: 'left', reader, toolbar: { left: 0, top: 720, right: 60, bottom: 780 },
    }), NO_TOOLBAR_READER_INSETS);
  });

  it('keeps a docked inset stable after the reader viewport has already shifted', () => {
    const toolbar = { left: 0, top: 0, right: 1000, bottom: 72 };
    const firstInsets = computeToolbarReaderInsets({ dock: 'top', reader, toolbar });
    const shiftedReader = { ...reader, top: reader.top + firstInsets.top };
    const restoredReader = restoreUninsetReaderRect(shiftedReader, firstInsets);

    assert.deepEqual(restoredReader, reader);
    assert.deepEqual(
      computeToolbarReaderInsets({ dock: 'top', reader: restoredReader, toolbar }),
      firstInsets,
    );
    assert.deepEqual(
      computeToolbarReaderInsets({ dock: 'float', reader: restoredReader, toolbar }),
      NO_TOOLBAR_READER_INSETS,
    );
  });

  it('limits the inset to the reader dimensions', () => {
    assert.deepEqual(computeToolbarReaderInsets({
      dock: 'top', reader, toolbar: { left: 0, top: -20, right: 1000, bottom: 900 },
    }), { top: 700, right: 0, bottom: 0, left: 0 });
  });

  it('remeasures only after the toolbar finishes moving between dock positions', () => {
    const toolbar = new EventTarget();
    let measures = 0;
    const stopObserving = observeToolbarPositionTransitions(toolbar, () => { measures += 1; });
    const transition = (propertyName: string) => {
      const event = new Event('transitionend');
      Object.defineProperty(event, 'propertyName', { value: propertyName });
      toolbar.dispatchEvent(event);
    };

    transition('opacity');
    transition('top');
    transition('left');
    assert.equal(measures, 2);

    stopObserving();
    transition('top');
    assert.equal(measures, 2);
  });
});

describe('bottom reader controls dock inset', () => {
  it('reserves the measured dock height and bottom safe-area gap in either collapse state', () => {
    const collapsedControls = { left: 12, top: 620, right: 138, bottom: 688 };
    const expandedControls = { left: 12, top: 540, right: 790, bottom: 688 };

    assert.equal(computeBottomDockReaderInset({
      controls: collapsedControls, reader, visible: true,
    }), 80);
    assert.equal(computeBottomDockReaderInset({
      controls: expandedControls, reader, visible: true,
    }), 160);
  });

  it('reserves no space when the dock is hidden, absent, or outside the reader edge', () => {
    assert.equal(computeBottomDockReaderInset({
      controls: { left: 12, top: 620, right: 138, bottom: 688 }, reader, visible: false,
    }), 0);
    assert.equal(computeBottomDockReaderInset({ controls: null, reader }), 0);
    assert.equal(computeBottomDockReaderInset({
      controls: { left: 12, top: 720, right: 138, bottom: 780 },
      reader,
    }), 0);
  });

  it('uses only horizontal reader panes actually covered by the dock', () => {
    assert.equal(computeBottomDockReaderInset({
      controls: { left: 12, top: 620, right: 400, bottom: 688 },
      reader: { left: 0, top: 0, right: 500, bottom: 700 },
    }), 80);
    assert.equal(computeBottomDockReaderInset({
      controls: { left: 12, top: 620, right: 400, bottom: 688 },
      reader: { left: 500, top: 0, right: 1000, bottom: 700 },
    }), 0);
  });

  it('measures the shared collapsed dock and applies its inset to reader layout', async () => {
    const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
    assert.match(workspace, /const findBottomDock = \(\) => document\.querySelector<HTMLElement>\(\s*'\[data-testid="fullscreen-reader-controls"\]'/);
    assert.match(workspace, /if \(bottomDock\) resizeObserver\.observe\(bottomDock\)/);
    assert.match(workspace, /bottomDock\.getClientRects\(\)\.length > 0/);
    assert.match(workspace, /computeBottomDockReaderInset\(\{ controls: bottomDockRect, reader: readerRect, visible: bottomDockVisible \}\)/);
    assert.match(workspace, /bottom: Math\.max\(floatingBarInsets\.bottom, bottomDockInset\)/);
    assert.match(workspace, /readerControls\.collapseLevel, shortcutOwner/);
    assert.match(workspace, /bottom: toolbarReaderInsets\.bottom/);
    assert.match(workspace, /setBox\(\(current\) => current\.w === width && current\.h === height/);
  });
});
