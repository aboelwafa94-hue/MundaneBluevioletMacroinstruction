import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  drainIncomingPdfUris,
  incomingPdfFilename,
  queueIncomingPdfUris,
  subscribeToIncomingPdfUris,
} from './external-pdf-open';

test('incoming PDF queue notifies listeners and drains queued URIs once', () => {
  drainIncomingPdfUris();
  let notifications = 0;
  const unsubscribe = subscribeToIncomingPdfUris(() => notifications++);
  queueIncomingPdfUris(['content://provider/document/primary%3ADownload%2Fexam.pdf']);
  assert.equal(notifications, 1);
  assert.deepEqual(drainIncomingPdfUris(), ['content://provider/document/primary%3ADownload%2Fexam.pdf']);
  assert.deepEqual(drainIncomingPdfUris(), []);
  unsubscribe();
});

test('incoming PDF queue ignores duplicate pending URIs and unsupported schemes', () => {
  drainIncomingPdfUris();
  queueIncomingPdfUris(['https://example.com/file.pdf', 'content://provider/a.pdf', 'content://provider/a.pdf']);
  assert.deepEqual(drainIncomingPdfUris(), ['content://provider/a.pdf']);
});

test('filename extraction handles document URIs and opaque content URIs', () => {
  assert.equal(
    incomingPdfFilename('content://provider/document/primary%3ADownload%2Fexam.pdf'),
    'exam.pdf',
  );
  assert.equal(incomingPdfFilename('content://provider/file/42'), 'مستند مستورد.pdf');
});
