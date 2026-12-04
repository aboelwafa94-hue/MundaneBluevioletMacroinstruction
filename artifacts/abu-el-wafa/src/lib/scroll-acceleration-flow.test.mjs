import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const inputMode = await readFile(new URL('../hooks/use-input-mode.ts', import.meta.url), 'utf8');
const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
const settingsCenter = await readFile(new URL('../pages/settings-center.tsx', import.meta.url), 'utf8');
const scrollDialog = await readFile(new URL('../components/scroll-settings-dialog.tsx', import.meta.url), 'utf8');

test('quick finger drags accumulate acceleration while pinch panning keeps its previous cap', () => {
  assert.match(inputMode, /drag\.burst = gestureBurst\(drag\.burst, Math\.hypot\(dx, dy\), elapsed\)/);
  assert.match(inputMode, /gestureBoost\(Math\.hypot\(dx, dy\), elapsed, settings\.acceleration, drag\.burst\)/);
  assert.match(inputMode, /applyPointerPan\(e\.currentTarget, dx, dy, appliedGain, panLocked, panBounds\.current\)/);
  assert.match(inputMode, /gestureBoost\(Math\.hypot\(dx, dy\), elapsed, settings\.acceleration, 0, 1\.45\)/);
});

test('wheel scrolling uses the same faster acceleration and both settings panels explain repeated swipes', () => {
  assert.match(workspace, /gestureBoost\(dx, elapsed, settings\.acceleration, wheelBurstRef\.current\)/);
  assert.match(settingsCenter, /السحبة السريعة تقطع صفحات أكثر، وتزداد السرعة مع تتابع السحبات/);
  assert.match(scrollDialog, /السحبة السريعة تقطع صفحات أكثر، وتزداد السرعة مع تتابع السحبات/);
  assert.match(scrollDialog, /سحب الإصبع والقلم في وضع التمرير/);
});
