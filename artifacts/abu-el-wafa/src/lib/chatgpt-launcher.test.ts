import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CHATGPT_OFFICIAL_URL, openChatGPTWebTab } from './chatgpt-launcher';

const sourceRoot = new URL('../../', import.meta.url);
const readSource = (path: string) => readFileSync(new URL(path, sourceRoot), 'utf8');

test('opens only the official ChatGPT URL in a new tab and severs opener', () => {
  const popup = { opener: {} as Window | null };
  let opened: { url: string; target: string } | undefined;

  const result = openChatGPTWebTab((url, target) => {
    opened = { url, target };
    return popup;
  });

  assert.equal(result, true);
  assert.deepEqual(opened, { url: 'https://chatgpt.com/', target: '_blank' });
  assert.equal(popup.opener, null);
  assert.equal(new URL(CHATGPT_OFFICIAL_URL).search, '');
});

test('reports a blocked browser tab so the caller can show recovery guidance', () => {
  assert.equal(openChatGPTWebTab(() => null), false);
});

test('Tauri allows opening only the official ChatGPT address', () => {
  const capability = JSON.parse(readSource('src-tauri/capabilities/chatgpt-launcher.json')) as {
    windows: string[];
    permissions: Array<string | { identifier: string; allow?: Array<{ url: string }> }>;
  };
  const defaultCapability = JSON.parse(readSource('src-tauri/capabilities/default.json')) as {
    permissions: Array<string | { identifier: string }>;
  };
  const openerPermission = capability.permissions.find(
    (permission) => typeof permission !== 'string' && permission.identifier === 'opener:allow-open-url',
  );

  assert.deepEqual(capability.windows, ['main']);
  assert.deepEqual(openerPermission, {
    identifier: 'opener:allow-open-url',
    allow: [{ url: CHATGPT_OFFICIAL_URL }],
  });
  assert.equal(defaultCapability.permissions.some(
    (permission) => typeof permission !== 'string' && permission.identifier.startsWith('opener:'),
  ), false);

  const tauriSource = readSource('src-tauri/src/lib.rs');
  assert.match(tauriSource, /\.plugin\(tauri_plugin_opener::init\(\)\)/);
});

test('native ChatGPT launches through the app browser while web uses a safe new tab', () => {
  const launcher = readSource('src/lib/chatgpt-launcher.ts');
  assert.match(launcher, /if \(isTauri\(\)\)[\s\S]*openScientificBrowser\(CHATGPT_OFFICIAL_URL, \{ focusedPanel: true \}\)/);
  assert.match(launcher, /openChatGPTWebTab\(\) \? 'opened' : 'blocked'/);
  assert.doesNotMatch(launcher, /chatgpt\.com\/.*[?&](?:token|session|prompt)=/i);

  const librarySource = readSource('src/pages/library.tsx');
  assert.match(librarySource, /openChatGPT\(\)/);
  assert.match(librarySource, /ChatGPT — الموقع الرسمي/);
});

test('ChatGPT can be selected as a Floating Bar, Radial Bar, or main-toolbar action', () => {
  const catalog = readSource('src/components/main-toolbar-customizer.tsx');
  const toolbar = readSource('src/components/floating-toolbar.tsx');
  const settings = readSource('src/components/toolbar-settings-dialog.tsx');
  const workspace = readSource('src/pages/workspace.tsx');
  assert.match(catalog, /id: 'chatgpt'[\s\S]*labelAr: 'ChatGPT'[\s\S]*icon: MessageSquareText/);
  assert.match(toolbar, /export const RADIAL_MAIN_ACTION_IDS:[\s\S]*'calculator', 'chatgpt', 'translator', 'files'/);
  assert.match(settings, /MAIN_TOOLBAR_CATALOG\.map/);
  assert.match(workspace, /case 'chatgpt': void launchChatGPT\(\)/);
});
