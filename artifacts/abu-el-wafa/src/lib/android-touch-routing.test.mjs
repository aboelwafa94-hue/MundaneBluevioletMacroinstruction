import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const workspace = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
const inputMode = readFileSync(new URL('../hooks/use-input-mode.ts', import.meta.url), 'utf8');
const adapters = readFileSync(new URL('./input-adapters.ts', import.meta.url), 'utf8');
const annotation = readFileSync(new URL('../components/annotation-layer.tsx', import.meta.url), 'utf8');

test('Android input switch cycles three modes and retains the non-Android mode path', () => {
  assert.match(workspace, /data-testid="button-pen-scroll-write-toggle"/);
  assert.match(workspace, /if \(androidAutoInputRouting\) cycleAndroidInputMode\(\);\s*else switchInputMode\(inputMode === 'write' \? 'scroll' : 'write'\)/);
  assert.match(workspace, /data-android-touch-mode=\{androidAutoInputRouting \? \(androidFingerOnlyEnabled \? 'finger-only' : androidFingerWritingEnabled \? 'pen-and-finger' : 'pen-only'\) : undefined\}/);
  assert.match(inputMode, /nextAndroidInputMode\(androidInputModeFromPreferences\(androidInputPreferencesRef\.current\)\)/);
  assert.match(adapters, /if \(!androidAutoRouting\) return selectedMode/);
});

