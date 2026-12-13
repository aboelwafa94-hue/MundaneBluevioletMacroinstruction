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

test('scroll checkpoints persist the current page anchor during long or fullscreen movement', () => {
  assert.match(source, /const viewCheckpointTimer = useRef<number \| null>\(null\)/);
  assert.match(source, /page: anchor\?\.anchorPage \?\? viewDataRef\.current\.page/);
  assert.match(source, /viewCheckpointTimer\.current = window\.setTimeout\([\s\S]*?persistViewNow\(isPdfFullscreen\)[\s\S]*?, 900\)/);
  assert.match(source, /persistViewNow\(true\);\s*\}, \[persistViewNow\]\);/);
});

test('fullscreen mode and the PDF pan anchor persist per document and restore after layout readiness', () => {
  assert.match(source, /const viewStorageKey = workspaceViewStorageKey\(baseViewStorageKey, viewStateScope\)/);
  assert.match(source, /fullscreen: isFs/);
  assert.match(source, /const savedFullscreenAnchor = isPdfFullscreenRef\.current\s*\?\s*captureCurrentPdfAnchor\(\)/);
  assert.match(source, /if \(was !== isFs\) persistViewNow\(true\)/);
  assert.match(source, /persistViewRef\.current\?\.\(true, false\)/);
  assert.match(source, /if \(fullscreenRestoreAttempted\.current \|\| !viewReady \|\| !shortcutOwner\) return/);
  assert.match(source, /if \(initialView\.fullscreen !== true \|\| isFs\) return/);
  assert.match(source, /fullscreenRestorePending\.current = true/);
  assert.match(source, /fullscreenAnchor\.current = initialView\.fullscreenAnchor \?\? \{ x: 0\.5, y: 0\.5 \}/);
  assert.match(source, /setFit\(initialLayerView\.fit\);\s*setZoom\(initialLayerView\.zoom\)/);
  assert.match(source, /if \(!restoringSavedFullscreen\) applyFitMode\('page'\)/);
});

test('closing a file flushes the view for each open pane before removing it', () => {
  const start = source.indexOf('const closeDocument = (docId: string) => {');
  assert.ok(start > 0, 'close handler exists');
  const block = source.slice(start, start + 500);
  assert.match(block, /if \(layout\.primaryId === docId\) persistPaneView\(docId, 'primary'\)/);
  assert.match(block, /if \(layout\.secondaryId === docId\) persistPaneView\(docId, 'secondary'\)/);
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
