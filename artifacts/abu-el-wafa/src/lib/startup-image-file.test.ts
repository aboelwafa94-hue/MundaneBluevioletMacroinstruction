import assert from 'node:assert/strict';
import test from 'node:test';
import { isSupportedStartupImage } from './startup-image-file';

test('startup image picker accepts supported MIME types and Android picker extensions', () => {
  assert.equal(isSupportedStartupImage({ name: 'photo.png', type: 'image/png' }), true);
  assert.equal(isSupportedStartupImage({ name: 'photo.jpg', type: 'application/octet-stream' }), true);
  assert.equal(isSupportedStartupImage({ name: 'photo.webp', type: '' }), true);
  assert.equal(isSupportedStartupImage({ name: 'document.pdf', type: 'application/pdf' }), false);
});
