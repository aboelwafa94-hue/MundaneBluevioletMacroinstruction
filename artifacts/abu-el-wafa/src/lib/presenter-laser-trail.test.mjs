import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  appendLaserTrailPoint,
  laserTrailDurationMs,
  laserTrailPath,
  normalizeLaserTrailDurationSeconds,
  DEFAULT_PRESENTER_LASER_TRAIL_DURATION_SECONDS,
  MIN_PRESENTER_LASER_TRAIL_DURATION_SECONDS,
  MAX_PRESENTER_LASER_TRAIL_DURATION_SECONDS,
  PRESENTER_LASER_TRAIL_DURATION_MS,
} from './presenter-laser-trail.mjs';

const sourceRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const readSource = (path) => readFile(resolve(sourceRoot, path), 'utf8');

test('laser line remains for ten seconds after the pointer stroke ends', () => {
  assert.equal(PRESENTER_LASER_TRAIL_DURATION_MS, 10_000);
  assert.equal(DEFAULT_PRESENTER_LASER_TRAIL_DURATION_SECONDS, 10);
});

test('laser trail duration is adjustable and safely clamped to one through thirty seconds', () => {
  assert.equal(normalizeLaserTrailDurationSeconds(4), 4);
  assert.equal(laserTrailDurationMs(4), 4_000);
  assert.equal(normalizeLaserTrailDurationSeconds(0), MIN_PRESENTER_LASER_TRAIL_DURATION_SECONDS);
  assert.equal(normalizeLaserTrailDurationSeconds(90), MAX_PRESENTER_LASER_TRAIL_DURATION_SECONDS);
  assert.equal(normalizeLaserTrailDurationSeconds(Number.NaN), DEFAULT_PRESENTER_LASER_TRAIL_DURATION_SECONDS);
});

test('laser trail path keeps meaningful pointer movement and formats SVG points', () => {
  const points = [[10.04, 20.05]];
  const samePoints = appendLaserTrailPoint(points, 10.5, 20.5);
  assert.equal(samePoints, points);

  const next = appendLaserTrailPoint(points, 15.26, 25.24);
  assert.deepEqual(next, [[10.04, 20.05], [15.26, 25.24]]);
  assert.equal(laserTrailPath(next), 'M 10 20.1 L 15.3 25.2');
});

test('laser trail path rejects invalid coordinates and bounds very long strokes', () => {
  const points = [[0, 0]];
  assert.equal(appendLaserTrailPoint(points, Number.NaN, 2), points);

  let bounded = points;
  for (let x = 1; x <= 705; x += 1) bounded = appendLaserTrailPoint(bounded, x * 2, 0);
  assert.equal(bounded.length, 700);
  assert.equal(bounded[0][0], 0);
  assert.equal(bounded.at(-1)[0], 1410);
});

