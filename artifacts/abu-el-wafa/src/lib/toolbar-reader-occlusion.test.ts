import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFile } from 'node:fs/promises';
import {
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
  it('fits a side-docked PDF to the reader width without an extra normal-mode gap', async () => {
    const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
    assert.match(workspace, /const hasSideDockedToolbar = toolbarReaderInsets\.left > 0 \|\| toolbarReaderInsets\.right > 0;/);
    assert.match(workspace, /const fillsContinuousPdfReader = layer === 'page'[\s\S]*?activeTurnMode === 'continuous'[\s\S]*?const horizontalInset = fillsContinuousPdfReader \|\| isFs \|\| hasSideDockedToolbar \? 0 : 24;/);
    assert.match(workspace, /const horizontalFitInset = isFullscreenPptx \|\| hasSideDockedToolbar \? 0 : 24;/);
    assert.match(workspace, /const horizontalFitInset = fit === 'width' \|\| isFs \? 0 : 24;[\s\S]*?viewportWidth: Math\.max\(1, box\.w - horizontalFitInset\)[\s\S]*?continuous\.totalWidth \+ horizontalFitInset/);
    assert.match(workspace, /normalContinuousPdfFitWidth[\s\S]*?bg-\[#e8eaed\]/);
  });

  it('keeps fullscreen PDF gutters light and the page slot backed by white', async () => {
    const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
    assert.match(workspace, /const isPdfFullscreen = isFs && layer === 'page' && meta\?\.kind === 'pdf';/);
    assert.match(workspace, /isPdfFullscreen && 'bg-\[#e8eaed\]'/);
    assert.match(workspace, /isPdfFullscreen \|\| normalContinuousPdfFitWidth \? 'bg-\[#e8eaed\]' : 'bg-background'/);
    assert.match(workspace, /isPdfPageSurface && 'bg-white'/);
  });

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

describe('fullscreen reader controls overlay', () => {
  it('keeps the collapsing bar over the page without reserving reader space', async () => {
    const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
    assert.doesNotMatch(workspace, /computeBottomDockReaderInset|findBottomDock/);
    assert.match(workspace, /const insets: ToolbarReaderInsets = floatingBarInsets/);
    assert.match(workspace, /data-testid="fullscreen-reader-controls"/);
    assert.doesNotMatch(workspace, /readerControls\.collapseLevel, shortcutOwner/);
    assert.match(workspace, /onInputMode=\{switchInputMode\}/);
    assert.match(workspace, /const switchInputMode = useCallback\(\(next: InputMode\) => \{\s*stopPresenter\(\);[\s\S]*?changeMode\(next\);/);
    assert.match(workspace, /const stopPresenter = useCallback\(\(\) => \{[\s\S]*?remote\.setPresenter\(\{ visible: false \}\);/);
    assert.doesNotMatch(workspace, /scrollSnapStop:/);
    assert.match(workspace, /bottom: toolbarReaderInsets\.bottom/);
    assert.match(workspace, /setBox\(\(current\) => current\.w === width && current\.h === height/);
  });
});
