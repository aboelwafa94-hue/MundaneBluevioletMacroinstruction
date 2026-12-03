import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const manifest = await readFile(new URL('../../src-tauri/gen/android/app/src/main/AndroidManifest.xml', import.meta.url), 'utf8');
const nativePlugin = await readFile(new URL('../../src-tauri/gen/android/app/src/main/java/com/abuelwafa/studio/LocalNetworkPermissionPlugin.kt', import.meta.url), 'utf8');
const nativeCommands = await readFile(new URL('../../src-tauri/src/lib.rs', import.meta.url), 'utf8');
const screen = await readFile(new URL('../pages/local-sync.tsx', import.meta.url), 'utf8');
const syncScreen = await readFile(new URL('../components/local-sync-screen.tsx', import.meta.url), 'utf8');

test('Android declares and requests local network access at runtime', () => {
  assert.match(manifest, /android\.permission\.ACCESS_LOCAL_NETWORK/);
  assert.match(nativePlugin, /Build\.VERSION\.SDK_INT < 37/);
  assert.match(nativePlugin, /requestPermissionForAlias\(/);
  assert.match(nativeCommands, /LocalNetworkPermissionPlugin/);
  assert.match(nativeCommands, /local_sync_request_network_permission/);
});

test('local sync requests permission before hosting and peer discovery', () => {
  assert.match(screen, /onStartLocalHost:[\s\S]*?ensureLocalNetworkPermission\(\)[\s\S]*?local_sync_start_host/);
  assert.match(screen, /ensureLocalNetworkPermission\(\)[\s\S]*?local_sync_discover_peers/);
  assert.match(syncScreen, /const openPairing = async[\s\S]*?props\.onBeginPairing\(\)/);
});
