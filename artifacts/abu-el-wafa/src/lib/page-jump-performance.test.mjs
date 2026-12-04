import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

const appRoot = resolve(import.meta.dirname, '../..');

test('direct page jumps hold intermediate size flushes and measure geometry in wide batches', async () => {
  const workspace = await readFile(resolve(appRoot, 'src/pages/workspace.tsx'), 'utf8');

  // A jump to page N of an uncached document measures every page up to N;
  // flushes must be held so the reader relayouts once, not per batch.
  assert.match(workspace, /const sizeFlushHold = useRef\(false\)/);
  assert.match(workspace, /!sizeFlushTimer\.current && !sizeFlushHold\.current/);
  assert.match(workspace, /sizeFlushHold\.current = true/);
  assert.match(workspace, /finally \{\s*sizeFlushHold\.current = false/);

  // Wide batches keep Android WebView worker round-trips low.
  assert.match(workspace, /offset \+= 24/);
  assert.doesNotMatch(workspace, /offset \+= 8/);

  // Sizes measured before an early exit must still be flushed once.
  assert.match(workspace, /pendingSizes\.current\.size && !sizeFlushTimer\.current\) applySizes\(\)/);
});
