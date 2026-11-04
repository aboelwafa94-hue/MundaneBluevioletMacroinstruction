import assert from 'node:assert/strict';
import test from 'node:test';
import { isLibraryQuickActionAvailable, runLibraryQuickAction } from './library-quick-actions.mjs';

test('the floating library menu only dispatches implemented offline actions', () => {
  const calls = [];
  const handlers = Object.fromEntries(
    ['pdf', 'pptx', 'folder', 'note', 'image'].map((id) => [id, () => calls.push(id)]),
  );

  for (const id of ['pdf', 'pptx', 'folder', 'note', 'image']) {
    assert.equal(isLibraryQuickActionAvailable(id), true);
    assert.equal(runLibraryQuickAction(id, handlers), true);
  }
  assert.equal(isLibraryQuickActionAvailable('ocr'), false);
  assert.equal(runLibraryQuickAction('ocr', { ocr: () => calls.push('ocr') }), false);
  assert.deepEqual(calls, ['pdf', 'pptx', 'folder', 'note', 'image']);
});

test('missing action handlers fail closed', () => {
  assert.equal(runLibraryQuickAction('pdf', {}), false);
});
