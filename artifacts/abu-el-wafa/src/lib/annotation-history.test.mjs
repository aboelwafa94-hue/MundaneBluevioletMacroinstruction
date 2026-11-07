import assert from 'node:assert/strict';
import test from 'node:test';
import { historyChanges } from './annotation-history.mjs';

test('a grouped clear is undone in reverse key order and redone in forward order', () => {
  const entry = {
    key: 'doc::page::1', before: ['page-1'], after: [],
    grouped: [
      { key: 'doc::page::1', before: ['page-1'], after: [] },
      { key: 'doc::page::2', before: ['page-2'], after: [] },
      { key: 'doc::page::3', before: ['page-3'], after: [] },
    ],
  };
  assert.deepEqual(historyChanges(entry, 'undo'), [
    { key: 'doc::page::3', objects: ['page-3'] },
    { key: 'doc::page::2', objects: ['page-2'] },
    { key: 'doc::page::1', objects: ['page-1'] },
  ]);
  assert.deepEqual(historyChanges(entry, 'redo'), [
    { key: 'doc::page::1', objects: [] },
    { key: 'doc::page::2', objects: [] },
    { key: 'doc::page::3', objects: [] },
  ]);
});

test('single-page history keeps the existing before/after behavior', () => {
  const entry = { key: 'doc::page::2', before: ['old'], after: ['new'] };
  assert.deepEqual(historyChanges(entry, 'undo'), [{ key: entry.key, objects: ['old'] }]);
  assert.deepEqual(historyChanges(entry, 'redo'), [{ key: entry.key, objects: ['new'] }]);
});
