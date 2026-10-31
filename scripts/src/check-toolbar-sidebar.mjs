import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ executablePath: '/repl/tools/bin/chromium', headless: true, args: ['--no-sandbox'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const el = (id) => page.getByTestId(id);
const errors = [];
let ids = [];
page.on('pageerror', (e) => errors.push(e.message));
try {
  await page.goto('http://localhost:80/', { waitUntil: 'networkidle' });
  ids = await page.evaluate(async () => {
    const db = await import('/src/lib/db.ts');
    const make = (title, openedAt) => ({
      id: crypto.randomUUID(), kind: 'note', title, pageCount: 3,
      createdAt: Date.now(), updatedAt: Date.now(), openedAt, favorite: false,
      folderId: null, size: 0, thumbnail: null, lastPage: 1, paper: 'plain',
    });
    const a = make('Sidebar First', Date.now() - 1000);
    const b = make('Sidebar Second', Date.now());
    await Promise.all([db.createDoc(a), db.createDoc(b)]);
    return [a.id, b.id];
  });
  await page.goto(`http://localhost:80/document/${ids[0]}`, { waitUntil: 'networkidle' });
  await el('floating-toolbar').waitFor();

  await el('button-toolbar-style').click();
  assert.equal(await page.locator('[data-toolbar-style="compact"]').count(), 1);
  assert.equal(await el('quick-color-13213a').isVisible(), true);
  assert.equal(await el('quick-width-3').isVisible(), true);
  assert.equal(await el('button-color').isVisible(), false);
  const rowSpread = await page.locator('[data-toolbar-style="compact"] button').evaluateAll((buttons) => {
    const visible = buttons.map((b) => b.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
    return visible.length ? Math.max(...visible.map((r) => r.top)) - Math.min(...visible.map((r) => r.top)) : Infinity;
  });
  assert.ok(rowSpread < 10, `Compact controls should fit in one row (vertical spread: ${rowSpread}px)`);
  await el('quick-color-13213a').click();
  await el('quick-width-3').click();
  assert.equal(await el('quick-width-3').getAttribute('aria-pressed'), 'true');
  await page.screenshot({ path: '/tmp/abu-el-wafa-toolbar-compact.png' });
  await page.reload({ waitUntil: 'networkidle' });
  assert.equal(await page.locator('[data-toolbar-style="compact"]').count(), 1, 'Toolbar choice should persist');
  await el('button-toolbar-style').click();
  assert.equal(await page.locator('[data-toolbar-style="classic"]').count(), 1);
  assert.equal(await el('button-color').isVisible(), true);

  await el('button-header-toggle-files').click();
  await el('files-sidebar').waitFor();
  assert.equal(await el(`sidebar-file-${ids[0]}`).count(), 1);
  assert.equal(await el(`sidebar-file-${ids[1]}`).count(), 1);
  await el('input-sidebar-file-search').fill('Second');
  assert.equal(await el(`sidebar-file-${ids[0]}`).count(), 0);
  assert.equal(await el(`sidebar-file-${ids[1]}`).count(), 1);
  await el(`sidebar-file-${ids[1]}`).click();
  await page.waitForURL(`**/document/${ids[1]}`);
  assert.equal((await el('text-doc-title').textContent()).trim(), 'Sidebar Second');
  assert.equal(await el('files-sidebar').count(), 0, 'Sidebar should close on document switch');
  await page.keyboard.press('Control+Shift+O');
  await el('files-sidebar').waitFor();
  await el('button-close-files-sidebar').click();
  assert.equal(await el('files-sidebar').count(), 0);
  assert.equal(await el('input-mode-scroll').getAttribute('aria-pressed'), 'true');
  await el('button-open-shortcuts').click();
  assert.equal((await el('text-binding-toggleFiles').textContent()).trim(), 'Ctrl+Shift+O');
  await el('button-reset-shortcuts').click();
  assert.deepEqual(errors, []);
  console.log('PASS compact/classic controls and saved style, quick palette/thickness, searchable recent-file sidebar, document switch, default shortcut');
} finally {
  if (ids.length) {
    try {
      await page.evaluate(async (ids) => {
        const db = await import('/src/lib/db.ts');
        await Promise.all(ids.map((id) => db.deleteDoc(id)));
      }, ids);
    } catch { /* Browser may already be on a closed/test page. */ }
  }
  await browser.close();
}