test('floating pen and hand switch stays distinct on PDF backgrounds and large enough for stylus use', () => {
  const start = workspace.indexOf('data-testid="button-pen-scroll-write-toggle"');
  const end = workspace.indexOf('</button>', start);
  const floatingModeButton = start >= 0 && end >= 0 ? workspace.slice(start, end) : '';
  const modeAssets = {
    handLight: readFileSync(new URL('../assets/mode-switch/hand-light.png', import.meta.url)),
    penLight: readFileSync(new URL('../assets/mode-switch/pen-light.png', import.meta.url)),
    handDark: readFileSync(new URL('../assets/mode-switch/hand-dark.png', import.meta.url)),
    penDark: readFileSync(new URL('../assets/mode-switch/pen-dark.png', import.meta.url)),
  };

  assert.ok(floatingModeButton, 'expected the separate floating pen/hand mode button');
  assert.match(floatingModeButton, /data-input-mode-button-pressed=\{inputModeButtonPressed \? 'true' : 'false'\}/);
  assert.match(floatingModeButton, /grid size-12/);
  assert.match(floatingModeButton, /rounded-full border-0 bg-transparent/);
  assert.match(floatingModeButton, /src=\{modeToggleIconUrl\}/);
  assert.match(floatingModeButton, /data-testid="status-floating-input-mode"/);
  assert.match(floatingModeButton, /androidFingerWritingEnabled && !androidFingerOnlyEnabled/);
  assert.match(workspace, /const modeToggleShowsHand = androidAutoInputRouting \? androidFingerOnlyEnabled : inputMode !== 'write'/);
  assert.match(workspace, /const androidFingerModeBadge = androidFingerOnlyEnabled[\s\S]*?androidFingerWritingEnabled \? t\('قلم \+ إصبع'/);
  assert.match(workspace, /theme === 'dark' \? handModeDarkIconUrl : handModeLightIconUrl/);
  assert.match(workspace, /theme === 'dark' \? penModeDarkIconUrl : penModeLightIconUrl/);
  assert.match(workspace, /const renderInputModeIcon = \(\) => \{[\s\S]*?if \(androidFingerOnlyEnabled\) return <Hand[\s\S]*?if \(!androidFingerWritingEnabled\) return <PenLine[\s\S]*?<PenLine className="size-3.5" \/>[\s\S]*?<Hand className="size-1.5" \/>/);
  for (const [name, asset] of Object.entries(modeAssets)) {
    assert.equal(asset.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${name} icon must be a local PNG`);
    assert.equal(asset.readUInt32BE(16), 256, `${name} icon width`);
    assert.equal(asset.readUInt32BE(20), 256, `${name} icon height`);
    assert.equal(asset[25], 6, `${name} icon must include an alpha channel`);
  }
});

test('Android touch setting persists locally and keeps the active-pen touch guard', () => {
  assert.match(inputMode, /writeAndroidInputPreferences\(window\.localStorage, next\)/);
  assert.match(inputMode, /shouldBlockTouchDuringStylusContact\(e\.pointerType, pen\.current !== null, androidAutoRouting\)/);
  assert.match(inputMode, /shouldDeferAndroidStylusGuardRelease\(pointerType, eventType, androidAutoRouting\)/);
  assert.match(inputMode, /ANDROID_STYLUS_CAPTURE_RECOVERY_MS/);
  assert.match(inputMode, /finishStylusPointer\(e\.pointerId, e\.pointerType, e\.type\)/);
  assert.match(inputMode, /const intervalMs = androidAutoRouting \? 16 : 34/);
  assert.match(inputMode, /if \(androidAutoRouting && previousCenter\)/);
  assert.match(inputMode, /queuePinchZoom\(factor, \{ clientX: center\.x, clientY: center\.y \}\)/);
  assert.match(inputMode, /zoomCallback\.current\?\.\(factor, point\)/);
  assert.match(inputMode, /shouldAllowPointerPanning\(/);
  assert.match(workspace, /androidFingerWritingEnabled=\{androidFingerWritingEnabled\}/);
  assert.match(workspace, /androidFingerWritingEnabled=\{p\.androidFingerWritingEnabled\}/);
  assert.match(workspace, /androidFingerOnlyEnabled=\{p\.androidFingerOnlyEnabled\}/);
  assert.match(adapters, /if \(androidFingerOnlyEnabled && pointerType === 'pen'\) return false/);
});

test('Android source changes only for accepted drawing pointers and keeps the profile fixed for a stroke', () => {
  assert.match(annotation, /if \(!canUseAnnotationPointerForPlatform\([\s\S]*?interactive,[\s\S]*?androidFingerOnlyEnabled,[\s\S]*?\)\) return;[\s\S]*?androidInputSourceForPointer/);
  assert.match(annotation, /drawingProfileSnapshot: drawingProfile/);
  assert.match(annotation, /const strokeProfile = g\.drawingProfileSnapshot \?\? drawingProfile/);
  assert.match(annotation, /penFactor\(ev, 1, strokeProfile\.pressureSensitivity\)/);
  assert.match(annotation, /finalizeDrawingStroke\(d, g, scale, penSettings, strokeProfile\)/);
});

test('two-finger Android gestures cancel finger ink but cannot interrupt active stylus ink', () => {
  const stylusGuard = inputMode.indexOf('if (shouldBlockTouchDuringStylusContact');
  const pinchStart = inputMode.indexOf('if (touches.current.size >= 2)', stylusGuard);
  assert.ok(stylusGuard >= 0 && pinchStart > stylusGuard,
    'active stylus contact must block touch before the pinch gesture starts');
  assert.match(inputMode.slice(stylusGuard, pinchStart), /blockedTouches\.current\.add\(e\.pointerId\);[\s\S]*?return;/);
  assert.match(inputMode, /if \(pointerMode === 'write'\) pointersToCancel\.add\(firstId\)/);
  assert.match(inputMode, /contact\.target\.dispatchEvent\(new PointerEvent\('pointercancel'/);
  assert.match(annotation, /const cancelPointer = \(e: React\.PointerEvent<SVGSVGElement>\) => \{[\s\S]*?draftRef\.current = null;[\s\S]*?setDraft\(null\)/);
  assert.match(inputMode, /setPinchZoomActive\(true\)/);
  assert.match(inputMode, /if \(!active\.panStarted && didAndroidTwoFingerPanCrossSlop\([\s\S]*?active\.startCenter\.x[\s\S]*?center\.x[\s\S]*?active\.samples = \[\{ at: now, x: 0, y: 0 \}\]/);
  assert.match(inputMode, /if \(active\.panStarted\) \{[\s\S]*?applyPointerPan\(surface, dx, dy, 1/);
  assert.match(inputMode, /shouldStartAndroidTwoFingerReleaseFling\(\{[\s\S]*?contactCount: touches\.current\.size,[\s\S]*?panStarted: active\.panStarted/);
  assert.doesNotMatch(inputMode, /active\.panStarted && !active\.pinchChanged/,
    'a real page pan should not lose momentum when the fingers also adjust zoom');
  assert.match(inputMode, /const isSyntheticCancel = e\.type === 'pointercancel' && preserveCancel\.current === e\.pointerId;\s*if \(!isSyntheticCancel\) \{\s*finishAndroidTwoFingerPan/);
});

test('pen input keeps every coalesced sample and batches SVG draft renders by frame', () => {
  assert.match(annotation, /getCoalescedEvents\?\.\(\)/);
  assert.match(annotation, /const scheduleDraftRender = \(next: AnnObj \| null\)/);
  assert.doesNotMatch(annotation, /if \(!androidAutoInputRouting\) \{\s*setDraft\(next\)/);
  assert.match(annotation, /draftRenderFrame\.current = requestAnimationFrame/);
  assert.match(annotation, /if \(!keepShapePreview\) \{[\s\S]*?scheduleDraftRender\(preview\)/);
  assert.match(annotation, /cancelScheduledDraftRender\(\);/);
});

test('screen touch shortcuts support Android and Windows without replacing pinch or three-finger taps', () => {
  assert.match(inputMode, /const screenTouchGesturesAvailable = androidAutoRouting \|\| windowsDesktopInput/);
  assert.match(inputMode, /if \(!screenTouchGesturesAvailable\) return;\s*const startedAt = performance\.now\(\)/);
  assert.match(inputMode, /beginScreenTouchContact\(e\.pointerId, e\.clientX, e\.clientY, touches\.current\.size\)/);
  assert.match(inputMode, /finishScreenTouchCandidate\(\)/);
  const beginTouch = inputMode.indexOf('beginScreenTouchContact(e.pointerId');
  const laterTouchCapture = inputMode.indexOf('if (blockedTouches.current.size)', beginTouch);
  assert.ok(beginTouch >= 0 && laterTouchCapture > beginTouch, 'later fingers must join the tap candidate before capture');
  assert.match(inputMode, /windowsDesktopInput && modeRef\.current === 'write'/);
  assert.match(inputMode, /const factor = pinchDistance\.current > 0 \? distance \/ pinchDistance\.current : null/);
  assert.match(workspace, /case 'fitPage': applyFitMode\('page'\); break/);
});
