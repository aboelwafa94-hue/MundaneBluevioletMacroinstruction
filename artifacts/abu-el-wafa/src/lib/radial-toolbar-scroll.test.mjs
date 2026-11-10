import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

const appRoot = resolve(import.meta.dirname, '../..');

test('Huawei radial reveals one continuous tool list with arc drags and wheel input', async () => {
  const [component, settings, css] = await Promise.all([
    readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/pages/settings-center.tsx'), 'utf8'),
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
  assert.match(component, /radialToolScrollSteps\(\{ deltaX: gesture\.distance, threshold: 48 \}\)/);
  assert.match(component, /const mateEntries = \[\s*paletteEntry,\s*\.\.\.mainEntries,\s*\.\.\.shapeEntries,\s*\.\.\.utilityEntries,/);
  assert.match(component, /mateEntries\.slice\(normalizedMateScrollStart, normalizedMateScrollStart \+ mateVisibleCount\)/);
  assert.match(component, /setMateScrollStart\(\(current\) => Math\.max\(0, Math\.min\(mateMaxScrollStart, current \+ steps\)\)\)/);
  assert.match(component, /data-testid="radial-scroll-position"/);
  assert.match(component, /\{\(isMate \|\| page === 2\) && <>/);
  assert.match(component, /\{!isMate && <>\s*<button type="button" data-testid="radial-page-prev"/);
  assert.match(component, /: <span data-testid="radial-page-indicator" dir="ltr"/);
  assert.match(component, /isMate \? p\.presentation\.matepadRadialSize/);
  assert.match(settings, /testId="range-matepad-radial-size" label="الحجم الكلي لـ Huawei Radial"/);
  const utilityRailStart = component.indexOf('className="radial-utility-rail');
  const utilityMenuStart = component.indexOf('data-testid="radial-utility-menu"', utilityRailStart);
  assert.notEqual(utilityRailStart, -1);
  assert.notEqual(utilityMenuStart, -1);
  const utilityRail = component.slice(utilityRailStart, utilityMenuStart);
  assert.doesNotMatch(utilityRail, /data-testid="radial-page-(?:prev|next)"/);
  assert.match(css, /\.radial-matepad-c-ring\s*\{[^}]*touch-action:\s*pan-y;/s);
  assert.match(css, /\.radial-scroll-track\s*\{/);
});

test('classic radial does not receive Huawei swipe or wheel handlers', async () => {
  const component = await readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8');
  assert.match(component, /onPointerDown=\{isMate && open \? onMateRingPointerDown : undefined\}/);
  assert.match(component, /if \(!isMate \|\| !open \|\| !ring\) return/);
});
