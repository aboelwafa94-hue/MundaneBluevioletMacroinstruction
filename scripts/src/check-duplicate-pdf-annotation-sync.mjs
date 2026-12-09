import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const browser = await chromium.launch({
  executablePath: '/repl/tools/bin/chromium',
  headless: true,
  args: ['--no-sandbox'],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
const el = (id) => page.getByTestId(id);
const pane = (side) => el(`workspace-pane-${side}`);

function makePdf() {
  const pageObjects = [];
  const contents = [];
  for (let index = 0; index < 3; index++) {
    const pageObject = 3 + index * 2;
    const contentObject = pageObject + 1;
    const content = `0.1 0.4 0.6 RG 5 w 35 35 525 772 re S\n`;
    pageObjects.push(`${pageObject} 0 R`);
    contents.push({
      page: `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << >> /Contents ${contentObject} 0 R >>`,
      stream: `<< /Length ${content.length} >>\nstream\n${content}endstream`,
    });
  }
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${pageObjects.join(' ')}] /Count ${contents.length} >>`,
    ...contents.flatMap(({ page: pdfPage, stream }) => [pdfPage, stream]),
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf);
}

const annotationKey = (docId) => `${docId}::page::1`;
const readAnnotations = (key) => page.evaluate(async (storageKey) => {
  const db = await import('/src/lib/db.ts');
  return db.getAnnotations(storageKey);
}, key);
const listDocs = () => page.evaluate(async () => {
  const db = await import('/src/lib/db.ts');
  return db.listDocs();
});

async function waitForDuplicatePanes() {
  await page.waitForFunction(() => ['primary', 'secondary'].every((side) =>
    document.querySelector(`[data-testid="workspace-pane-${side}"] [data-testid="workspace-scroll"]`)
      ?.getAttribute('data-view-ready') === 'true'
  ), null, { timeout: 15000 });
  await page.waitForFunction(() => {
    const primary = document.querySelector('[data-testid="workspace-pane-primary"] [data-testid="annotation-surface"]');
    const secondary = document.querySelector('[data-testid="workspace-pane-secondary"] [data-testid="annotation-surface"]');
    return primary && secondary && primary.getAttribute('data-annotation-key') === secondary.getAttribute('data-annotation-key');
  }, null, { timeout: 10000 });
}

async function focusPane(side) {
  if (await page.evaluate(() => JSON.parse(localStorage.getItem('aew:multi-workspace') || '{}').activePane) === side) return;
  const box = await pane(side).boundingBox();
  assert.ok(box, `The ${side} pane should be visible`);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.45);
  await page.waitForFunction((expected) =>
    JSON.parse(localStorage.getItem('aew:multi-workspace') || '{}').activePane === expected,
  side, { timeout: 10000 });
}

async function preparePenForPane(side) {
  await focusPane(side);
  const surface = pane(side).locator('[data-testid="page-slot-1"] [data-testid="annotation-surface"]').first();
  if (await surface.getAttribute('data-tool') !== 'pen') {
    const closedPen = el('radial-closed-tool-pen');
    if (await closedPen.isVisible().catch(() => false)) {
      await closedPen.click();
    } else {
      const radialOpen = el('button-radial-open');
      if (await radialOpen.isVisible().catch(() => false)) await radialOpen.click();
      await el('radial-tool-pen').waitFor({ state: 'visible' });
      await el('radial-tool-pen').click();
    }
  }
  if (await pane(side).getByTestId('workspace-scroll').getAttribute('data-input-mode') !== 'write') {
    const toggle = pane(side).getByTestId('button-pen-scroll-write-toggle');
    if (await toggle.isVisible().catch(() => false)) await toggle.click();
    else await page.keyboard.press('v');
  }
  await page.waitForFunction((paneName) => {
    const surfaceNode = document.querySelector(
      `[data-testid="workspace-pane-${paneName}"] [data-testid="page-slot-1"] [data-testid="annotation-surface"]`,
    );
    return surfaceNode?.getAttribute('data-tool') === 'pen'
      && surfaceNode.getAttribute('data-interactive') === 'true';
  }, side, { timeout: 10000 });
  return surface;
}

async function drawStroke(surface, xOffset, yOffset) {
  const box = await surface.boundingBox();
  assert.ok(box && box.width > 200 && box.height > 200, 'The PDF annotation surface should be visible');
  const x = box.x + xOffset;
  const y = box.y + yOffset;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 30, y + 20, { steps: 2 });
  await page.mouse.move(x + 95, y + 45, { steps: 4 });
  await page.mouse.up();
}

async function waitForAnnotations(key, count) {
  await page.waitForFunction(async ({ storageKey, expected }) => {
    const db = await import('/src/lib/db.ts');
    return (await db.getAnnotations(storageKey)).length === expected;
  }, { storageKey: key, expected: count }, { timeout: 10000 });
}

async function waitForObjectInBothPanes(id, present) {
  const deadline = Date.now() + 10000;
  let states = [];
  while (Date.now() < deadline) {
    states = await page.evaluate((objectId) => ['primary', 'secondary'].map((side) => {
      const surface = document.querySelector(`[data-testid="workspace-pane-${side}"] [data-testid="annotation-surface"]`);
      return Boolean(surface?.querySelector(`[data-annotation-object-id="${objectId}"]`));
    }), id);
    if (states.every((exists) => exists === present)) return;
    await page.waitForTimeout(100);
  }
  assert.deepEqual(states, [present, present], `Both PDF panes should ${present ? 'show' : 'remove'} annotation ${id}`);
}

try {
  await page.goto('http://localhost:80/', { waitUntil: 'networkidle' });
  await page.locator('.startup-splash').waitFor({ state: 'detached', timeout: 10000 });
  await el('input-file').setInputFiles([
    { name: 'Shared Annotation Sync.pdf', mimeType: 'application/pdf', buffer: makePdf() },
  ]);
  await page.getByText('Shared Annotation Sync', { exact: true }).first().waitFor();
  await page.getByText('Shared Annotation Sync', { exact: true }).first().dblclick();
  await el('workspace-tabs').waitFor();
  await el('canvas-pdf-page-1').waitFor();

  const docsBefore = await listDocs();
  const doc = docsBefore.find((entry) => entry.title === 'Shared Annotation Sync');
  assert.ok(doc, 'The imported PDF should exist once in local storage');
  assert.equal(docsBefore.filter((entry) => entry.id === doc.id).length, 1);

  // Open the library drawer and drag the same PDF to the opposite edge.
  // This is the normal duplicate-view flow and keeps one document ID.
  const edge = await el('workspace-edge-swipe-right').boundingBox();
  assert.ok(edge, 'The library edge gesture should be available');
  const edgeX = edge.x + edge.width / 2;
  const edgeY = edge.y + Math.min(edge.height - 8, 240);
  await page.mouse.move(edgeX, edgeY);
  await page.mouse.down();
  await page.mouse.move(edgeX - 70, edgeY, { steps: 4 });
  await page.mouse.up();
  await page.waitForFunction(() =>
    document.querySelector('[data-testid="files-sidebar"]')?.getAttribute('aria-hidden') === 'false',
  null, { timeout: 10000 });
  const dragHandle = await el(`sidebar-file-drag-${doc.id}`).boundingBox();
  const body = await el('multi-pdf-workspace').boundingBox();
  assert.ok(dragHandle && body, 'The open PDF and workspace should be accessible');
  await page.mouse.move(dragHandle.x + dragHandle.width / 2, dragHandle.y + dragHandle.height / 2);
  await page.mouse.down();
  await page.mouse.move(body.x + 8, body.y + body.height / 2, { steps: 12 });
  await page.mouse.up();
  await waitForDuplicatePanes();

  const key = annotationKey(doc.id);
  assert.equal(await pane('primary').getByTestId('page-slot-1').getAttribute('data-current-page'), 'true');
  assert.equal(await pane('secondary').getByTestId('page-slot-1').getAttribute('data-current-page'), 'true');
  assert.equal(await pane('primary').locator('[data-testid="annotation-surface"]').getAttribute('data-annotation-key'), key);
  assert.equal(await pane('secondary').locator('[data-testid="annotation-surface"]').getAttribute('data-annotation-key'), key);
  assert.equal((await listDocs()).filter((entry) => entry.id === doc.id).length, 1,
    'Showing one PDF twice must not create a second library entry');
  assert.equal(await page.locator('[data-testid^="workspace-tab-"]').count(), 1,
    'The duplicated view must keep a single document tab');

  const primarySurface = await preparePenForPane('primary');
  await drawStroke(primarySurface, 125, 140);
  await waitForAnnotations(key, 1);
  await page.waitForTimeout(600);
  let stored = await readAnnotations(key);
  assert.equal(stored.length, 1, 'The annotation should remain saved after the debounce window');
  const firstId = stored[0].id;
  await waitForObjectInBothPanes(firstId, true);

  // Undo the first mark and verify the other pane receives the same update.
  // The shortcut dispatcher intentionally ignores keyboard events while a
  // toolbar button retains focus, so blur it before sending the real shortcut.
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('Control+z');
  await waitForAnnotations(key, 0);
  await waitForObjectInBothPanes(firstId, false);

  // Draw again, then delete the selected mark using the existing page tools.
  const secondSurface = await preparePenForPane('primary');
  await drawStroke(secondSurface, 180, 225);
  await waitForAnnotations(key, 1);
  await page.waitForTimeout(600);
  stored = await readAnnotations(key);
  assert.equal(stored.length, 1, 'The second annotation should remain saved after the debounce window');
  const deletedId = stored[0].id;
  await waitForObjectInBothPanes(deletedId, true);
  const clearButton = el('radial-clear');
  if (!(await clearButton.isVisible().catch(() => false))) {
    const radialOpen = el('button-radial-open');
    if (await radialOpen.isVisible().catch(() => false)) await radialOpen.click();
    await el('radial-utility-menu').click({ force: true });
    await clearButton.waitFor({ state: 'visible' });
  }
  await clearButton.click({ force: true });
  await el('button-confirm').waitFor({ state: 'visible' });
  await el('button-confirm').click();
  await waitForAnnotations(key, 0);
  await waitForObjectInBothPanes(deletedId, false);

  // A fresh annotation must remain visible from both instances after reloading the same file.
  const finalSurface = await preparePenForPane('primary');
  await drawStroke(finalSurface, 245, 310);
  await waitForAnnotations(key, 1);
  await page.waitForTimeout(600);
  stored = await readAnnotations(key);
  assert.equal(stored.length, 1, 'The final annotation should be saved before reopening the PDF');
  const persistedId = stored[0].id;
  await waitForObjectInBothPanes(persistedId, true);
  await page.reload({ waitUntil: 'networkidle' });
  const restoreStartup = el('button-restore-startup-session');
  if (await restoreStartup.isVisible().catch(() => false)) await restoreStartup.click();
  await page.waitForFunction(() =>
    document.querySelector('[data-testid="multi-pdf-workspace"]')?.getAttribute('data-workspace-mode') === 'split',
  null, { timeout: 15000 });
  await waitForDuplicatePanes();
  await waitForAnnotations(key, 1);
  await waitForObjectInBothPanes(persistedId, true);
  assert.equal((await listDocs()).filter((entry) => entry.id === doc.id).length, 1);
  assert.equal(await page.locator('[data-testid^="workspace-tab-"]').count(), 1);
  assert.deepEqual(errors, [], 'Shared PDF annotation changes should not produce browser errors');
  console.log('PASS duplicate views share PDF annotations across drawing, undo, deletion, and reload without duplicating the library record');
} finally {
  await context.close();
  await browser.close();
}
