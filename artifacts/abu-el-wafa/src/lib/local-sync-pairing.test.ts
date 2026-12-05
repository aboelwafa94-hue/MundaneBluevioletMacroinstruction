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

import { readFileSync } from 'node:fs';

const serverRs = readFileSync(new URL('../../src-tauri/src/local_sync/server.rs', import.meta.url), 'utf8');
const discoveryRs = readFileSync(new URL('../../src-tauri/src/local_sync/discovery.rs', import.meta.url), 'utf8');
const syncPage = readFileSync(new URL('../pages/local-sync.tsx', import.meta.url), 'utf8');
const pairingDialog = readFileSync(new URL('../components/local-sync-pairing-dialog.tsx', import.meta.url), 'utf8');
const localSyncScreen = readFileSync(new URL('../components/local-sync-screen.tsx', import.meta.url), 'utf8');

test('the local host readiness probe can never hang the start call', () => {
  assert.match(serverRs, /const HOST_PROBE_TIMEOUT_MS: u64 = 1500;/);
  assert.match(serverRs, /const HOST_READY_TIMEOUT_MS: u64 = 4000;/);
  assert.match(serverRs, /const HOST_READY_RETRY_MS: u64 = 100;/);
  assert.match(serverRs, /timeout\(Duration::from_millis\(HOST_PROBE_TIMEOUT_MS\), TcpStream::connect\(addr\)\)/);
  assert.match(serverRs, /Err\(_\) => Ok\(\(\)\),/);
  assert.match(serverRs, /futures_util::future::join_all\(candidates\.iter\(\)\.copied\(\)\.map/);
  assert.match(serverRs, /tokio::join!\(\s*probe_host_port\(secure_addr\),\s*probe_host_port\(certificate_addr\),\s*\)/);
  assert.match(serverRs, /if tokio::time::Instant::now\(\) >= deadline/);
  assert.match(serverRs, /sleep\(Duration::from_millis\(HOST_READY_RETRY_MS\)\)\.await;/);
  assert.doesNotMatch(serverRs, /TcpStream::connect\([^)]*\)\s*\n\s*\.await\s*\n\s*\.map_err/);
});

test('slow optional UDP discovery cannot block QR and manual host pairing', () => {
  assert.match(serverRs, /const DISCOVERY_START_TIMEOUT_MS: u64 = 1500;/);
  assert.match(serverRs, /timeout\(\s*Duration::from_millis\(DISCOVERY_START_TIMEOUT_MS\),\s*discovery::start_responder\(runtime\.clone\(\)\),\s*\)/);
  assert.match(serverRs, /تأخر بدء اكتشاف الأجهزة\. يظل الربط عبر QR أو عنوان IP متاحاً/);
});

test('a failed network adapter does not block a working local-sync interface', () => {
  assert.doesNotMatch(serverRs, /let _ = axum_server::bind/);
  assert.match(serverRs, /host_listener_error_message\("شهادة المزامنة", certificate_address, &error\)/);
  assert.match(serverRs, /host_listener_error_message\("الاتصال المشفر", secure_address, &error\)/);
  assert.match(serverRs, /errors\.push\(message\)/);
  assert.match(serverRs, /listener_tasks\.iter\(\)/);
  assert.match(serverRs, /!certificate_task\.is_finished\(\) && !secure_task\.is_finished\(\)/);
  assert.match(serverRs, /listener_probe_succeeded\(&secure, &certificate\)/);
  assert.match(serverRs, /host\.addresses = ready_addresses;/);
});

test('a real LAN address is preferred over link-local and virtual adapters', () => {
  assert.match(serverRs, /if addresses\.iter\(\)\.any\(\|ip\| !ip\.is_link_local\(\)\) \{/);
  assert.match(serverRs, /addresses\.sort_by_key\(\|ip\| \(is_virtual_adapter_address\(\*ip\), \*ip\)\);/);
  assert.match(serverRs, /fn is_virtual_adapter_address\(ip: Ipv4Addr\) -> bool/);
  assert.match(serverRs, /\(17\.\.=31\)\.contains\(&octets\[1\]\)/);
});

test('the screen shows the pairing code while the start call is still pending', () => {
  assert.match(syncPage, /const START_CODE_POLL_MS = 400;/);
  assert.match(syncPage, /const START_SETTLE_MS = 8000;/);
  assert.match(syncPage, /window\.setInterval\(\(\) => \{/);
  assert.match(syncPage, /setConnectionState\(\(state\) => \(state === 'starting' \|\| state === 'error' \? 'host' : state\)\)/);
  assert.match(syncPage, /await Promise\.race\(\[/);
  assert.match(syncPage, /window\.clearInterval\(poll\);/);
});

test('a late host start repairs the offline state after the UI fallback', () => {
  assert.match(syncPage, /let startTimedOut = false;/);
  assert.match(syncPage, /void started\.then\(\(result\) => \{\s*if \(!startTimedOut\) return;[\s\S]{0,160}setSnapshot\(result\)/);
  assert.match(syncPage, /\}, \(error\) => \{\s*if \(!startTimedOut\) return;\s*setConnectionState\('error'\);\s*setErrorMessage\(friendlyError\(error\)\);/);
  assert.doesNotMatch(syncPage, /started\.catch\(\(\) => undefined\)/);
  assert.match(syncPage, /تأخر رد Windows على بدء المضيف المحلي\. سيعرض التطبيق سبب الفشل فور وصول نتيجة النظام/);
  assert.match(syncPage, /window\.clearTimeout\(settleTimer\)/);
  const localSyncScreen = readFileSync(new URL('../components/local-sync-screen.tsx', import.meta.url), 'utf8');
  assert.match(localSyncScreen, /data-testid="button-show-host-pairing-qr"/);
  assert.match(localSyncScreen, /disabled=\{isBusy\}/);
  assert.match(localSyncScreen, /mode === 'show-qr' && !hostActive && props\.onEnsureHostForQr/);
});

test('the QR panel explains when the host goes offline instead of spinning forever', () => {
  assert.match(pairingDialog, /state-local-qr-host-unavailable/);
  assert.match(pairingDialog, /!host\s*\?[\s\S]{0,220}جارٍ إتاحة هذا الجهاز على الشبكة/);
  assert.match(pairingDialog, /button-pair-show-qr[\s\S]*?void showPairingQr\(\)/);
});

test('discovery prioritizes the responding LAN interface and keeps alternate routes', () => {
  assert.match(discoveryRs, /prioritize_reply_address\(&mut peer, sender\)/);
  assert.match(discoveryRs, /format!\("\{sender_ip\}:\{TLS_PORT\}"\)/);
  assert.match(discoveryRs, /merge_peer_addresses\(entry\.get_mut\(\), peer\)/);
  assert.match(pairingDialog, /for \(const address of peer\.addresses\)/);
  assert.match(pairingDialog, /preview\?\.deviceId !== peer\.deviceId/);
  assert.match(serverRs, /ready_addresses\.truncate\(MAX_HOST_ADDRESSES\)/);
});

test('the sync guidance prefers the shared router and gives safe Windows firewall steps', () => {
  assert.match(localSyncScreen, /التطبيق لا ينشئ Hotspot/);
  assert.match(localSyncScreen, /لا توقف الجدار الناري أو تفتح منفذاً عاماً/);
  assert.match(syncPage, /Windows Defender Firewall على شبكة خاصة فقط/);
  assert.match(serverRs, /network_failure_message/);
});
