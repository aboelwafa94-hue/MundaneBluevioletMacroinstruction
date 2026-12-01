import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');

test('the document view is force-saved on pagehide, beforeunload and when hidden, even in fullscreen', () => {
  const start = source.indexOf('const flushView = () => {');
  assert.ok(start > 0, 'flush handler exists');
  const block = source.slice(start, start + 1100);
  assert.match(block, /window\.clearTimeout\(viewSaveTimer\.current\)/);
  assert.match(block, /persistViewNow\(true\)/);
  assert.match(block, /addEventListener\('pagehide', flushView\)/);
  assert.match(block, /addEventListener\('beforeunload', flushView\)/);
  assert.match(block, /visibilityState === 'hidden'/);
  // persistViewNow only skips fullscreen when not forced.
  assert.match(source, /isPdfFullscreenRef\.current && !force/);
});

test('native Windows close holds the exit until the page flushes, with a timeout fallback', () => {
  const rust = readFileSync(new URL('../../src-tauri/src/lib.rs', import.meta.url), 'utf8');
  assert.match(rust, /api\.prevent_close\(\)/);
  assert.match(rust, /window\.emit\("app-close-flush", \(\)\)/);
  assert.match(rust, /from_millis\(1500\)/);
  assert.match(rust, /fn app_close_flushed/);
  assert.match(rust, /\n    app_close_flushed,/);
  const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  assert.match(app, /listen\('app-close-flush'/);
  assert.match(app, /aew:flush-before-close/);
  assert.match(app, /invoke\('app_close_flushed'\)/);
  const workspace = source;
  assert.equal(workspace.split("'aew:flush-before-close'").length - 1 >= 8, true, 'view, last page, annotations, session all listen');
});

test('settings label internal snapshot and folder backup separately, with never-written state', () => {
  const settings = readFileSync(new URL('../pages/settings-center.tsx', import.meta.url), 'utf8');
  assert.match(settings, /نسخة داخلية \(بدون ملفات PDF\): \{autoBackupStatusText/);
  assert.match(settings, /text-auto-backup-folder-never/);
  assert.match(settings, /نسخة كاملة مع ملفات PDF/);
});
