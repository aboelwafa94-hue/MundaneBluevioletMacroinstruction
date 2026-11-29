import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('leaving fullscreen commits the zoom and pan seen there', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  assert.match(workspace, /const wasFullscreenRef = useRef\(isFs\);/);
  assert.match(workspace, /if \(was && !isFs\) persistViewNow\(true\);/);
  // Saves stay deferred while fullscreen is up, so the exit commit is the only write.
  assert.match(workspace, /if \(!viewReadyRef\.current \|\| \(isPdfFullscreenRef\.current && !force\)\) return;/);
  assert.match(workspace, /if \(!viewReadyRef\.current \|\| isPdfFullscreen\) return;/);
});
