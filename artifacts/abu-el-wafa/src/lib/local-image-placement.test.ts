import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  fitImageToPage,
  localImageDimensionsError,
  localImageFileError,
  MAX_LOCAL_IMAGE_BYTES,
} from './local-image-placement';

test('local image insertion validates file formats, file size, and decoded dimensions', () => {
  assert.equal(localImageFileError({ type: 'image/png', size: 100 }), null);
  assert.match(localImageFileError({ type: 'application/pdf', size: 100, name: 'document.pdf' }) ?? '', /صورة/);
  assert.equal(localImageFileError({ type: 'application/octet-stream', size: 100, name: 'photo.jpg' }), null);
  assert.match(localImageFileError({ type: 'image/png', size: MAX_LOCAL_IMAGE_BYTES + 1 }) ?? '', /30 ميجابايت/);
  assert.equal(localImageDimensionsError({ width: 1200, height: 800 }), null);
  assert.match(localImageDimensionsError({ width: 12_001, height: 1 }) ?? '', /الحد الآمن/);
  assert.match(localImageDimensionsError({ width: 8_000, height: 8_000 }) ?? '', /الحد الآمن/);
});

test('local image placement centers images without distortion or unnecessary enlargement', () => {
  const fitted = fitImageToPage({ width: 2400, height: 1200 }, { width: 600, height: 800 });
  assert.deepEqual(fitted, { x: 135, y: 317.5, width: 330, height: 165 });
  const small = fitImageToPage({ width: 120, height: 60 }, { width: 600, height: 800 });
  assert.deepEqual(small, { x: 240, y: 370, width: 120, height: 60 });
});

test('images inserted into a PDF or the scientific library sit below user ink', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  const deviceImageInsertion = workspace.slice(
    workspace.indexOf('const insertImageOnActivePage'),
    workspace.indexOf('const applyWhiteboardPhoto'),
  );
  const scientificStart = workspace.indexOf('const request = scientificInsertRequest');
  const scientificImageInsertion = workspace.slice(
    scientificStart,
    workspace.indexOf('const addExamQuestion', scientificStart),
  );
  assert.match(deviceImageInsertion, /placement: 'behind'/);
  assert.match(scientificImageInsertion, /placement: 'behind'/);
});
