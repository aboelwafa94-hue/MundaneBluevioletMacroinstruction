import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

// Isolated profile; tests real browser Pointer Events, not the user's TACT hardware.
const browser = await chromium.launch({ executablePath: '/repl/tools/bin/chromium', headless: true, args: ['--no-sandbox'] });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
const el = (id) => page.getByTestId(id);
const pause = (ms = 600) => page.waitForTimeout(ms);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
try {
  await page.goto('http://localhost:80/', { waitUntil: 'networkidle' });
  const id = await page.evaluate(async () => {
    const db = await import('/src/lib/db.ts');
    const id = crypto.randomUUID();
    await db.createDoc({
      id, kind: 'note', title: 'Input mode regression', pageCount: 4,
      createdAt: Date.now(), updatedAt: Date.now(), openedAt: null, favorite: false,
      folderId: null, size: 0, thumbnail: null, lastPage: 1, paper: 'plain',
    });
    return id;
  });
  await page.goto(`http://localhost:80/document/${id}`, { waitUntil: 'networkidle' });
  await el('annotation-surface').first().waitFor();
  await pause();
  const scroll = () => el('workspace-scroll').evaluate((e) => e.scrollTop);
  const marks = () => page.evaluate(async (id) => {
    const db = await import('/src/lib/db.ts');
    const lists = await Promise.all([1, 2, 3, 4].map((p) => db.getAnnotations(db.annKey(id, 'page', p))));
    return lists.flat().length;
  }, id);
  const resetScroll = async () => { await el('workspace-scroll').evaluate((e) => { e.scrollTop = 56; }); await pause(150); };
  const pointerDrag = async (type, fromY, toY, buttons = 1) => {
    const x = 600;
    if (type === 'touch') {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: fromY, id: 1 }] });
      for (let i = 1; i <= 12; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + i * 2, y: fromY + (toY - fromY) * i / 12, id: 1 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      const pointerType = type === 'pen' ? 'pen' : 'mouse';
      const button = buttons === 32 ? 'back' : 'left';
      await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y: fromY, button, buttons, clickCount: 1, pointerType });
      for (let i = 1; i <= 12; i++) await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x + i * 2, y: fromY + (toY - fromY) * i / 12, button, buttons, pointerType });
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x + 24, y: toY, button, buttons: 0, clickCount: 1, pointerType });
    }
    await pause();
  };
  assert.equal(await el('workspace-scroll').getAttribute('data-input-mode'), 'scroll');
  for (const type of ['pen', 'touch', 'mouse']) {
    await resetScroll();
    const start = await scroll();
    await pointerDrag(type, 550, 300);
    assert.ok(await scroll() > start + 200, `${type} should scroll in SCROLL mode`);
    assert.equal(await marks(), 0, `${type} must not ink in SCROLL mode`);
  }
  console.log('PASS SCROLL: pen, touch and mouse drag pan without marks');
  await resetScroll();
  await el('button-radial-open').click();
  await el('radial-input-mode').click();
  await el('button-radial-close').click();
  assert.equal(await el('workspace-scroll').getAttribute('data-input-mode'), 'write');
  await page.waitForFunction(() => {
    const surface = document.querySelector('[data-testid="annotation-surface"]');
    return surface?.getAttribute('data-interactive') === 'true' && surface.getAttribute('data-tool') === 'pen';
  });
  for (const [i, type] of ['pen', 'touch', 'mouse'].entries()) {
    const start = await scroll();
    await pointerDrag(type, 350 + i * 50, 380 + i * 50);
    assert.equal(await scroll(), start, `${type} must not pan in WRITE mode`);
    assert.equal(await marks(), i + 1, `${type} must ink in WRITE mode`);
  }
  const start = await scroll();
  await page.mouse.move(650, 500);
  await page.mouse.wheel(0, 260);
  await pause();
  assert.ok(await scroll() > start + 100, 'Wheel must scroll in WRITE mode');
  await page.keyboard.press('v');
  assert.equal(await el('workspace-scroll').getAttribute('data-input-mode'), 'scroll');
  await page.keyboard.press('v');
  await page.reload({ waitUntil: 'networkidle' });
  assert.equal(await el('workspace-scroll').getAttribute('data-input-mode'), 'write');
  assert.equal(await marks(), 3);
  assert.deepEqual(errors, []);
  console.log('PASS WRITE: pen/touch/mouse ink, no drag scroll; wheel, V shortcut and persisted mode/marks');
} finally {
  await browser.close();
}
