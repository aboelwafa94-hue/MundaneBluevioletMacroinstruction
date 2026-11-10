import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

const appRoot = resolve(import.meta.dirname, '../..');

test('Huawei radial switches tool groups with swipes over the arc or tools and wheel input', async () => {
  const [component, css] = await Promise.all([
    readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/index.css'), 'utf8'),
  ]);
  assert.match(component, /onPointerDown=\{isMate && open \? onMateRingPointerDown : undefined\}/);
  assert.match(component, /shouldStartRadialSwipe\(\{[\s\S]*?pointerType: event\.pointerType,[\s\S]*?isIgnoredTarget,[\s\S]*?\}\)/);
  assert.match(component, /window\.addEventListener\('pointermove', onMove, true\)/);
  assert.match(component, /window\.addEventListener\('pointerup', onFinish, true\)/);
  assert.match(component, /onClickCapture=\{isMate && open \? onMateRingClickCapture : undefined\}/);
  assert.match(component, /radialSuppressClickRef\.current = true/);
  assert.match(component, /data-radial-ignore-swipe/);
  assert.match(component, /ring\.addEventListener\('wheel', onMateRingWheel, \{ passive: false \}\)/);
  assert.match(component, /radialToolPageStep\(\{ deltaX: gesture\.distance, threshold: 48 \}\)/);
  assert.match(component, /page === group \? 'bg-\[hsl\(var\(--gold\)\)\]'/);
  assert.match(component, /\{!isMate && <button type="button" data-testid="radial-page-prev"/);
  assert.match(component, /data-testid="radial-page-indicator"/);
  assert.match(css, /\.radial-matepad-c-ring\s*\{[^}]*touch-action:\s*pan-y;/s);
});

test('classic radial does not receive Huawei swipe or wheel handlers', async () => {
  const component = await readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8');
  assert.match(component, /onPointerDown=\{isMate && open \? onMateRingPointerDown : undefined\}/);
  assert.match(component, /if \(!isMate \|\| !open \|\| !ring\) return/);
});
