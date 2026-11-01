import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ executablePath: '/repl/tools/bin/chromium', headless: true, args: ['--no-sandbox'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
const el = (id) => page.getByTestId(id);
const pause = (ms = 400) => page.waitForTimeout(ms);

function makePdf(color) {
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R 5 0 R 7 0 R 9 0 R] /Count 4 >>'];
  for (let n = 0; n < 4; n++) {
    const h = n === 1 ? 700 : 842;
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 ${h}] /Resources << >> /Contents ${4 + n * 2} 0 R >>`);
    const content = `${color} RG 4 w 40 40 500 ${h - 80} re S\n`;
    objects.push(`<< /Length ${content.length} >>\nstream\n${content}endstream`);
  }
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((obj, i) => { offsets.push(Buffer.byteLength(pdf)); pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`; });
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.slice(1).map((off) => `${String(off).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf);
}

try {
  await page.goto('http://localhost:80/', { waitUntil: 'networkidle' });
  await el('input-file').setInputFiles([
    { name: 'Multi A.pdf', mimeType: 'application/pdf', buffer: makePdf('0.1 0.4 0.6') },
    { name: 'Multi B.pdf', mimeType: 'application/pdf', buffer: makePdf('0.7 0.2 0.1') },
  ]);
  await page.getByText('Multi A', { exact: true }).first().waitFor();
  await page.getByText('Multi A', { exact: true }).first().dblclick();
  await el('workspace-tabs').waitFor();
  await el('canvas-pdf-page-1').waitFor();

  const docs = await page.evaluate(async () => {
    const db = await import('/src/lib/db.ts');
    return db.listDocs();
  });
  const first = docs.find((doc) => doc.title === 'Multi A');
  const second = docs.find((doc) => doc.title === 'Multi B');
  assert.ok(first && second, 'Both imported PDFs should be available as local workspace tabs');
  const savedView = (id) => page.evaluate((docId) => JSON.parse(localStorage.getItem(`aew:view:${docId}`)), id);

  await el('select-workspace-mode').selectOption('split');
  await el('select-add-workspace-document').selectOption(second.id);
  const primary = el('workspace-pane-primary');
  const secondary = el('workspace-pane-secondary');
  await primary.getByTestId('canvas-pdf-page-1').waitFor();
  await secondary.getByTestId('canvas-pdf-page-1').waitFor();
  await page.waitForFunction(() => ['primary', 'secondary'].every((pane) =>
    document.querySelector(`[data-testid="workspace-pane-${pane}"] [data-testid="workspace-scroll"]`)?.getAttribute('data-view-ready') === 'true'
  ), null, { timeout: 10000 });
  await pause(700);
  assert.equal(await primary.getByTestId('text-doc-title').textContent(), 'Multi A');
  assert.equal(await secondary.getByTestId('text-doc-title').textContent(), 'Multi B');

  const primaryScroll = primary.getByTestId('workspace-scroll');
  const secondaryScroll = secondary.getByTestId('workspace-scroll');
  await page.waitForFunction(() => ['primary', 'secondary'].every((pane) => {
    const node = document.querySelector(`[data-testid="workspace-pane-${pane}"] [data-testid="workspace-scroll"]`);
    return node && node.scrollHeight > node.clientHeight + 500;
  }), null, { timeout: 10000 });
  await primaryScroll.evaluate((node) => { node.scrollTop = Math.min(500, (node.scrollHeight - node.clientHeight) * 0.4); });
  await secondaryScroll.evaluate((node) => { node.scrollTop = Math.min(800, (node.scrollHeight - node.clientHeight) * 0.7); });
  await pause(500);
  const scrolls = await page.evaluate(() => ({
    primary: document.querySelector('[data-testid="workspace-pane-primary"] [data-testid="workspace-scroll"]').scrollTop,
    secondary: document.querySelector('[data-testid="workspace-pane-secondary"] [data-testid="workspace-scroll"]').scrollTop,
    primaryMax: document.querySelector('[data-testid="workspace-pane-primary"] [data-testid="workspace-scroll"]').scrollHeight - document.querySelector('[data-testid="workspace-pane-primary"] [data-testid="workspace-scroll"]').clientHeight,
    secondaryMax: document.querySelector('[data-testid="workspace-pane-secondary"] [data-testid="workspace-scroll"]').scrollHeight - document.querySelector('[data-testid="workspace-pane-secondary"] [data-testid="workspace-scroll"]').clientHeight,
  }));
  assert.ok(scrolls.primary > 300 && scrolls.secondary > 600, `Each split pane should scroll independently: ${JSON.stringify(scrolls)}`);
  const savedFirstWhileOpen = await page.evaluate((id) => JSON.parse(localStorage.getItem(`aew:view:${id}`)), first.id);
  assert.ok(savedFirstWhileOpen?.scrollTop > 300, `Scroll position should persist locally while the PDF is open: ${JSON.stringify(savedFirstWhileOpen)}`);

  const primaryZoom = primary.getByTestId('text-zoom');
  const secondaryZoom = secondary.getByTestId('text-zoom');
  const oldPrimaryZoom = await primaryZoom.textContent();
  const oldSecondaryZoom = await secondaryZoom.textContent();
  await primary.getByTestId('button-zoom-in').click();
  await pause(250);
  assert.notEqual(await primaryZoom.textContent(), oldPrimaryZoom, 'Zooming the primary pane should update its own zoom');
  assert.equal(await secondaryZoom.textContent(), oldSecondaryZoom, 'Zooming one pane must not change the other pane');

  await el('split-ratio-33').click();
  await pause(100);
  let savedLayout = await page.evaluate(() => JSON.parse(localStorage.getItem('aew:multi-workspace')));
  assert.ok(Math.abs(savedLayout.ratio - 1 / 3) < 0.01, '1/3 split preset should persist');
  const splitBox = await el('split-workspace-panes').boundingBox();
  const dividerBox = await el('workspace-split-divider').boundingBox();
  assert.ok(splitBox && dividerBox);
  await page.mouse.move(dividerBox.x + dividerBox.width / 2, dividerBox.y + dividerBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(splitBox.x + splitBox.width * 0.62, dividerBox.y + dividerBox.height / 2, { steps: 5 });
  await page.mouse.up();
  await pause(150);
  savedLayout = await page.evaluate(() => JSON.parse(localStorage.getItem('aew:multi-workspace')));
  assert.ok(savedLayout.ratio > 0.55 && savedLayout.ratio < 0.7, 'Dragging the divider should set a custom pane ratio');
  await el('select-split-orientation').selectOption('horizontal');
  assert.equal(await el('split-workspace-panes').evaluate((node) => getComputedStyle(node).flexDirection), 'column');
  await el('select-split-orientation').selectOption('vertical');
  await el('button-swap-panes').click();
  await page.waitForFunction(() => document.querySelector('[data-testid="workspace-pane-primary"] [data-testid="text-doc-title"]')?.textContent === 'Multi B', null, { timeout: 10000 });
  await el('workspace-pane-secondary').getByTestId('canvas-pdf-page-1').waitFor();
  await page.waitForFunction(() => document.querySelector('[data-testid="workspace-pane-secondary"] [data-testid="workspace-scroll"]')?.getAttribute('data-view-ready') === 'true', null, { timeout: 10000 });
  await pause(450);

  await el('select-workspace-mode').selectOption('single');
  await el(`workspace-tab-${first.id}`).click();
  await page.waitForFunction(() => document.querySelector('[data-testid="workspace-pane-primary"] [data-testid="text-doc-title"]')?.textContent === 'Multi A', null, { timeout: 10000 });
  await pause(500);
  const restored = await savedView(first.id);
  assert.ok(restored && restored.scrollTop > 300, `The first PDF should restore its saved scroll position after switching tabs: ${JSON.stringify({ scrolls, restored })}`);

  await el('select-workspace-mode').selectOption('floating');
  const floating = el('floating-pdf-window');
  await floating.waitFor();
  const floatingDoc = floating.getByTestId('workspace-pane-secondary');
  const mainPage = await el('workspace-pane-primary').getByTestId('input-page-number').inputValue();
  const floatingPage = floatingDoc.getByTestId('input-page-number');
  await floatingDoc.getByTestId('button-next-page').click();
  assert.notEqual(await floatingPage.inputValue(), mainPage, 'The floating PDF should navigate independently from the main PDF');

  const beforeDrag = await floating.boundingBox();
  assert.ok(beforeDrag);
  await page.mouse.move(beforeDrag.x + 40, beforeDrag.y + 15);
  await page.mouse.down();
  await pause(50);
  await page.mouse.move(beforeDrag.x + 105, beforeDrag.y + 65, { steps: 4 });
  await page.mouse.up();
  await pause(150);
  const afterDrag = await floating.boundingBox();
  assert.ok(afterDrag && afterDrag.x !== beforeDrag.x && afterDrag.y !== beforeDrag.y, 'The floating PDF window should be draggable');

  const resize = el('floating-pdf-resize');
  const beforeResize = await floating.boundingBox();
  assert.ok(beforeResize);
  const resizeBox = await resize.boundingBox();
  assert.ok(resizeBox);
  await page.mouse.move(resizeBox.x + resizeBox.width / 2, resizeBox.y + resizeBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(resizeBox.x + resizeBox.width / 2 + 90, resizeBox.y + resizeBox.height / 2 + 60, { steps: 4 });
  await page.mouse.up();
  await pause(150);
  const afterResize = await floating.boundingBox();
  assert.ok(afterResize && afterResize.width > beforeResize.width + 30 && afterResize.height > beforeResize.height + 20, 'The floating PDF window should resize');
  await el('button-pin-floating').click();
  assert.equal(await el('button-pin-floating').getAttribute('aria-pressed'), 'true');
  await el('button-hide-floating').click();
  assert.equal(await floating.count(), 0, 'The floating PDF should be hideable without closing it');
  await el('button-show-floating').click();
  await el('floating-pdf-window').waitFor();
  await primary.getByTestId('button-header-fullscreen').click();
  await page.waitForFunction(() => Boolean(document.fullscreenElement));
  const fullscreenFloatingToggle = el('button-fullscreen-floating-toggle');
  await fullscreenFloatingToggle.waitFor();
  assert.equal(await fullscreenFloatingToggle.getAttribute('aria-pressed'), 'true', 'Fullscreen should expose the visible floating PDF control');
  await page.screenshot({ path: '/tmp/abu-el-wafa-fullscreen-floating-toggle.png' });
  await fullscreenFloatingToggle.click();
  assert.equal(await el('floating-pdf-window').count(), 0, 'The fullscreen floating control should hide the secondary PDF');
  assert.equal(await fullscreenFloatingToggle.getAttribute('aria-pressed'), 'false');
  await fullscreenFloatingToggle.click();
  await el('floating-pdf-window').waitFor();
  assert.equal(await fullscreenFloatingToggle.getAttribute('aria-pressed'), 'true', 'The same fullscreen control should restore the floating PDF');
  await primary.getByTestId('button-header-fullscreen').click();
  await page.waitForFunction(() => !document.fullscreenElement);
  await el('button-close-floating').click();
  assert.equal(await el('floating-pdf-window').count(), 0, 'The floating PDF can be closed independently');

  assert.deepEqual(errors, [], 'Multi-PDF workspace should not produce browser errors');
  console.log('PASS multi-PDF tabs, per-document view state, independent scroll/zoom, split resizing, floating PDF drag/resize/navigation and visibility controls');
} finally {
  await context.close();
  await browser.close();
}
