import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('while the laser is on, ring and palette colours set the laser colour and return early', () => {
  const source = read('../pages/workspace.tsx');
  for (const name of ['pickColor = (c: string)', 'pickQuickColor = (c: string, opacity?: number)']) {
    const start = source.indexOf(`const ${name} => {`);
    assert.ok(start > 0, name);
    const head = source.slice(start, start + 260);
    assert.match(head, /if \(presenterOn\) \{ remote\.setPresenter\(\{ color: c, laserDotColor: c \}\); return; \}/);
  }
});

test('the laser dot keeps its red default until a colour was picked', () => {
  const pointer = read('../components/presenter-pointer.tsx');
  assert.match(pointer, /cfg\.laserDotColor \?/);
  assert.match(pointer, /#ff2a2a 34%/);
  const remote = read('./remote.tsx');
  assert.match(remote, /laserDotColor\?: string/);
  const defaults = remote.slice(remote.indexOf('export const DEFAULT_PRESENTER'), remote.indexOf('export const POINTER_COLORS'));
  assert.doesNotMatch(defaults, /laserDotColor/);
});
