import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

const source = await readFile(resolve(import.meta.dirname, '../components/annotation-layer.tsx'), 'utf8');

test('recognition runs after a completed pen stroke and keeps a reversible original', () => {
  assert.match(source, /const completed = finalizeDrawingStroke\(d, g, scale, penSettings, drawingProfile\);[\s\S]*?recognizeSmartShape\(completed\.points\)/);
  assert.match(source, /setRestoreStroke\(\{ ids: \[converted\.id\], stroke: completed \}\)/);
  assert.match(source, /onSelect\(\[converted\.id\]\);\s*onToolChange\('select'\)/);
});

test('finished shape tools select their new shape; empty selection taps return to the pen', () => {
  assert.match(source, /commitObjects\(\[\.\.\.objectsRef\.current, d\]\);\s*onSelect\(\[d\.id\]\);\s*onToolChange\('select'\)/);
  assert.match(source, /onSelect\(hit \? \[hit\.id\] : \[\]\);\s*if \(!hit\) onToolChange\('pen'\)/);
});
