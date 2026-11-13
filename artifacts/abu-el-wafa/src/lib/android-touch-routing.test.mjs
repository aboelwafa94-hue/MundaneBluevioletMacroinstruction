import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const workspace = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
const inputMode = readFileSync(new URL('../hooks/use-input-mode.ts', import.meta.url), 'utf8');
const adapters = readFileSync(new URL('./input-adapters.ts', import.meta.url), 'utf8');

test('Android floating mode button toggles finger writing and retains the non-Android mode path', () => {
  assert.match(workspace, /data-testid="button-pen-scroll-write-toggle"/);
  assert.match(workspace, /if \(androidAutoInputRouting\) toggleAndroidFingerWriting\(\);\s*else changeMode/);
  assert.match(workspace, /data-android-touch-mode=\{androidAutoInputRouting \? \(androidFingerWritingEnabled \? 'pen-and-touch' : 'pen-only'\) : undefined\}/);
  assert.match(adapters, /if \(!androidAutoRouting\) return selectedMode/);
});

test('Android touch setting persists locally and keeps the active-pen touch guard', () => {
  assert.match(inputMode, /writeAndroidInputPreferences\(window\.localStorage, next\)/);
  assert.match(inputMode, /shouldBlockTouchDuringStylusContact\(e\.pointerType, pen\.current !== null, androidAutoRouting\)/);
  assert.match(inputMode, /if \(androidAutoRouting && previousCenter\)/);
  assert.match(inputMode, /shouldAllowPointerPanning\(/);
  assert.match(workspace, /androidFingerWritingEnabled=\{androidFingerWritingEnabled\}/);
  assert.match(workspace, /androidFingerWritingEnabled=\{p\.androidFingerWritingEnabled\}/);
});

test('multi-finger shortcuts are Android-gated and do not replace the existing pinch path', () => {
  assert.match(inputMode, /if \(!androidAutoRouting\) return;\s*const startedAt = performance\.now\(\)/);
  assert.match(inputMode, /beginAndroidMultiTouchContact\(e\.pointerId, e\.clientX, e\.clientY, touches\.current\.size\)/);
  assert.match(inputMode, /finishAndroidMultiTouchCandidate\(\)/);
  assert.match(inputMode, /pinchDistance\.current > 0\) queuePinchZoom/);
  assert.match(workspace, /case 'fitPage': applyFitMode\('page'\); break/);
});
