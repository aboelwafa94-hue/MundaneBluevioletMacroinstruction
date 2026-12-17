import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = path.resolve(import.meta.dirname, '../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

function globMatches(pattern: string, label: string): boolean {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(`^${escaped}$`).test(label);
}

const capabilityFiles = readdirSync(path.join(root, 'src-tauri/capabilities')).filter((name) => name.endsWith('.json'));
const capabilities = capabilityFiles.map((name) => ({ name, json: JSON.parse(read(`src-tauri/capabilities/${name}`)) as Record<string, unknown> }));

test('no capability grants anything to remote URLs', () => {
  for (const { name, json } of capabilities) {
    assert.equal('remote' in json, false, `${name} must not have a remote block`);
  }
});

test('browser tab webviews (sci-tab-N) match no capability by window or webview label', () => {
  for (const { name, json } of capabilities) {
    const patterns = [...((json.windows as string[] | undefined) ?? []), ...((json.webviews as string[] | undefined) ?? [])];
    for (const label of ['sci-tab-1', 'sci-tab-42', 'assistant-site-view']) {
      assert.equal(patterns.some((pattern) => globMatches(pattern, label)), false, `${name} matches ${label}`);
    }
  }
});

test('the browser toolbar capability is webview-scoped, minimal and the only one naming the browser', () => {
  const toolbar = capabilities.find(({ json }) => json.identifier === 'scientific-browser-ui');
  assert.ok(toolbar);
  assert.deepEqual(toolbar.json.webviews, ['sci-browser-ui']);
  assert.equal('windows' in toolbar.json && (toolbar.json.windows as string[]).length > 0, false, 'must not be window-scoped: the tab webviews share that window');
  assert.deepEqual(toolbar.json.permissions, ['core:event:allow-listen', 'core:event:allow-unlisten']);
  for (const { name, json } of capabilities) {
    if (name === toolbar.name) continue;
    const patterns = [...((json.windows as string[] | undefined) ?? []), ...((json.webviews as string[] | undefined) ?? [])];
    assert.equal(patterns.some((pattern) => globMatches(pattern, 'sci-browser') || globMatches(pattern, 'sci-browser-ui')), false, `${name} reaches the browser window`);
  }
});

test('rust side keeps the isolation rules and the browser is closed with the app', () => {
  const rust = read('src-tauri/src/scientific_browser.rs');
  assert.match(rust, /\.incognito\(true\)/);
  assert.match(rust, /\.devtools\(false\)/);
  assert.match(rust, /\.on_navigation\(move \|target\| is_allowed_url\(target\) && \(!persistent_site_data \|\| target\.scheme\(\) == "https"\)\)/);
  assert.match(rust, /NewWindowResponse::Deny/);
  assert.match(rust, /WebviewUrl::External/);
  assert.match(rust, /join\("assistant-site-data"\)/);
  assert.match(rust, /\.data_directory\(data_directory\)/);
  assert.match(rust, /fn open_assistant_panel/);
  assert.match(rust, /WindowBuilder::new\(app, ASSISTANT_WINDOW_LABEL\)/);
  assert.match(rust, /WebviewBuilder::new\(ASSISTANT_WEBVIEW_LABEL, WebviewUrl::External\(url\.clone\(\)\)\)/);
  assert.match(rust, /\.on_download\(\|_webview, _event\| false\)/);
  assert.match(rust, /window\.is_minimized\(\)/);
  assert.match(rust, /"assistant-panel-minimized"/);
  assert.match(rust, /"browser-panel-minimized"/);
  assert.match(rust, /browser_restore\(app: AppHandle, assistant: Option<bool>\)/);
  assert.match(rust, /clear_all_browsing_data\(\)/);
  assert.match(rust, /persistent_site_data && first_url\.scheme\(\) != "https"/);
  assert.equal(/WebviewUrl::App/.test(rust.split('fn create_tab')[1]?.split('fn handle_download')[0] ?? ''), false, 'tabs never load app pages');
  assert.equal(/tab\.eval\([^)]*format!/.test(rust), false, 'no script is built from page or user text');
  const lib = read('src-tauri/src/lib.rs');
  const exit = lib.slice(lib.indexOf('fn exit_whole_app'), lib.indexOf('fn app_close_flushed'));
  assert.match(exit, /scientific_browser::close_all\(app\)/);
  for (const command of ['browser_open', 'browser_close', 'browser_clear_assistant_website_data', 'browser_minimize', 'browser_restore', 'browser_tab_open', 'browser_tab_activate', 'browser_tab_close', 'browser_tab_navigate', 'browser_tab_action', 'browser_download_approve', 'browser_download_decline', 'browser_read_download', 'browser_discard_download', 'browser_snapshot', 'browser_list_downloads']) {
    assert.ok(lib.includes(`scientific_browser::${command},`), `${command} is registered`);
  }
});

test('the blocked-host rules in Rust and TypeScript list the same cases', () => {
  const rust = read('src-tauri/src/scientific_browser.rs');
  const ts = read('src/lib/scientific-browser.ts');
  for (const token of ['"localhost"', '".localhost"', '".local"', '".internal"', '".lan"', '".home"', '".home.arpa"', 'a == 100']) assert.ok(rust.includes(token), token);
  for (const token of ["'localhost'", "'.localhost'", "'.local'", "'.internal'", "'.lan'", "'.home'", "'.home.arpa'", 'a === 100']) assert.ok(ts.includes(token), token);
});

test('the existing PDF window code is untouched by the browser work', () => {
  const lib = read('src-tauri/src/lib.rs');
  assert.match(lib, /WebviewUrl::App\("desktop-drawing-overlay\.html"/);
  assert.match(lib, /WebviewUrl::App\("system-control-bar\.html"/);
  const tauriConf = JSON.parse(read('src-tauri/tauri.conf.json')) as { app: { windows: { label: string }[]; security: { csp: string } } };
  assert.deepEqual(tauriConf.app.windows.map((w) => w.label), ['main']);
  assert.equal(/frame-src/.test(tauriConf.app.security.csp), false);
});

test('the browser download cap equals the importer cap', () => {
  const rust = read('src-tauri/src/scientific_browser.rs');
  const ts = read('src/lib/model-library/gltf-validate.ts');
  const rustMb = Number(/MAX_DOWNLOAD_BYTES: u64 = (\d+) \* 1024 \* 1024/.exec(rust)?.[1]);
  const tsMb = Number(/MODEL_MAX_IMPORT_BYTES = (\d+) \* 1024 \* 1024/.exec(ts)?.[1]);
  assert.ok(rustMb > 0 && rustMb === tsMb, `${rustMb} vs ${tsMb}`);
});
