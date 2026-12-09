import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('fullscreen saves in-flight position and commits the final zoom and pan on exit', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  assert.match(workspace, /const wasFullscreenRef = useRef\(isFs\);/);
  assert.match(workspace, /if \(was && !isFs\) persistViewNow\(true\);/);
  assert.match(workspace, /if \(!viewReadyRef\.current \|\| \(isPdfFullscreenRef\.current && !force\)\) return;/);
  const scheduleStart = workspace.indexOf('const scheduleViewSave = useCallback(() => {');
  assert.ok(scheduleStart > 0, 'view checkpoint scheduler exists');
  const scheduleBlock = workspace.slice(scheduleStart, scheduleStart + 900);
  assert.doesNotMatch(scheduleBlock, /if \(!viewReadyRef\.current \|\| isPdfFullscreen\) return;/);
  assert.match(scheduleBlock, /persistViewNow\(isPdfFullscreen\)/);
});
