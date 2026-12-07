import assert from 'node:assert/strict';
import test from 'node:test';
import { joinPdfRenderFlight } from './pdf-render-inflight';

test('identical page rasters share one in-flight task until the result is cached', async () => {
  const owner = joinPdfRenderFlight('doc:319:scale-2.45');
  const peer = joinPdfRenderFlight('doc:319:scale-2.45');
  assert.equal(owner.owner, true);
  assert.equal(peer.owner, false);
  owner.complete(true);
  assert.equal(await peer.wait, true);

  const next = joinPdfRenderFlight('doc:319:scale-2.45');
  assert.equal(next.owner, true, 'a later invalidation may start a new task');
  next.complete(false);
});

test('a cancelled raster releases its reservation so a waiter can retry', async () => {
  const owner = joinPdfRenderFlight('doc:320:scale-2.45');
  const peer = joinPdfRenderFlight('doc:320:scale-2.45');
  owner.complete(false);
  assert.equal(await peer.wait, false);
  assert.equal(joinPdfRenderFlight('doc:320:scale-2.45').owner, true);
});
