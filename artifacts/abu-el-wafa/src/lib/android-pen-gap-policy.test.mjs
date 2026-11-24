import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

const appRoot = resolve(import.meta.dirname, '../..');

test('fast Android stylus event gaps do not split ink while the desktop guard remains', async () => {
  const annotationLayer = await readFile(resolve(appRoot, 'src/components/annotation-layer.tsx'), 'utf8');
  const penSettings = await readFile(resolve(appRoot, 'src/lib/pen-settings.ts'), 'utf8');
  const workspace = await readFile(resolve(appRoot, 'src/pages/workspace.tsx'), 'utf8');
  assert.match(annotationLayer, /const startsNewSegment = shouldStartNewPenSegment\(\{[\s\S]*androidAutoInputRouting,[\s\S]*pointCount: pts\.length \/ 2/);
  assert.match(penSettings, /return !androidAutoInputRouting && pointCount >= 2 && gapPx > maxGapPx/);
  assert.match(workspace, /const androidAutoInputRouting = runtimeInputEnvironment\.platform === 'android' && runtimeInputEnvironment\.runtime === 'tauri';/);
});
