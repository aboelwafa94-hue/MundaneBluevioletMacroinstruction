import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ executablePath: '/repl/tools/bin/chromium', headless: true, args: ['--no-sandbox'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const el = (id) => page.getByTestId(id);
const wait = (ms = 550) => page.waitForTimeout(ms);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
try {
  await page.goto('http://localhost:80/', { waitUntil: 'networkidle' });
  const id = await page.evaluate(async () => {
    const db = await import('/src/lib/db.ts');
    const id = crypto.randomUUID();
    await db.createDoc({ id, kind: 'note', title: 'Presenter regression', pageCount: 4,
      createdAt: Date.now(), updatedAt: Date.now(), openedAt: null, favorite: false,
      folderId: null, size: 0, thumbnail: null, lastPage: 1, paper: 'plain' });
    return id;
  });
  await page.goto(`http://localhost:80/document/${id}`, { waitUntil: 'networkidle' });
  await el('floating-toolbar').waitFor();
  if (await el('workspace-scroll').getAttribute('data-input-mode') !== 'write') {
    await el('button-radial-open').click();
    await el('radial-input-mode').click();
    await el('button-radial-close').click();
  }
  const records = () => page.evaluate(async (id) => {
    const db = await import('/src/lib/db.ts');
    return db.getAnnotations(db.annKey(id, 'page', 1));
  }, id);
  const drag = async () => {
    await page.mouse.move(650, 400); await page.mouse.down();
    await page.mouse.move(720, 450, { steps: 15 }); await page.mouse.up(); await wait();
  };
  await page.keyboard.press('b');
  assert.equal(await el('workspace-scroll').getAttribute('data-presenter'), 'on');
  await page.mouse.move(650, 400); await wait(150);
  assert.equal(await el('presenter-pointer').evaluate((e) => getComputedStyle(e).opacity), '1');
  assert.equal(await el('annotation-surface').first().evaluate((e) => getComputedStyle(e).cursor), 'none');
  await drag();
  assert.equal((await records()).length, 0, 'Pointer must never create annotations');
  await page.keyboard.press('Escape');
  assert.equal(await el('workspace-scroll').getAttribute('data-presenter'), 'hidden');
  await drag();
  assert.equal((await records()).length, 0, 'Hidden presenter still must not annotate');
  await page.keyboard.press('b');
  assert.equal(await el('workspace-scroll').getAttribute('data-presenter'), 'on');
  await page.keyboard.press('b');
  assert.equal(await el('workspace-scroll').getAttribute('data-presenter'), 'off');
  await drag();
  assert.equal((await records()).length, 1, 'Disabling pointer restores writing');
  console.log('PASS pointer visibility, clear/show, cursor replacement, no saved marks, restored Write mode');

  await page.keyboard.press('Alt+c');
  await el('input-calc-expression').fill('12+34');
  await page.keyboard.press('Alt+c');
  assert.equal(await el('calculator').isVisible(), false);
  await page.keyboard.press('Alt+c');
  assert.equal(await el('input-calc-expression').inputValue(), '12+34');
  await el('button-calc-close').click();
  await el('button-header-fullscreen').click();
  await wait(150);
  assert.equal(await page.evaluate(() => !!document.fullscreenElement), true);
  await el('button-open-shortcuts').click();
  await el('dialog-shortcut-settings').waitFor();
  const capture = async (action, key) => {
    await el(`button-capture-${action}`).click();
    await page.keyboard.press(key);
    await el('text-detected-key').waitFor();
    await el('button-capture-save').click();
  };
  await el('pointer-style-ring').click();
  await el('pointer-color-2fc6c0').click();
  await el('input-pointer-size').fill('32');
  await capture('toggleLaser', 'F8');
  await capture('toggleMode', 'F9');
  // Capturing P must not activate the pen and creates a visible conflict.
  await capture('toolHighlight', 'p');
  await el('text-shortcut-conflict').waitFor();
  await el('button-unbind-toolHighlight').click();
  assert.equal(await el('text-shortcut-conflict').count(), 0);
  await capture('nextPage', 'MediaTrackNext');
  await el('dialog-shortcut-settings').getByRole('button', { name: 'Close', exact: true }).click();
  await page.keyboard.press('F9');
  assert.equal(await el('workspace-scroll').getAttribute('data-input-mode'), 'scroll');
  await page.keyboard.press('F8');
  await page.mouse.move(650, 400); await wait(100);
  assert.equal(await el('presenter-pointer').getAttribute('data-style'), 'ring');
  await page.keyboard.press('MediaTrackNext');
  await wait(900);
  assert.equal(await el('input-page-number').inputValue(), '2');
  await el('button-header-fullscreen').click();
  await page.reload({ waitUntil: 'networkidle' });
  await el('button-open-shortcuts').click();
  assert.equal((await el('text-binding-toggleLaser').textContent()).trim(), 'F8');
  assert.equal((await el('text-binding-toggleMode').textContent()).trim(), 'F9');
  assert.equal(await el('input-pointer-size').inputValue(), '32');
  assert.equal(await el('pointer-style-ring').getAttribute('aria-checked'), 'true');
  await el('button-reset-shortcuts').click();
  assert.equal((await el('text-binding-toggleLaser').textContent()).trim(), 'B');
  assert.equal((await el('text-binding-nextPage').textContent()).trim(), 'PageDown');
  assert.equal(await el('text-shortcut-conflict').count(), 0);
  assert.deepEqual(errors, []);
  console.log('PASS focused calculator remote toggle, fullscreen settings, capture/media-key dispatch, conflicts/unbind, local persistence, reset defaults');
} finally {
  await browser.close();
}
