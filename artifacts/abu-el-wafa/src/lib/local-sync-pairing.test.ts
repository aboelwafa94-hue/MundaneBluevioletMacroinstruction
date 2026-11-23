import assert from 'node:assert/strict';
import test from 'node:test';
import { createLocalSyncQrText, parseLocalSyncQrText, type LocalSyncQrPayload } from './local-sync-pairing';

const validPayload: LocalSyncQrPayload = {
  type: 'aew-local-sync-pairing',
  version: 1,
  deviceId: 'host-device',
  deviceName: 'Windows',
  addresses: ['192.168.43.1:43872'],
  pairingCode: '12345678',
  fingerprint: 'AB:'.repeat(31) + 'AB',
  expiresAtMs: 10_000,
};

test('round-trips a short-lived local pairing QR payload', () => {
  const result = parseLocalSyncQrText(createLocalSyncQrText(validPayload), 9_000);
  assert.equal(result.deviceId, validPayload.deviceId);
  assert.equal(result.addresses[0], validPayload.addresses[0]);
  assert.equal(result.fingerprint, 'ab'.repeat(32));
});

test('rejects expired, public-address, and unrelated QR data', () => {
  assert.throws(() => parseLocalSyncQrText(createLocalSyncQrText(validPayload), 10_000), /انتهت صلاحية/);
  assert.throws(() => parseLocalSyncQrText(createLocalSyncQrText({ ...validPayload, addresses: ['8.8.8.8:43872'] }), 1_000), /غير صالحة/);
  assert.throws(() => parseLocalSyncQrText('https://example.com'), /ليس رمز ربط/);
});
