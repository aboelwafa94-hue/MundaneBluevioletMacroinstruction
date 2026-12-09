import test from 'node:test';
import assert from 'node:assert/strict';
import { parseScientificPath } from './scientific-diagram-editor.ts';

test('converts line commands and closed subpaths into editable points', () => {
  const result = parseScientificPath('M 2 3 L 12 3 l 0 9 H 2 Z');
  assert.equal(result?.length, 1);
  assert.equal(result?.[0]?.closed, true);
  assert.deepEqual(result?.[0]?.points.slice(0, 6), [2, 3, 12, 3, 12, 12]);
  assert.deepEqual(result?.[0]?.points.slice(-2), [2, 3]);
});

test('samples cubic and elliptical arc curves while retaining endpoints', () => {
  const cubic = parseScientificPath('M 0 0 C 5 0 5 10 10 10');
  const arc = parseScientificPath('M 0 0 A 10 10 0 0 1 20 0');
  assert.equal(cubic?.[0]?.points.length, 22);
  assert.deepEqual(cubic?.[0]?.points.slice(-2), [10, 10]);
  assert.ok((arc?.[0]?.points.length ?? 0) >= 18);
  assert.deepEqual(arc?.[0]?.points.slice(-2), [20, 0]);
});

test('keeps separate move commands separate and rejects malformed commands', () => {
  const result = parseScientificPath('M0 0L4 4M10 10h5');
  assert.equal(result?.length, 2);
  assert.deepEqual(result?.[1]?.points, [10, 10, 15, 10]);
  assert.equal(parseScientificPath('M 0 0 R 10 10'), null);
});
