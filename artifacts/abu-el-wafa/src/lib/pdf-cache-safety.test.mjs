import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const renderCache = readFileSync(new URL('./pdf-render-cache.ts', import.meta.url), 'utf8');
const database = readFileSync(new URL('./db.ts', import.meta.url), 'utf8');

test('PDF image eviction stays in memory and is separate from annotation persistence', () => {
  assert.doesNotMatch(renderCache, /from ['"].*\/db['"]/);
  const start = database.indexOf('export async function saveAnnotationBatch');
  const end = database.indexOf('\n}', start);
  assert.ok(start >= 0 && end > start, 'annotation save operation must exist');
  const saveOperation = database.slice(start, end);
  assert.match(saveOperation, /tx\.objectStore\('annotations'\)/);
  assert.doesNotMatch(saveOperation, /invalidatePdfCaches/);
});
