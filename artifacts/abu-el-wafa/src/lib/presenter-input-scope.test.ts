import assert from 'node:assert/strict';
import test from 'node:test';
import {
  presenterPointerTypeForSource,
  presenterSourceForPointerType,
  shouldPresenterHandlePointer,
} from './presenter-input-scope';

test('Android Presenter scope maps Stylus and Finger to their own pointer type', () => {
  assert.equal(presenterPointerTypeForSource('stylus'), 'pen');
  assert.equal(presenterPointerTypeForSource('finger'), 'touch');
  assert.equal(presenterSourceForPointerType('pen'), 'stylus');
  assert.equal(presenterSourceForPointerType('touch'), 'finger');
  assert.equal(presenterSourceForPointerType('mouse'), null);
});

test('a source-scoped laser handles only its selected input and leaves the other source free', () => {
  assert.equal(shouldPresenterHandlePointer(true, true, 'finger', 'touch'), true);
  assert.equal(shouldPresenterHandlePointer(true, true, 'finger', 'touch', false), false);
  assert.equal(shouldPresenterHandlePointer(true, true, 'finger', 'pen'), false);
  assert.equal(shouldPresenterHandlePointer(true, true, 'stylus', 'pen'), true);
  assert.equal(shouldPresenterHandlePointer(true, true, 'stylus', 'touch'), false);
  assert.equal(shouldPresenterHandlePointer(true, true, null, 'pen'), false);
});

test('other platforms and non-source-scoped modes retain the existing global laser', () => {
  assert.equal(shouldPresenterHandlePointer(true, false, 'finger', 'pen'), true);
  assert.equal(shouldPresenterHandlePointer(false, false, null, 'pen'), false);
});
