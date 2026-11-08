import assert from 'node:assert/strict';
import test from 'node:test';
import {
  normalizeToolbarPosition,
  resolveToolbarDragDrop,
  toolbarPositionStyle,
} from './toolbar-position';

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
