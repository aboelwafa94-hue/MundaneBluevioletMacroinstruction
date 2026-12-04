import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import {
  connectLocalSyncBridge,
  disconnectLocalSyncBridge,
  invokeLocalSyncBridge,
} from './local-sync-browser-bridge';

const originalFetch = globalThis.fetch;
const sessionValues = new Map<string, string>();

Object.defineProperty(globalThis, 'sessionStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => sessionValues.get(key) ?? null,
    setItem: (key: string, value: string) => { sessionValues.set(key, value); },
    removeItem: (key: string) => { sessionValues.delete(key); },
  } as unknown as Storage,
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  sessionValues.clear();
});

test('Chrome requires an active installed host before opening a bridge session', async () => {
  let requests = 0;
  globalThis.fetch = async () => {
    requests += 1;
    return new Response(JSON.stringify({ result: { available: true, hostActive: false } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  await assert.rejects(connectLocalSyncBridge('12345678'), /ابدأ إتاحة الجهاز من التطبيق المثبّت/);
  assert.equal(requests, 1);
});

test('Chrome stores its local session token and sends it only to the loopback bridge', async () => {
  const requests: Array<{ url: string; init?: RequestInit }> = [];
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    requests.push({ url, init });
    if (url.endsWith('/status')) {
      return new Response(JSON.stringify({ result: { available: true, hostActive: true } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.endsWith('/session')) {
      return new Response(JSON.stringify({ result: { token: 'short-lived-local-token', expiresAtMs: Date.now() + 60_000 } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ result: { hostActive: true } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  await connectLocalSyncBridge('12345678');
  const snapshot = await invokeLocalSyncBridge<{ hostActive: boolean }>('local_sync_get_snapshot');
  assert.deepEqual(snapshot, { hostActive: true });
  assert.equal(requests.length, 3);
  assert.ok(requests.every(({ url }) => url.startsWith('http://127.0.0.1:43874/bridge/v1/')));
  assert.match(String(new Headers(requests[2]?.init?.headers).get('Authorization')), /^Bearer short-lived-local-token$/);
  disconnectLocalSyncBridge();
  await assert.rejects(invokeLocalSyncBridge('local_sync_get_snapshot'), /انتهت جلسة Chrome/);
});