test('laser-line style is selectable after pointer activation and saved in pointer settings', async () => {
  const [remote, toolbar, settings, workspace, pointer] = await Promise.all([
    readSource('lib/remote.tsx'),
    readSource('components/floating-toolbar.tsx'),
    readSource('components/shortcut-settings.tsx'),
    readSource('pages/workspace.tsx'),
    readSource('components/presenter-pointer.tsx'),
  ]);
  assert.match(remote, /'laser-line'/);
  assert.match(remote, /!\['laser', 'laser-line', 'dot', 'ring', 'spotlight'\]\.includes\(p\.style\)/);
  assert.match(remote, /p\.trailDurationSeconds = normalizeLaserTrailDurationSeconds\(p\.trailDurationSeconds\)/);
  assert.match(toolbar, /const onPresenterIconClick = \(\) => \{\s*if \(p\.presenterOn\) \{\s*setFly\(\(current\) => current === 'pointer' \? null : 'pointer'\)/);
  assert.match(toolbar, /setFly\(null\);\s*p\.onTogglePresenter\(\)/);
  assert.match(toolbar, /value: 'laser-line', ar: 'خط ليزر'/);
  assert.match(toolbar, /input-\$\{testPrefix\}-pointer-size/);
  assert.match(toolbar, /function PresenterPointerOptionsPanel/);
  assert.match(toolbar, /PresenterPointerOptionsPanel p=\{p\} testPrefix="toolbar"/);
  assert.match(toolbar, /PresenterPointerOptionsPanel p=\{p\} testPrefix="radial"/);
  assert.match(toolbar, /input-\$\{testPrefix\}-pointer-trail-duration/);
  assert.match(toolbar, /\['eraser', 'pen', 'pencil', 'highlight', 'shape', 'color', 'width', 'quickColors', 'pointer'\]\.includes\(fly\)/);
  assert.match(toolbar, /radialToolSettings = \['pen', 'pencil', 'highlight', 'eraser', 'shape', 'color', 'width', 'quickColors'\]/);
  assert.doesNotMatch(toolbar, /button-radial-toggle-pointer/);
  assert.match(settings, /\['laser-line', 'خط ليزر', 'Laser line'\]/);
  assert.match(settings, /input-pointer-trail-duration/);
  assert.match(workspace, /presenterStyle=\{remote\.presenter\.style\}/);
  assert.match(workspace, /presenterTrailDurationSeconds=\{remote\.presenter\.trailDurationSeconds\}/);
  assert.match(pointer, /window\.addEventListener\('pointerdown', onDown, \{ passive: true, capture: true \}\)/);
  assert.match(pointer, /window\.addEventListener\('pointerup', onUp, \{ passive: true, capture: true \}\)/);
  assert.match(pointer, /presenter-laser-trail/);
  assert.match(pointer, /laserTrailDurationMs\(currentCfg\.trailDurationSeconds\)/);
});

test('selecting any tool turns off the active presenter pointer', async () => {
  const workspace = await readSource('pages/workspace.tsx');
  assert.match(workspace, /const stopPresenter = useCallback\(\(\) => \{\s*if \(!presenterOn && !remote\.presenter\.visible\) return;\s*setPresenterOn\(false\);\s*setPresenterInputSource\(null\);\s*remote\.setPresenter\(\{ visible: false \}\);/);
  assert.match(workspace, /const setTool = useCallback\(\(tool: Tool(?:,\s*temporarySelection = false)?\) => \{\s*setPersistentSelectionMode\(tool === 'select' && !temporarySelection\);[\s\S]*?const shouldExitPresenter = presenterOwnsActiveInput[\s\S]*?if \(tool === 'select'\) \{\s*if \(shouldExitPresenter\) stopPresenter\(\);\s*\} else if \(inputMode !== 'write' \|\| shouldExitPresenter\) \{\s*switchInputMode\('write'\);/);
  assert.match(workspace, /toolPen: \(\) => \{\s*if \(prefs\.tool === 'pen'\) \{\s*if \(presenterOwnsActiveInput \|\| \(!androidSourceScopedPresenter && remote\.presenter\.visible\)\) switchInputMode\('write'\);/);
});

test('Android mixed pen and finger mode assigns the laser to one pointer source', async () => {
  const [workspace, pointer] = await Promise.all([
    readSource('pages/workspace.tsx'),
    readSource('components/presenter-pointer.tsx'),
  ]);
  assert.match(workspace, /androidSourceScopedPresenter = androidAutoInputRouting && androidFingerWritingEnabled && !androidFingerOnlyEnabled/);
  assert.match(workspace, /setPresenterInputSource\(lastPresenterToggleSourceRef\.current\)/);
  assert.match(workspace, /pointerTypeFilter=\{presenterPointerTypeFilter\}/);
  assert.match(workspace, /presenter=\{presenterOn && !androidSourceScopedPresenter\}/);
  assert.match(pointer, /event\.pointerType === pointerTypeFilter/);
});

test('Smart Dock selects the active tool to exit presenter mode instead of only opening its options', async () => {
  const toolbar = await readSource('components/floating-toolbar.tsx');
  assert.match(toolbar, /case 'pen':[\s\S]*?if \(p\.presenterOn\) \{ p\.onTool\('pen'\); afterAction\(true\); \}/);
  assert.match(toolbar, /case 'highlight':[\s\S]*?if \(p\.presenterOn\) \{ p\.onTool\('highlight'\); afterAction\(true\); \}/);
  assert.match(toolbar, /case 'shapes':[\s\S]*?p\.onTool\(p\.shape\);\s*afterAction\(true\);/);
});
