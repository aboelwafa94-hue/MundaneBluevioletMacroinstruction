import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const browser = await chromium.launch({
  executablePath: '/repl/tools/bin/chromium',
  headless: true,
  args: ['--no-sandbox'],
});
const context = await browser.newContext({ viewport: { width: 1024, height: 576 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
const el = (id) => page.getByTestId(id);
const pane = (name) => el(`workspace-pane-${name}`);
const scrollFor = (name) => pane(name).getByTestId('workspace-scroll');
const currentPage = async (name) => scrollFor(name)
  .locator('[data-current-page="true"]')
  .first()
  .getAttribute('data-page');
const activePane = () => page.evaluate(() =>
  JSON.parse(localStorage.getItem('aew:multi-workspace') || '{}').activePane);
const annotationKey = (docId, layer, pageNumber = 1) => `${docId}::${layer}::${pageNumber}`;
const readAnnotations = (key) => page.evaluate(async (annotationRecordKey) => {
  const db = await import('/src/lib/db.ts');
  return db.getAnnotations(annotationRecordKey);
}, key);

function makePdf(color) {
  const pageObjects = [];
  const pageContents = [];
  for (let index = 0; index < 3; index++) {
    const pageObject = 3 + index * 2;
    const contentObject = pageObject + 1;
    const content = `${color} RG 5 w 35 35 525 772 re S\n`;
    pageObjects.push(`${pageObject} 0 R`);
    pageContents.push({
      page: `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << >> /Contents ${contentObject} 0 R >>`,
      stream: `<< /Length ${content.length} >>\nstream\n${content}endstream`,
    });
  }
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${pageObjects.join(' ')}] /Count ${pageContents.length} >>`,
    ...pageContents.flatMap(({ page: pdfPage, stream }) => [pdfPage, stream]),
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

async function waitForPanesReady() {
  await page.waitForFunction(() => ['primary', 'secondary'].every((side) =>
    document.querySelector(`[data-testid="workspace-pane-${side}"] [data-testid="workspace-scroll"]`)
      ?.getAttribute('data-view-ready') === 'true'
  ), null, { timeout: 15000 });
}

async function focusPane(name, force = false) {
  if (!force && await activePane() === name) return;
  const maximizeButton = pane(name).getByTestId(`button-maximize-${name}`);
  await maximizeButton.click();
  await page.waitForFunction((expected) => {
    const layout = JSON.parse(localStorage.getItem('aew:multi-workspace') || '{}');
    return layout.activePane === expected && layout.maximizedPane === expected;
  }, name, { timeout: 10000 });
  await maximizeButton.click();
  await page.waitForFunction(() =>
    JSON.parse(localStorage.getItem('aew:multi-workspace') || '{}').maximizedPane === null,
  null, { timeout: 10000 });
}

async function preparePen(name, surface) {
  await focusPane(name);
  if (await surface.getAttribute('data-tool') !== 'pen') {
    const penShortcut = el('radial-closed-tool-pen');
    if (await penShortcut.isVisible().catch(() => false)) {
      await penShortcut.click();
    } else {
      const openRadial = el('button-radial-open');
      if (await openRadial.isVisible().catch(() => false)) await openRadial.click();
      await el('radial-tool-pen').click();
    }
  }
  if (await scrollFor(name).getAttribute('data-input-mode') !== 'write') {
    const modeToggle = pane(name).getByTestId('button-pen-scroll-write-toggle');
    if (await modeToggle.isVisible().catch(() => false)) await modeToggle.click();
    else await page.keyboard.press('v');
  }
  await page.waitForFunction(({ side, isBoard }) => {
    const host = document.querySelector(`[data-testid="workspace-pane-${side}"]`);
    const surfaceSelector = isBoard
      ? '[data-testid="annotation-surface"][data-annotation-key*="::board::"]'
      : '[data-testid="page-slot-1"] [data-testid="annotation-surface"]';
    const target = host?.querySelector(surfaceSelector);
    return target?.getAttribute('data-tool') === 'pen'
      && target.getAttribute('data-interactive') === 'true';
  }, {
    side: name,
    isBoard: (await surface.getAttribute('data-annotation-key'))?.includes('::board::') ?? false,
  }, { timeout: 10000 });
}

async function drawStroke(surface, offsetX, offsetY) {
  const bounds = await surface.boundingBox();
  assert.ok(bounds && bounds.width > 200 && bounds.height > 200,
    'The annotation surface should be visible and large enough to draw on');
  const x = bounds.x + offsetX;
  const y = bounds.y + offsetY;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 35, y + 20);
  await page.mouse.move(x + 110, y + 35);
  await page.mouse.up();
}

async function waitForAnnotations(key, count) {
  const deadline = Date.now() + 15000;
  let consecutiveMatches = 0;
  let latest = [];
  while (Date.now() < deadline) {
    latest = await readAnnotations(key);
    consecutiveMatches = latest.length === count ? consecutiveMatches + 1 : 0;
    if (consecutiveMatches >= 2) return latest;
    await page.waitForTimeout(120);
  }
  assert.fail(`Expected ${count} saved annotations for ${key}; got ${latest.length}`);
}

async function openBoard(name) {
  await focusPane(name, true);
  assert.equal(await activePane(), name, `The ${name} pane should own the toolbar before opening the board`);
  await el('button-toggle-whiteboard').click();
  await page.waitForTimeout(300);
  const boardState = await page.evaluate(() => ({
    layout: JSON.parse(localStorage.getItem('aew:multi-workspace') || '{}'),
    primaryOverlay: document.querySelector('[data-testid="workspace-pane-primary"]')?.getAttribute('data-workspace-board-overlay'),
    secondaryOverlay: document.querySelector('[data-testid="workspace-pane-secondary"]')?.getAttribute('data-workspace-board-overlay'),
    buttons: Array.from(document.querySelectorAll('[data-testid="button-toggle-whiteboard"]')).map((button) => ({
      visible: Boolean(button.getClientRects().length),
      pressed: button.getAttribute('aria-pressed'),
      title: button.getAttribute('title'),
      text: button.textContent,
    })),
  }));
  await page.waitForFunction((side) =>
    document.querySelector(`[data-testid="workspace-pane-${side}"]`)
      ?.getAttribute('data-workspace-board-overlay') === 'true',
  name, { timeout: 10000 }).catch(() => {
    assert.fail(`The ${name} board did not open: ${JSON.stringify(boardState)}`);
  });
  const surface = pane(name)
    .locator('[data-testid="annotation-surface"][data-annotation-key*="::board::"]')
    .first();
  await surface.waitFor({ state: 'visible' });
  return surface;
}

async function closeBoard(name) {
  await el('button-toggle-whiteboard').click();
  await page.waitForFunction((side) =>
    !document.querySelector(`[data-testid="workspace-pane-${side}"]`)
      ?.hasAttribute('data-workspace-board-overlay'),
  name, { timeout: 10000 });
}

async function assertBoardFrom(name, expectedKey, expectedAnnotations) {
  const surface = await openBoard(name);
  assert.equal(await surface.getAttribute('data-annotation-key'), expectedKey,
    `The ${name} pane should open the document pair's shared board`);
  assert.deepEqual(await waitForAnnotations(expectedKey, expectedAnnotations.length), expectedAnnotations,
    `The same saved board marks should be visible from the ${name} pane`);
  await closeBoard(name);
}

try {
  await page.goto('http://localhost:80/', { waitUntil: 'networkidle' });
  await el('input-file').setInputFiles([
    { name: 'Shared Board First.pdf', mimeType: 'application/pdf', buffer: makePdf('0.1 0.4 0.6') },
    { name: 'Shared Board Second.pdf', mimeType: 'application/pdf', buffer: makePdf('0.7 0.2 0.1') },
  ]);
  await page.getByText('Shared Board First', { exact: true }).first().waitFor();
  await page.getByText('Shared Board First', { exact: true }).first().dblclick();
  await el('workspace-tabs').waitFor();

  const docs = await page.evaluate(async () => {
    const db = await import('/src/lib/db.ts');
    return db.listDocs();
  });
  const firstDoc = docs.find((doc) => doc.title === 'Shared Board First');
  const secondDoc = docs.find((doc) => doc.title === 'Shared Board Second');
  assert.ok(firstDoc && secondDoc, 'Both fixture PDFs should be imported');

  await el('select-workspace-mode').selectOption('split');
  await el('select-add-workspace-document').selectOption(secondDoc.id);
  await waitForPanesReady();
  await page.waitForFunction(() => ['primary', 'secondary'].every((side) =>
    document.querySelector(`[data-testid="workspace-pane-${side}"] [data-current-page="true"]`)
      ?.getAttribute('data-page') === '1'
  ), null, { timeout: 15000 });

  const pdfKeys = {
    primary: annotationKey(firstDoc.id, 'page'),
    secondary: annotationKey(secondDoc.id, 'page'),
  };
  for (const side of ['primary', 'secondary']) {
    const surface = pane(side).getByTestId('page-slot-1').getByTestId('annotation-surface');
    await preparePen(side, surface);
    await drawStroke(surface, 120, 140);
    await waitForAnnotations(pdfKeys[side], 1);
  }
  const originalPdfAnnotations = {
    primary: await waitForAnnotations(pdfKeys.primary, 1),
    secondary: await waitForAnnotations(pdfKeys.secondary, 1),
  };
  const originalPdfPages = {
    primary: await currentPage('primary'),
    secondary: await currentPage('secondary'),
  };

  const sharedBoardId = `workspace-whiteboard:${[firstDoc.id, secondDoc.id].sort().map(encodeURIComponent).join(':')}`;
  const sharedBoardKey = annotationKey(sharedBoardId, 'board');
  const primaryBoard = await openBoard('primary');
  assert.equal(await primaryBoard.getAttribute('data-annotation-key'), sharedBoardKey,
    'The primary pane should use the stable document-pair board key');
  await preparePen('primary', primaryBoard);
  await drawStroke(primaryBoard, 150, 160);
  const boardAnnotations = await waitForAnnotations(sharedBoardKey, 1);
  assert.equal(boardAnnotations.length, 1,
    'A drawn shared-board mark should be saved once');
  await closeBoard('primary');

  assert.deepEqual(await readAnnotations(pdfKeys.primary), originalPdfAnnotations.primary,
    'Whiteboard drawing must not change the first PDF annotations');
  assert.deepEqual(await readAnnotations(pdfKeys.secondary), originalPdfAnnotations.secondary,
    'Whiteboard drawing must not change the second PDF annotations');
  assert.deepEqual({
    primary: await currentPage('primary'),
    secondary: await currentPage('secondary'),
  }, originalPdfPages, 'Opening and drawing on the board must leave both PDF pages unchanged');

  await assertBoardFrom('secondary', sharedBoardKey, boardAnnotations);
  await el('button-swap-panes').click();
  await waitForPanesReady();
  assert.deepEqual(await page.evaluate(() => {
    const layout = JSON.parse(localStorage.getItem('aew:multi-workspace') || '{}');
    return { primaryId: layout.primaryId, secondaryId: layout.secondaryId };
  }), { primaryId: secondDoc.id, secondaryId: firstDoc.id },
  'Swapping should keep both documents in the split layout with their sides reversed');
  await assertBoardFrom('primary', sharedBoardKey, boardAnnotations);

  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.startup-splash').waitFor({ state: 'detached', timeout: 10000 });
  await el('button-restore-startup-session').click();
  await page.waitForFunction(() =>
    document.querySelector('[data-testid="multi-pdf-workspace"]')?.getAttribute('data-workspace-mode') === 'split',
  null, { timeout: 15000 });
  await waitForPanesReady();
  assert.deepEqual(await page.evaluate(() => {
    const layout = JSON.parse(localStorage.getItem('aew:multi-workspace') || '{}');
    return { primaryId: layout.primaryId, secondaryId: layout.secondaryId, mode: layout.mode };
  }), { primaryId: secondDoc.id, secondaryId: firstDoc.id, mode: 'split' },
  'Reopening the saved session should restore the swapped split layout');
  assert.deepEqual(await waitForAnnotations(sharedBoardKey, 1), boardAnnotations,
    'The shared whiteboard mark should remain saved after reopening the layout');

  assert.deepEqual(await readAnnotations(pdfKeys.primary), originalPdfAnnotations.primary,
    'The first PDF annotations should survive board access, pane swapping, and reload');
  assert.deepEqual(await readAnnotations(pdfKeys.secondary), originalPdfAnnotations.secondary,
    'The second PDF annotations should survive board access, pane swapping, and reload');
  assert.deepEqual({
    primary: await currentPage('primary'),
    secondary: await currentPage('secondary'),
  }, { primary: originalPdfPages.secondary, secondary: originalPdfPages.primary },
  'Each PDF should keep its own page when the panes are swapped and the layout is reopened');
  assert.deepEqual(errors, [], 'The shared-board workflow should not produce browser errors');
  console.log('PASS shared whiteboard marks remain available from both panes and survive swapping and reopening without changing PDF data');
} finally {
  await context.close();
  await browser.close();
}
