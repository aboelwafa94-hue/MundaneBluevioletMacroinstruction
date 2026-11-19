import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

const source = await readFile(resolve(import.meta.dirname, '../components/annotation-layer.tsx'), 'utf8');

test('recognition runs after a completed pen stroke and keeps a reversible original', () => {
  assert.match(source, /const completed = finalizeDrawingStroke\(d, g, scale, penSettings, drawingProfile\);[\s\S]*?recognizeSmartShape\(completed\.points\)/);
  assert.match(source, /commitObjects\(\[\.\.\.objectsRef\.current, completed\]\);[\s\S]*?setTimeout\(\(\) => \{[\s\S]*?applyRecognizedShape\(completed, shape\)/);
  assert.match(source, /clearPendingShapeTimers\(\);\s*const \{ objects: objs/);
  assert.match(source, /setRestoreStroke\(\{ ids: \[converted\.id\], stroke \}\)/);
  assert.match(source, /onSelect\(\[converted\.id\]\);\s*onToolChange\('select'\)/);
});

test('finished shape tools select their new shape; empty selection taps return to the pen', () => {
  assert.match(source, /commitObjects\(\[\.\.\.objectsRef\.current, d\]\);\s*onSelect\(\[d\.id\]\);\s*onToolChange\('select'\)/);
  assert.match(source, /onSelect\(hit \? \[hit\.id\] : \[\]\);\s*if \(!hit\) onToolChange\('pen'\)/);
});

test('new angle annotations stay linked so rays, arc, and measurement update together', () => {
  assert.match(source, /id: uid\(\), type: 'angle', color: construction\.color/);
  assert.match(source, /geometryHandlePositions\(displaySelectedGeometry\)/);
  assert.match(source, /setAngleDegrees\(next, angleDegrees\)/);
  assert.match(source, /data-testid="editable-angle"/);
  assert.match(source, /data-testid="angle-measurement-label"/);
  assert.match(source, /fontSize={Math\.max\(7, metrics\.label\.fontSize \* 0\.78\)}/);
  assert.match(source, /fontFamily={TEXT_FONT} fill={color} fillOpacity={strokeOpacity}/);
  assert.match(source, /fill={angleConstruction\.color} fontSize={Math\.max\(7, anglePreviewMetrics\.label\.fontSize \* 0\.78\)}/);
  assert.doesNotMatch(source, /angle-live-measurement-bg|fill="#17212b" stroke="#fff"/);
  assert.match(source, /data-testid="angle-live-measurement"/);
});

test('selected geometry exposes rotation, fill, border, and angle controls', () => {
  assert.match(source, /data-testid=\{displaySelectedGeometry\.type === 'polyline' && displaySelectedGeometry\.crystal\s+\? 'geometry-3d-rotation-handle' : 'geometry-rotation-handle'\}/);
  assert.match(source, /data-testid="geometry-properties"/);
  assert.match(source, /aria-label="شفافية التعبئة"/);
  assert.match(source, /aria-label="نمط الحدود"/);
});
