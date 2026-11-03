import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_PPTX_FILE_BYTES,
  isPptxFilename,
  pptxFileSizeError,
  pptxPageDimensions,
  safePptxDownloadName,
} from './pptx-file-policy.mjs';

test('PPTX file policy recognizes Arabic filenames and rejects legacy PowerPoint extensions', () => {
  assert.equal(isPptxFilename('امتحان علوم ع 1 ترم أول 2027.PPTX'), true);
  assert.equal(isPptxFilename('lesson.ppt'), false);
  assert.equal(isPptxFilename('notes.pdf'), false);
});

test('PPTX file policy bounds file size without affecting ordinary files', () => {
  assert.equal(pptxFileSizeError(12 * 1024 * 1024), null);
  assert.equal(pptxFileSizeError(MAX_PPTX_FILE_BYTES + 1), 'PPTX_TOO_LARGE');
});

test('presentation geometry uses the declared slide ratio and validates corrupt dimensions', () => {
  assert.deepEqual(pptxPageDimensions(16, 9), { width: 1280, height: 720 });
  assert.deepEqual(pptxPageDimensions(4, 3), { width: 1280, height: 960 });
  assert.deepEqual(pptxPageDimensions(0, 0), { width: 1280, height: 720 });
});

test('download names preserve Arabic while removing filesystem-reserved characters', () => {
  assert.equal(safePptxDownloadName('محاضرة: الخلية', 'pptx'), 'محاضرة_ الخلية.pptx');
});
