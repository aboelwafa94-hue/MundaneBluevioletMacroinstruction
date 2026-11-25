import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { PAGE_ROTATION_LONG_PRESS_MS } from './page-settings';

test('rotation toolbar keeps the same two controls for tap and long press', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  assert.equal(PAGE_ROTATION_LONG_PRESS_MS, 600);
  assert.match(workspace, /onPointerDown=\{\(event\) => beginRotationPress\(-90, event\)\}/);
  assert.match(workspace, /onPointerDown=\{\(event\) => beginRotationPress\(90, event\)\}/);
  assert.match(workspace, /onClick=\{\(\) => clickRotation\(-90\)\}/);
  assert.match(workspace, /onClick=\{\(\) => clickRotation\(90\)\}/);
  assert.match(workspace, /rotateAllPagesBy\(delta\)/);
  assert.match(workspace, /setTimeout\(\(\) => \{[\s\S]*?PAGE_ROTATION_LONG_PRESS_MS\)/);
  assert.match(workspace, /Rotated current page/);
  assert.match(workspace, /Rotated all pages/);
  assert.match(workspace, /rotation=\{pageRotation\}/);
  assert.doesNotMatch(workspace, /window\.confirm\([^)]*(?:rotate|تدوير)/i);
});
