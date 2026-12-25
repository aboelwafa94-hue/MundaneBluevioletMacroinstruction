import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampToolbarToBounds,
  expandCompactToolbarForNormalView,
  mapToolbarDragOffset,
  normalizeToolbarPosition,
  resolveToolbarDragDrop,
  shouldExpandFloatingBarAfterDrop,
  toolbarDockAxis,
  toolbarBottomObstructionOffset,
  toolbarPositionStyle,
} from './toolbar-position';

test('drag anchor scales with a full-width dock shrinking to floating width', () => {
  assert.equal(mapToolbarDragOffset(500, 1_000, 420), 210);
  assert.equal(mapToolbarDragOffset(500, 1_000, 280), 140);
  assert.equal(mapToolbarDragOffset(0, 1_000, 420), 0);
  assert.equal(mapToolbarDragOffset(1_000, 1_000, 420), 420);
  assert.equal(mapToolbarDragOffset(1_200, 1_000, 420), 420);
  assert.equal(mapToolbarDragOffset(500, 0, 420), 210);
});

test('compact toolbar coordinates remain inside the available screen after resizing', () => {
  assert.deepEqual(clampToolbarToBounds({
    x: 900, y: 800, parentWidth: 800, parentHeight: 600,
    toolbarWidth: 240, toolbarHeight: 160, margin: 8,
  }), { x: 552, y: 432 });
  assert.deepEqual(clampToolbarToBounds({
    x: 120, y: 80, parentWidth: 800, parentHeight: 600,
    toolbarWidth: 240, toolbarHeight: 160, margin: 8,
  }), { x: 120, y: 80 });
  assert.deepEqual(clampToolbarToBounds({
    x: 20, y: 10, parentWidth: 120, parentHeight: 90,
    toolbarWidth: 240, toolbarHeight: 160, margin: 8,
  }), { x: 0, y: 0 });
});

test('Floating Bar uses vertical layout only for side docks', () => {
  assert.equal(toolbarDockAxis('left'), 'vertical');
  assert.equal(toolbarDockAxis('right'), 'vertical');
  assert.equal(toolbarDockAxis('top'), 'horizontal');
  assert.equal(toolbarDockAxis('bottom'), 'horizontal');
  assert.equal(toolbarDockAxis('float'), 'horizontal');
});

test('dropping a Floating Bar on an edge expands it, while free floating can stay collapsed', () => {
  for (const dock of ['top', 'bottom', 'left', 'right'] as const) {
    assert.equal(shouldExpandFloatingBarAfterDrop('compact', dock), true);
  }
  assert.equal(shouldExpandFloatingBarAfterDrop('compact', 'float'), false);
  assert.equal(shouldExpandFloatingBarAfterDrop('matepad', 'left'), false);
});

test('restoring the compact Floating Bar in normal view opens its saved collapsed state', () => {
  assert.deepEqual(expandCompactToolbarForNormalView({
    style: 'compact', collapsed: true, dock: 'float',
  }), { style: 'compact', collapsed: false, dock: 'float' });
  assert.deepEqual(expandCompactToolbarForNormalView({
    style: 'matepad', collapsed: true, dock: 'top',
  }), { style: 'matepad', collapsed: true, dock: 'top' });
});

test('default toolbar remains centered until the user moves it', () => {
  const state = normalizeToolbarPosition({ dock: 'top', x: 80, y: 80 });
  assert.equal(state.positioned, false);
  assert.deepEqual(toolbarPositionStyle(state, false), {
    top: 12, left: '50%', transform: 'translateX(-50%)',
  });
});

test('legacy saved custom coordinates are restored instead of recentered', () => {
  const state = normalizeToolbarPosition({ dock: 'top', x: 420, y: 12 });
  assert.equal(state.positioned, true);
  assert.deepEqual(toolbarPositionStyle(state, false), {
    top: 12, left: 'min(420px, calc(100% - 64px))',
  });
});

test('dropping near the top retains its horizontal position', () => {
  const state = resolveToolbarDragDrop({
    pointerX: 520, pointerY: 20, offsetX: 45, offsetY: 8,
    parentWidth: 1200, parentHeight: 800, toolbarWidth: 600, toolbarHeight: 48,
  });
  assert.deepEqual(state, { dock: 'top', x: 475, y: 12, positioned: true });
  assert.deepEqual(toolbarPositionStyle(state, true), {
    top: 48, left: 'min(475px, calc(100% - 64px))',
  });
});

test('left and right docks retain the manually chosen vertical position', () => {
  const left = normalizeToolbarPosition({ dock: 'left', x: 0, y: 190, positioned: true });
  const right = normalizeToolbarPosition({ dock: 'right', x: 800, y: 255, positioned: true });
  assert.deepEqual(toolbarPositionStyle(left, false), {
    left: 12, top: 'min(190px, calc(100% - 52px))',
  });
  assert.deepEqual(toolbarPositionStyle(right, false), {
    right: 16, top: 'min(255px, calc(100% - 52px))',
  });
});

test('free-floating toolbar retains both coordinates after normalization', () => {
  const state = normalizeToolbarPosition({ dock: 'float', x: 360, y: 140 });
  assert.equal(state.positioned, true);
  assert.deepEqual(toolbarPositionStyle(state, false), {
    left: 'min(360px, calc(100% - 64px))',
    top: 'min(140px, calc(100% - 52px))',
  });
});

test('bottom dock moves above overlapping fullscreen controls without changing saved placement', () => {
  const toolbar = { left: 200, top: 600, right: 700, bottom: 660 };
  const controls = { left: 12, top: 630, right: 250, bottom: 684 };
  const saved = { dock: 'bottom', x: 80, y: 80, positioned: false };

  assert.equal(toolbarBottomObstructionOffset({
    toolbar,
    obstruction: controls,
    gap: 12,
    safeTop: 8,
  }), 42);
  assert.deepEqual(saved, { dock: 'bottom', x: 80, y: 80, positioned: false });
});

test('bottom dock does not move when controls do not overlap horizontally or vertically', () => {
  const toolbar = { left: 280, top: 600, right: 780, bottom: 660 };
  assert.equal(toolbarBottomObstructionOffset({
    toolbar,
    obstruction: { left: 12, top: 630, right: 250, bottom: 684 },
  }), 0);
  assert.equal(toolbarBottomObstructionOffset({
    toolbar,
    obstruction: { left: 12, top: 670, right: 350, bottom: 710 },
  }), 0);
  assert.equal(toolbarBottomObstructionOffset({ toolbar, obstruction: null }), 0);
});

test('bottom dock returns the same temporary offset after it has already moved', () => {
  assert.equal(toolbarBottomObstructionOffset({
    toolbar: { left: 200, top: 558, right: 700, bottom: 618 },
    obstruction: { left: 12, top: 630, right: 250, bottom: 684 },
    currentOffset: 42,
  }), 42);
});
