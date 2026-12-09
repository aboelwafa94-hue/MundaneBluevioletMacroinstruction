import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../pages/settings-center.tsx', import.meta.url), 'utf8');
test('smart dock handle starts a pointer drag immediately on touch/pen', () => {
  assert.match(src, /smart-dock-handle-\$\{index\}/);
  assert.match(src, /touchAction: 'none'/);
  assert.match(src, /pointerType === 'mouse'\) return/);
  assert.match(src, /setPointerCapture\(event\.pointerId\)/);
  assert.match(src, /draggable=\{!smartPointerDrag\}/);
  assert.match(src, /moveSmartDockEntry\(drag\.index, target\)/);
});
