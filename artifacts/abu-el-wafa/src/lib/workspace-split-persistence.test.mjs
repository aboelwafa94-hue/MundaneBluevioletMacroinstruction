import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');

test('session snapshot is re-saved when split orientation, ratio, mode or panes change', () => {
  const start = source.indexOf('const scheduleSessionSnapshotSave');
  const block = source.slice(start, source.indexOf('const persistSessionSnapshotNow', start));
  for (const field of ['layout.orientation', 'layout.ratio', 'layout.mode', 'layout.secondaryId', 'layout.activePane']) {
    assert.ok(block.includes(field), `${field} must trigger a session save`);
  }
});

test('split panes re-fit when orientation changes and during the first settle window', () => {
  assert.match(source, /layout\.orientation === 'vertical' \? 1 : 2/);
  assert.match(source, /Date\.now\(\) - fitMountedAt\.current > FIT_SETTLE_WINDOW_MS/);
});
