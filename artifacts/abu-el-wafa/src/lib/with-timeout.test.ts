import test from 'node:test';
import assert from 'node:assert/strict';
import { withTimeout } from './with-timeout.ts';

test('resolves with the value when the promise settles in time', async () => {
  assert.equal(await withTimeout(Promise.resolve(7), 200, 'late'), 7);
});

test('rejects with TimeoutError and runs onTimeout when the promise never settles', async () => {
  let cancelled = 0;
  await assert.rejects(
    withTimeout(new Promise<never>(() => undefined), 20, 'stuck page', () => { cancelled++; }),
    (error: Error) => error.name === 'TimeoutError' && error.message === 'stuck page',
  );
  assert.equal(cancelled, 1);
});

test('passes through the original rejection and ignores a late rejection after timeout', async () => {
  await assert.rejects(withTimeout(Promise.reject(new Error('boom')), 200, 'late'), /boom/);
  let rejectLater: (e: Error) => void = () => undefined;
  const slow = new Promise<never>((_, reject) => { rejectLater = reject; });
  const guarded = withTimeout(slow, 10, 'timeout');
  await assert.rejects(guarded, /timeout/);
  rejectLater(new Error('late cancel'));
  await new Promise((r) => setTimeout(r, 20));
});
