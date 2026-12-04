import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { shouldAutoLockHorizontalPan } from './fullscreen-horizontal-pan.ts';

const base = { fullscreen: true, fit: null, contentWidth: 412, viewportWidth: 412, horizontalPadding: 12 };

test('a page that fills the width never pans sideways', () => {
  assert.equal(shouldAutoLockHorizontalPan(base), true);
  assert.equal(shouldAutoLockHorizontalPan({ ...base, fit: 'width' }), true);
  assert.equal(shouldAutoLockHorizontalPan({ ...base, fit: 'fill' }), true);
  assert.equal(shouldAutoLockHorizontalPan({ ...base, fit: 'stretch' }), true);
});

test('fit-width stays locked even before the layout is measured', () => {
  assert.equal(shouldAutoLockHorizontalPan({ ...base, fit: 'width', contentWidth: Number.POSITIVE_INFINITY }), true);
});

test('the reader padding plus rounding slack is not pannable', () => {
  // Vertical fullscreen layouts reserve 12px of padding on each side.
  assert.equal(shouldAutoLockHorizontalPan({ ...base, contentWidth: 412 + 24 }), true);
  assert.equal(shouldAutoLockHorizontalPan({ ...base, contentWidth: 412 + 25 }), true);
});

test('zooming past the width frees horizontal pan again', () => {
  assert.equal(shouldAutoLockHorizontalPan({ ...base, contentWidth: 412 + 26 }), false);
  assert.equal(shouldAutoLockHorizontalPan({ ...base, contentWidth: 900 }), false);
});

test('windowed readers and unmeasured viewports keep free pan', () => {
  assert.equal(shouldAutoLockHorizontalPan({ ...base, fullscreen: false }), false);
  assert.equal(shouldAutoLockHorizontalPan({ ...base, viewportWidth: 0 }), false);
  assert.equal(shouldAutoLockHorizontalPan({ ...base, contentWidth: Number.NaN }), false);
});

test('the workspace wires the auto lock into the pan lock ref', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  assert.match(workspace, /shouldAutoLockHorizontalPan\(\{/);
  assert.match(workspace, /const horizontalPanAutoLocked = shouldAutoLockHorizontalPan\(\{/);
  assert.match(
    workspace,
    /horizontalPanLockedRef\.current = !pageSettings\.freePaperMovement\s+&& \(\(\(isPdfFullscreen \|\| isFullscreenPptx\) && \(horizontalPanLocked \|\| horizontalPanAutoLocked\)\) \|\| \(normalReaderLockScope && horizontalPanAutoLocked\)\);/,
  );
});

test('normal mode fit-width also locks sideways drift (tablet report), except horizontal-scroll documents', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  assert.match(workspace, /const normalReaderLockScope = !isFs && layer === 'page' && \(meta\?\.kind === 'pdf' \|\| meta\?\.kind === 'pptx'\) && !\(layout\?\.horizontal\);/);
  assert.match(workspace, /fullscreen: isPdfFullscreen \|\| isFullscreenPptx \|\| normalReaderLockScope,/);
  // The pure helper locks a width fit once it is told the reader is in scope, windowed or not.
  assert.equal(shouldAutoLockHorizontalPan({ fullscreen: true, fit: 'width', contentWidth: 1000, viewportWidth: 1000, horizontalPadding: 12 }), true);
  assert.equal(shouldAutoLockHorizontalPan({ fullscreen: true, fit: null, contentWidth: 1600, viewportWidth: 1000, horizontalPadding: 12 }), false);
});

test('Free paper movement is an opt-in page setting (default off) that bypasses every horizontal pan lock', async () => {
  const { readFile } = await import('node:fs/promises');
  const ws = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  const ps = await readFile(new URL('./page-settings.ts', import.meta.url), 'utf8');
  const panel = await readFile(new URL('../components/page-settings-panel.tsx', import.meta.url), 'utf8');
  assert.match(ps, /freePaperMovement: false,/);
  assert.match(ps, /freePaperMovement: saved\.freePaperMovement === true/);
  assert.match(ws, /horizontalPanLockedRef\.current = !pageSettings\.freePaperMovement/);
  assert.match(ws, /if \(!horizontalPanAutoLocked \|\| pageSettings\.freePaperMovement\) return;/);
  assert.match(panel, /toggle-free-paper-movement/);
});
