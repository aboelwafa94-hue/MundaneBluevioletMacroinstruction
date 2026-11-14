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

test('floating pen and hand switch stays distinct on PDF backgrounds and large enough for stylus use', () => {
  const start = workspace.indexOf('data-testid="button-pen-scroll-write-toggle"');
  const end = workspace.indexOf('</button>', start);
  const floatingModeButton = start >= 0 && end >= 0 ? workspace.slice(start, end) : '';
  const styles = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
  const handAsset = readFileSync(new URL('../assets/mode-switch/hand.png', import.meta.url));
  const penAsset = readFileSync(new URL('../assets/mode-switch/pen.png', import.meta.url));

  assert.ok(floatingModeButton, 'expected the separate floating pen/hand mode button');
  assert.match(floatingModeButton, /data-input-mode-button-pressed=\{inputModeButtonPressed \? 'true' : 'false'\}/);
  assert.match(floatingModeButton, /grid size-12/);
  assert.match(workspace, /import handModeIconUrl from '\.\.\/assets\/mode-switch\/hand\.png\?url'/);
  assert.match(workspace, /import penModeIconUrl from '\.\.\/assets\/mode-switch\/pen\.png\?url'/);
  assert.match(floatingModeButton, /<img[\s\S]*androidFingerWritingEnabled \? handModeIconUrl : penModeIconUrl[\s\S]*inputMode === 'write' \? penModeIconUrl : handModeIconUrl/);
  assert.match(floatingModeButton, /pointer-events-none size-8 object-contain/);
  for (const [name, asset] of [['hand', handAsset], ['pen', penAsset]]) {
    assert.equal(asset.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${name} icon must be a local PNG`);
    assert.equal(asset.readUInt32BE(16), 256, `${name} icon width`);
    assert.equal(asset.readUInt32BE(20), 256, `${name} icon height`);
    assert.equal(asset[25], 6, `${name} icon must include an alpha channel`);
  }
  assert.match(floatingModeButton, /bg-\[hsl\(var\(--petrol\)\)\] text-white/);
  assert.match(floatingModeButton, /bg-\[hsl\(221_46%_7%\)\] text-\[hsl\(var\(--gold\)\)\]/);
  assert.match(styles, /\.theme-chrome\.workspace-mode\[data-input-mode-button-pressed="true"\]\s*\{[^}]*background-color:\s*hsl\(var\(--petrol\)\) !important/s);
  assert.match(styles, /\.theme-chrome\.workspace-mode\[data-input-mode-button-pressed="false"\]\s*\{[^}]*background-color:\s*hsl\(221 46% 7%\) !important/s);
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
