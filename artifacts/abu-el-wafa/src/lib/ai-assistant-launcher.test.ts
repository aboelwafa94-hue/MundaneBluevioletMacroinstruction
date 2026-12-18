import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { openAiAssistantWebTab } from './ai-assistant-launcher';

const root = new URL('../../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), 'utf8');

test('web assistant links open in a new tab without an opener', () => {
  const popup = { opener: {} as Window | null };
  let request: { url: string; target: string } | undefined;
  const opened = openAiAssistantWebTab('https://example.com/assistant', (url, target) => {
    request = { url, target };
    return popup;
  });
  assert.equal(opened, true);
  assert.deepEqual(request, { url: 'https://example.com/assistant', target: '_blank' });
  assert.equal(popup.opener, null);
  assert.equal(openAiAssistantWebTab('http://example.com/', () => popup), false);
});

test('native assistants use an isolated persistent HTTPS browser profile', () => {
  const launcher = read('src/lib/ai-assistant-launcher.ts');
  const launch = read('src/lib/scientific-browser-launch.ts');
  const bubbles = read('src/components/site-panel-bubbles.tsx');
  const workspace = read('src/pages/workspace.tsx');
  const rust = read('src-tauri/src/scientific_browser.rs');
  const cleaner = read('assistant-profile-cleaner.html');
  assert.match(launcher, /persistentSiteData: true/);
  assert.match(launch, /persistentSiteData: options\.persistentSiteData === true/);
  assert.match(rust, /join\("assistant-site-data"\)/);
  assert.match(rust, /\.data_directory\(data_directory\)/);
  assert.match(rust, /persistent_site_data && first_url\.scheme\(\) != "https"/);
  assert.match(rust, /browser_clear_assistant_website_data/);
  assert.match(launcher, /restoreAiAssistantSite/);
  assert.match(launch, /restoreScientificBrowserPanel/);
  assert.match(launch, /invoke\('browser_restore', \{ assistant \}\)/);
  assert.match(bubbles, /onPointerDown/);
  assert.match(bubbles, /const label = assistant \? 'المساعد الذكي' : 'الترجمة'/);
  assert.match(bubbles, /localStorage\.setItem\(STORAGE_KEY/);
  assert.match(workspace, /aew:browser-panel-minimized/);
  assert.match(workspace, /restoreBrowserBubble/);
  assert.match(rust, /clear_all_browsing_data\(\)/);
  assert.match(rust, /assistant-profile-cleaner\.html/);
  assert.equal(/<script\b/i.test(cleaner), false, 'the cleaner profile page must not run application code');
});

test('assistant provider settings never send selected text to the external site', () => {
  const picker = read('src/components/ai-assistant-picker.tsx');
  const settings = read('src/components/ai-assistant-settings-panel.tsx');
  assert.match(picker, /لن نرسل إليه نصًا تلقائيًا/);
  assert.match(settings, /لا يُرسل التطبيق إليه أي نص تلقائيًا/);
  assert.match(settings, /button-confirm-clear-assistant-site-data/);
});
