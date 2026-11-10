import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

const appRoot = resolve(import.meta.dirname, '../..');

test('Huawei radial switches tool groups with blank-arc swipes and wheel input', async () => {
  const [component, css] = await Promise.all([
    readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/index.css'), 'utf8'),
  ]);
  assert.match(component, /onPointerDown=\{isMate && open \? onMateRingPointerDown : undefined\}/);
  assert.match(component, /event\.pointerType !== 'touch' \|\| !event\.isPrimary/);
  assert.match(component, /target\?\.closest\('button, \[data-radial-entry\]/);
  assert.match(component, /onPointerUp=\{isMate && open \? finishMateRingPointer : undefined\}/);
  assert.match(component, /onPointerCancel=\{isMate && open \? cancelMateRingPointer : undefined\}/);
  assert.match(component, /ring\.addEventListener\('wheel', onMateRingWheel, \{ passive: false \}\)/);
  assert.match(component, /radialToolPageStep\(\{ deltaX: gesture\.distance, threshold: 48 \}\)/);
  assert.match(component, /data-testid="radial-page-prev"/);
  assert.match(component, /data-testid="radial-page-next"/);
  assert.match(component, /data-testid="radial-page-indicator"/);
  assert.match(css, /\.radial-matepad-c-ring\s*\{[^}]*touch-action:\s*pan-y;/s);
});

test('classic radial does not receive Huawei swipe or wheel handlers', async () => {
  const component = await readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8');
  assert.match(component, /onPointerDown=\{isMate && open \? onMateRingPointerDown : undefined\}/);
  assert.match(component, /if \(!isMate \|\| !open \|\| !ring\) return/);
});
