import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ executablePath: '/repl/tools/bin/chromium', headless: true, args: ['--no-sandbox'] });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
const el = (id) => page.getByTestId(id);
const errors = [];
let id;
page.on('pageerror', (error) => errors.push(error.message));
try {
  await page.goto('http://localhost:80/', { waitUntil: 'networkidle' });
  id = await page.evaluate(async () => {
    const db = await import('/src/lib/db.ts');
    const id = crypto.randomUUID();
    await db.createDoc({
      id, kind: 'note', title: 'Pen settings regression', pageCount: 2,
      createdAt: Date.now(), updatedAt: Date.now(), openedAt: null, favorite: false,
      folderId: null, size: 0, thumbnail: null, lastPage: 1, paper: 'plain',
    });
    return id;
  });
  await page.goto(`http://localhost:80/document/${id}`, { waitUntil: 'networkidle' });
  await el('annotation-surface').first().waitFor();
  await el('button-open-pen-settings').click();
  await el('pen-settings-dialog').waitFor();
  await page.screenshot({ path: '/tmp/abu-el-wafa-pen-settings.png' });

  assert.match(await el('text-pressure-capability').textContent(), /uniform|موحّد/);
  const smoothingTrack = await el('slider-pen-smoothing').boundingBox();
  assert.ok(smoothingTrack);
  await page.mouse.click(smoothingTrack.x + smoothingTrack.width - 4, smoothingTrack.y + smoothingTrack.height / 2);
  const smoothingThumb = el('slider-pen-smoothing').locator('[role="slider"]');
  await smoothingThumb.focus();
  await smoothingThumb.press('End');
  assert.equal(await el('text-pen-smoothing').textContent(), '100%', 'Smoothing control should support the full 0–100% range');
  await el('button-tact-optimized').click();
  assert.equal(await el('text-pen-smoothing').textContent(), '0%');
  assert.equal(await el('pen-speed-fast').getAttribute('aria-checked'), 'true');
  assert.equal(await el('toggle-pen-low-latency').isChecked(), true);
  await el('pen-speed-precise').click();
  await el('toggle-pen-gap-repair').check();
  await el('pen-pressure-off').click();
  assert.match(await el('text-pressure-capability').textContent(), /uniform|موحّد/);
  await el('pen-pressure-auto').click();

  for (const test of ['straight', 'fast', 'circle', 'arabic']) {
    await el(`pen-test-${test}`).click();
    assert.equal(await el(`pen-test-${test}`).getAttribute('aria-selected'), 'true');
  }
  const canvas = await el('pen-test-canvas').boundingBox();
  assert.ok(canvas);
  await page.mouse.move(canvas.x + 100, canvas.y + canvas.height * 0.72);
  await page.mouse.down();
  await page.mouse.move(canvas.x + 230, canvas.y + canvas.height * 0.65, { steps: 10 });
  await page.mouse.move(canvas.x + 330, canvas.y + canvas.height * 0.78, { steps: 10 });
  await page.mouse.up();
  assert.match(await el('text-pen-test-stats').textContent(), /Samples|العينات/);
  assert.match(await el('text-pen-test-stats').textContent(), /Unavailable|غير متاح/);
  const dispatchPenEvent = (type, x, y, options = {}) => el('pen-test-canvas').evaluate((canvas, args) => {
    canvas.dispatchEvent(new PointerEvent(args.type, {
      bubbles: true, cancelable: true, pointerId: 77, pointerType: 'pen', isPrimary: true,
      clientX: args.x, clientY: args.y, button: -1, buttons: 32,
      pressure: 0.35, tangentialPressure: 0.1, tiltX: 21, tiltY: -14, twist: 35, width: 2, height: 3,
      ...args.options,
    }));
  }, { type, x, y, options });
  await dispatchPenEvent('pointerdown', canvas.x + 400, canvas.y + 140, { button: 5, buttons: 32 });
  await dispatchPenEvent('pointermove', canvas.x + 420, canvas.y + 150, { button: -1, buttons: 32, pressure: 0.8, tiltX: 24 });
  await dispatchPenEvent('pointerup', canvas.x + 420, canvas.y + 150, { button: 5, buttons: 0 });
  const pointerReport = await el('text-pen-test-stats').textContent();
  assert.match(pointerReport, /pointerId:\s*77/);
  assert.match(pointerReport, /Eraser signal:\s*detected|إشارة الممحاة:\s*مرصودة/);
  assert.match(pointerReport, /tiltX:\s*21\.000–24\.000/);
  assert.match(pointerReport, /tangentialPressure:\s*0\.100–0\.100/);
  await el('button-pen-test-clear').click();

  const prefs = await page.evaluate(() => JSON.parse(localStorage.getItem('aew:pen-settings')));
  assert.equal(prefs.speedPreset, 'precise');
  assert.equal(prefs.smoothing, 0);
  assert.equal(prefs.lowLatency, true);
  assert.equal(prefs.pressureMode, 'auto');
  assert.equal(prefs.gapRepair, true);
  await el('button-close-pen-settings').click();
  await el('pen-settings-dialog').waitFor({ state: 'detached' });
  assert.equal(await el('pen-settings-dialog').count(), 0, 'Pen Settings should close before drawing on the PDF');

  if (await el('workspace-scroll').getAttribute('data-input-mode') !== 'write') await page.keyboard.press('v');
  assert.equal(await el('workspace-scroll').getAttribute('data-input-mode'), 'write', 'The write shortcut should remain active after closing Pen Settings');
  await page.waitForFunction(() => {
    const surface = document.querySelector('[data-testid="annotation-surface"]');
    return surface?.getAttribute('data-interactive') === 'true' && surface.getAttribute('data-tool') === 'pen';
  });
  const drawSegmentedStroke = async (startX, startY) => {
    const surface = el('page-slot-1').getByTestId('annotation-surface');
    const bounds = await surface.boundingBox();
    assert.ok(bounds);
    const x = bounds.x + startX, y = bounds.y + startY;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 20, y + 15);
    await page.mouse.move(x + 130, y + 15);
    await page.mouse.move(x + 146, y + 25);
    await page.mouse.up();
  };
  await drawSegmentedStroke(120, 130);
  await page.waitForTimeout(650);
  const firstSavedCount = await page.evaluate(async (docId) => {
    const db = await import('/src/lib/db.ts');
    return (await db.getAnnotations(db.annKey(docId, 'page', 1))).length;
  }, id);
  assert.equal(firstSavedCount, 1, 'Each pointer lift should persist one completed stroke');
  await drawSegmentedStroke(320, 220);
  await page.waitForTimeout(900);
  const saved = await page.evaluate(async (docId) => {
    const db = await import('/src/lib/db.ts');
    return db.getAnnotations(db.annKey(docId, 'page', 1));
  }, id);
  assert.equal(saved.length, 2, 'Separate pen lifts must stay separate annotation strokes');
  assert.ok(saved[0].breaks?.length >= 1, 'A sample gap larger than the configured limit should split the rendered path');
  assert.equal('widths' in saved[0], false, 'Mouse-only Pointer Events must not invent pressure-sensitive widths');
  await page.reload({ waitUntil: 'networkidle' });
  const persisted = await page.evaluate(() => JSON.parse(localStorage.getItem('aew:pen-settings')));
  assert.equal(persisted.speedPreset, 'precise');
  assert.equal(persisted.gapRepair, true);
  assert.deepEqual(errors, []);
  console.log('PASS TACT pen settings, local persistence, pressure fallback, Arabic test pad, conservative gap splitting and separate pen lifts');
} finally {
  if (id) {
    try {
      await page.evaluate(async (docId) => {
        const db = await import('/src/lib/db.ts');
        await db.deleteDoc(docId);
      }, id);
    } catch { /* Test page may have already closed. */ }
  }
  await browser.close();
}
