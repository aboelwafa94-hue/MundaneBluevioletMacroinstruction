import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');

test('the document view is force-saved on pagehide, beforeunload and when hidden, even in fullscreen', () => {
  const start = source.indexOf('const flushView = () => {');
  assert.ok(start > 0, 'flush handler exists');
  const block = source.slice(start, start + 1100);
  assert.match(block, /window\.clearTimeout\(viewSaveTimer\.current\)/);
  assert.match(block, /persistViewNow\(true\)/);
  assert.match(block, /addEventListener\('pagehide', flushView\)/);
  assert.match(block, /addEventListener\('beforeunload', flushView\)/);
  assert.match(block, /visibilityState === 'hidden'/);
  // persistViewNow only skips fullscreen when not forced.
  assert.match(source, /isPdfFullscreenRef\.current && !force/);
});
