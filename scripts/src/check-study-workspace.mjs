import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

// Run with the app workflow active. All test records live in an isolated browser profile.
const browser = await chromium.launch({ executablePath: '/repl/tools/bin/chromium', headless: true, args: ['--no-sandbox'] });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
const el = (id) => page.getByTestId(id);
const pause = (ms = 600) => page.waitForTimeout(ms);
const checkExpr = async (value) => assert.equal(await el('input-calc-expression').inputValue(), value);

try {
  await page.goto('http://localhost:80/', { waitUntil: 'networkidle' });
  await el('button-calculator').click();
  await el('input-calc-expression').fill('7*8');
  await el('input-calc-expression').press('Enter');
  assert.equal((await el('text-calc-result').textContent()).trim(), '56');
  await el('calc-key-m+').click();
  await el('input-calc-expression').fill('123+4');
  await el('button-calc-close').click();
  assert.equal(await el('calculator').isVisible(), false);
  await el('button-calculator').click();
  await checkExpr('123+4');
  await el('button-calc-minimize').click();
  await el('button-calc-restore').click();
  await checkExpr('123+4');
  await pause(100);
  await page.reload({ waitUntil: 'networkidle' });
  await el('button-calculator').click();
  await checkExpr('123+4');
  let state = await page.evaluate(() => JSON.parse(localStorage.getItem('aew:calculator')));
  assert.equal(state.vars.Ans, 56);
  assert.equal(state.vars.M, 56);
  await el('button-calc-history').click();
  await el('button-calc-history-0').click();
  await el('calc-key-+').click();
  await el('calc-key-2').click();
  await el('calc-key-=').click();
  assert.equal((await el('text-calc-result').textContent()).trim(), '58');
  await el('button-calc-close').click();
  console.log('PASS calculator hide/minimize/reload/memory/history continuation');

  // A real, tiny, four-page PDF, with mixed page sizes.
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R 5 0 R 7 0 R 9 0 R] /Count 4 >>'];
  for (let n = 0; n < 4; n++) {
    const h = n === 1 ? 700 : 842;
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 ${h}] /Resources << >> /Contents ${4 + n * 2} 0 R >>`);
    const content = `0.1 0.5 0.5 RG 2 w 50 50 450 ${h - 100} re S\n`;
    objects.push(`<< /Length ${content.length} >>\nstream\n${content}endstream`);
  }
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((obj, i) => { offsets.push(Buffer.byteLength(pdf)); pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`; });
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.slice(1).map((off) => `${String(off).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  await el('input-file').setInputFiles({ name: 'Scrolling regression.pdf', mimeType: 'application/pdf', buffer: Buffer.from(pdf) });
  await page.getByText('Scrolling regression', { exact: true }).first().dblclick();
  await el('floating-toolbar').waitFor();
  await el('canvas-pdf-page-1').waitFor();
  await el('input-mode-write').click();
  await pause(1200);
  assert.equal(await el('text-render-error').count(), 0);
  const docUrl = page.url();
  await el('button-open-calculator').click();
  await checkExpr('Ans+2');
  await el('button-calc-close').click();

  const draw = async (n) => {
    const surface = el(`page-slot-${n}`).getByTestId('annotation-surface');
    const rect = await surface.boundingBox();
    assert.ok(rect);
    const x = rect.x + Math.min(rect.width / 3, 180), y = Math.max(180, rect.y + 150);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 80, y + 40, { steps: 12 });
    await page.mouse.up();
    await pause(650);
  };
  await draw(1);
  await el('input-page-number').fill('2');
  await el('input-page-number').press('Enter');
  await pause(1000);
  assert.equal(await el('input-page-number').inputValue(), '2');
  await draw(2);
  await page.evaluate(() => { document.querySelector('[data-testid="workspace-scroll"]').scrollTop = 100000; });
  await pause(1000);
  assert.equal(await el('input-page-number').inputValue(), '4');
  const canvasCount = await page.locator('canvas[data-testid^="canvas-pdf-page-"]').count();
  assert.ok(canvasCount <= 3, `Only near pages should have canvases; got ${canvasCount}`);
  await page.keyboard.press('Control+.');
  await page.getByTestId('button-show-toolbar').waitFor({ timeout: 2000 });
  await page.getByTestId('button-show-toolbar').click();
  await el('floating-toolbar').waitFor();
  await page.reload({ waitUntil: 'networkidle' });
  await el('floating-toolbar').waitFor();
  const records = await page.evaluate(async () => {
    const dbModule = await import('/src/lib/db.ts');
    const id = location.pathname.split('/').pop();
    return Promise.all([1, 2].map((n) => dbModule.getAnnotations(dbModule.annKey(id, 'page', n))));
  });
  assert.equal(records[0].length, 1);
  assert.equal(records[1].length, 1);
  assert.notEqual(records[0][0].id, records[1][0].id);
  assert.equal(page.url(), docUrl);
  assert.deepEqual(errors, []);
  console.log('PASS mixed-size continuous PDF, page navigation, bounded canvases, per-page annotation reload, toolbar hide/show, document calculator continuity');
} finally {
  await browser.close();
}
