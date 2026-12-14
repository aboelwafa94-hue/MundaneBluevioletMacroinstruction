import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  SCIENTIFIC_BROWSER_MAX_TABS,
  activateBrowserTab,
  browserTabTitle,
  closeBrowserTab,
  emptyBrowserTabsState,
  isAllowedBrowserUrl,
  openBrowserTab,
  patchBrowserTab,
  resolveBrowserInput,
} from './scientific-browser';

test('address bar: addresses, hosts and searches', () => {
  assert.deepEqual(resolveBrowserInput('https://sketchfab.com/3d-models'), { ok: true, url: 'https://sketchfab.com/3d-models', kind: 'url' });
  assert.deepEqual(resolveBrowserInput('3d.nih.gov'), { ok: true, url: 'https://3d.nih.gov/', kind: 'url' });
  const search = resolveBrowserInput('خلية نباتية 3d');
  assert.equal(search.ok && search.kind, 'search');
  assert.ok(search.ok && search.url.startsWith('https://www.google.com/search?q=') && !search.url.includes(' '));
  assert.deepEqual(resolveBrowserInput('plant cell'), { ok: true, url: 'https://www.google.com/search?q=plant%20cell', kind: 'search' });
  assert.deepEqual(resolveBrowserInput('   '), { ok: false, reason: 'empty' });
});

test('address bar refuses every non-web scheme', () => {
  for (const bad of ['file:///C:/Users/a.pdf', 'javascript:alert(1)', 'data:text/html,hi', 'tauri://localhost/', 'ipc://localhost/x', 'blob:https://a/b', 'about:blank', 'ftp://x.org/a']) {
    assert.equal(resolveBrowserInput(bad).ok, false, bad);
  }
  // Tauri treats these hosts as the app's own privileged origin, so they must never load as a remote page.
  for (const bad of ['http://tauri.localhost/', 'https://tauri.localhost/x', 'http://ipc.localhost/', 'http://anything.localhost/', 'http://localhost:22088/', 'http://127.0.0.1:8080/', 'http://[::1]/', 'http://192.168.1.5/', 'http://10.0.0.2/', 'http://172.20.1.1/', 'http://169.254.1.1/', 'http://nas.local/', 'http://nas.lan/', 'http://printer.home.arpa/', 'http://100.64.0.1/']) {
    assert.equal(isAllowedBrowserUrl(bad), false, bad);
    assert.equal(resolveBrowserInput(bad).ok, false, bad);
  }
  assert.equal(isAllowedBrowserUrl('http://172.32.0.1/'), true);
  assert.equal(isAllowedBrowserUrl('https://user:pw@example.com/'), false);
  assert.equal(isAllowedBrowserUrl('https://example.com/'), true);
});

test('tabs open, activate, patch and close without losing the others', () => {
  let state = emptyBrowserTabsState;
  const a = openBrowserTab(state, 'https://sketchfab.com/');
  state = a.state;
  const b = openBrowserTab(state, 'https://3d.nih.gov/');
  state = b.state;
  assert.equal(state.tabs.length, 2);
  assert.equal(state.activeId, b.tab?.id);
  state = activateBrowserTab(state, a.tab!.id);
  assert.equal(state.activeId, a.tab!.id);
  state = patchBrowserTab(state, a.tab!.id, { title: 'Sketchfab', canGoBack: true });
  assert.equal(browserTabTitle(state.tabs[0]), 'Sketchfab');
  assert.equal(browserTabTitle(state.tabs[1]), '3d.nih.gov');
  assert.equal(patchBrowserTab(state, a.tab!.id, { url: 'file:///x' }), state);
  state = closeBrowserTab(state, a.tab!.id);
  assert.equal(state.tabs.length, 1);
  assert.equal(state.activeId, b.tab!.id);
  state = closeBrowserTab(state, b.tab!.id);
  assert.equal(state.activeId, null);
  assert.equal(openBrowserTab(state, 'file:///x').tab, null);
});

test('tab count is capped and labels are unique', () => {
  let state = emptyBrowserTabsState;
  const labels = new Set<string>();
  for (let i = 0; i < SCIENTIFIC_BROWSER_MAX_TABS + 3; i += 1) {
    const result = openBrowserTab(state);
    if (result.tab) labels.add(result.tab.id);
    state = result.state;
  }
  assert.equal(state.tabs.length, SCIENTIFIC_BROWSER_MAX_TABS);
  assert.equal(labels.size, SCIENTIFIC_BROWSER_MAX_TABS);
  state = closeBrowserTab(state, 'sci-tab-1');
  const reopened = openBrowserTab(state);
  assert.ok(reopened.tab && !labels.has(reopened.tab.id), 'labels are never reused');
});

test('windows runtime lock never borrows a temporary tauri State', () => {
  // `State` is a temporary handle, so `state(app).inner.lock()` keeps a guard
  // alive past the end of the statement and fails to compile (E0716). The
  // helper must unwrap through State::inner, whose reference outlives the
  // temporary, and call sites must only hold the returned guard.
  const source = readFileSync(
    new URL('../../src-tauri/src/scientific_browser.rs', import.meta.url),
    'utf8',
  );
  assert.match(source, /fn state\(app: &AppHandle\) -> std::sync::MutexGuard<'_, RuntimeState>/);
  assert.match(source, /\.state::<BrowserRuntime>\(\)\s*\.inner\(\)\s*\.inner\s*\.lock\(\)/);
  assert.equal(
    /state\((?:&?app|&resize_app)\)\.inner\.lock\(\)/.test(source),
    false,
    'a call site still dereferences the temporary State',
  );
});
