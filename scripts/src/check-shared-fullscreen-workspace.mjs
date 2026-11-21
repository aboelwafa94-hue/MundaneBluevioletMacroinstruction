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
const pause = (ms = 250) => page.waitForTimeout(ms);

function makePdf(color) {
  const pageObjects = [];
  const contents = [];
  for (let index = 0; index < 4; index++) {
    const pageObject = 3 + index * 2;
    const contentObject = pageObject + 1;
    const content = `${color} RG 5 w 35 35 525 772 re S\n`;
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

async function waitForReadersReady() {
  await page.waitForFunction(() => ['primary', 'secondary'].every((side) =>
    document.querySelector(`[data-testid="workspace-pane-${side}"] [data-testid="workspace-scroll"]`)
      ?.getAttribute('data-view-ready') === 'true'
  ), null, { timeout: 15000 });
}

async function waitForFullscreen(expected) {
  await page.waitForFunction((value) => {
    const workspace = document.querySelector('[data-testid="multi-pdf-workspace"]');
    return workspace?.getAttribute('data-fullscreen') === String(value)
      && Boolean(document.fullscreenElement) === value;
  }, expected, { timeout: 10000 });
  await page.waitForFunction((value) => {
    const states = Array.from(document.querySelectorAll('[data-testid="workspace-scroll"]'))
      .map((reader) => reader.getAttribute('data-workspace-fullscreen'));
    return states.length > 0 && states.every((state) => state === String(value));
  }, expected, { timeout: 10000 });
}

async function assertSharedFullscreen(expected, expectedReaders = 2) {
  const state = await page.evaluate(() => ({
    route: document.querySelector('[data-testid="multi-pdf-workspace"]')?.getAttribute('data-fullscreen'),
    native: Boolean(document.fullscreenElement),
    readers: Array.from(document.querySelectorAll('[data-testid="workspace-scroll"]'))
      .map((reader) => reader.getAttribute('data-workspace-fullscreen')),
  }));
  assert.equal(state.route, String(expected), 'The workspace shell should report the shared fullscreen state');
  assert.equal(state.native, expected, 'The browser fullscreen state should match the workspace');
  assert.equal(state.readers.length, expectedReaders, 'Both visible PDF readers should remain mounted');
  assert.deepEqual(state.readers, Array(expectedReaders).fill(String(expected)),
    'Every visible reader pane should reflect the same fullscreen state');
}

async function activatePane(side) {
  const layout = () => page.evaluate(() => JSON.parse(localStorage.getItem('aew:multi-workspace') || '{}'));
  if ((await layout()).activePane === side) return;
  const maximize = pane(side).getByTestId(`button-maximize-${side}`);
  await maximize.click();
  await page.waitForFunction((expected) => {
    const layout = JSON.parse(localStorage.getItem('aew:multi-workspace') || '{}');
    return layout.activePane === expected && layout.maximizedPane === expected;
  }, side, { timeout: 10000 });
  await maximize.click();
  await page.waitForFunction((expected) =>
    JSON.parse(localStorage.getItem('aew:multi-workspace') || '{}').maximizedPane === expected,
  null, { timeout: 10000 });
}

async function savedViews(ids) {
  return page.evaluate((docIds) => Object.fromEntries(docIds.map((id) => {
    const saved = JSON.parse(localStorage.getItem(`aew:view:${id}`) || 'null');
    return [id, { zoom: saved?.zoom ?? null, fit: saved?.fit ?? null }];
  })), ids);
}

async function assertViewsUnchanged(ids, expected) {
  await page.waitForFunction(({ docIds, zooms }) => docIds.every((id) => {
    const saved = JSON.parse(localStorage.getItem(`aew:view:${id}`) || 'null');
    return saved?.zoom === zooms[id].zoom && (saved?.fit ?? null) === zooms[id].fit;
  }), { docIds: ids, zooms: expected }, { timeout: 10000 });
  assert.deepEqual(await savedViews(ids), expected,
    'Fullscreen actions must preserve each document’s independent zoom and fit setting');
}

try {
  await page.goto('http://localhost:80/', { waitUntil: 'networkidle' });
  await page.locator('.startup-splash').waitFor({ state: 'detached', timeout: 10000 });
  await el('input-file').setInputFiles([
    { name: 'Fullscreen Sync Primary.pdf', mimeType: 'application/pdf', buffer: makePdf('0.1 0.4 0.6') },
    { name: 'Fullscreen Sync Secondary.pdf', mimeType: 'application/pdf', buffer: makePdf('0.7 0.2 0.1') },
  ]);
  await page.getByText('Fullscreen Sync Primary', { exact: true }).first().waitFor();
  await page.getByText('Fullscreen Sync Primary', { exact: true }).first().dblclick();
  await el('workspace-tabs').waitFor();

  const docs = await page.evaluate(async () => {
    const db = await import('/src/lib/db.ts');
    return db.listDocs();
  });
  const primaryDoc = docs.find((doc) => doc.title === 'Fullscreen Sync Primary');
  const secondaryDoc = docs.find((doc) => doc.title === 'Fullscreen Sync Secondary');
  assert.ok(primaryDoc && secondaryDoc, 'Both test PDFs should be in the workspace');
  const ids = [primaryDoc.id, secondaryDoc.id];

  await el('select-workspace-mode').selectOption('split');
  await el('select-add-workspace-document').selectOption(secondaryDoc.id);
  await waitForReadersReady();
  await activatePane('primary');
  await el('button-zoom-in').first().click();
  await activatePane('secondary');
  await el('button-zoom-in').first().click();
  await el('button-zoom-in').first().click();
  await pause(500);
  const independentZooms = await savedViews(ids);
  assert.notEqual(independentZooms[primaryDoc.id].zoom, independentZooms[secondaryDoc.id].zoom,
    'The test should start with independent zoom values for its two PDFs');
  assert.equal(independentZooms[primaryDoc.id].fit, null);
  assert.equal(independentZooms[secondaryDoc.id].fit, null);

  // Split mode: enter via the shared fullscreen control and exit with Escape.
  await activatePane('primary');
  await el('button-fullscreen-toggle-pinned').click();
  await waitForFullscreen(true);
  await assertSharedFullscreen(true);
  await page.keyboard.press('Escape');
  await waitForFullscreen(false);
  await assertSharedFullscreen(false);
  await assertViewsUnchanged(ids, independentZooms);

  // Independent fit modes must also survive entering from the secondary pane.
  await activatePane('primary');
  await el('button-fit-width').first().click();
  await activatePane('secondary');
  await el('button-fit-page').first().click();
  await pause(500);
  const independentFits = await savedViews(ids);
  assert.equal(independentFits[primaryDoc.id].fit, 'width');
  assert.equal(independentFits[secondaryDoc.id].fit, 'page');
  assert.notEqual(independentFits[primaryDoc.id].fit, independentFits[secondaryDoc.id].fit);

  // The same entry/exit controls work when the secondary pane owns the toolbar.
  await el('button-fullscreen-toggle-pinned').click();
  await waitForFullscreen(true);
  await assertSharedFullscreen(true);
  await el('button-fullscreen-toggle-pinned').click();
  await waitForFullscreen(false);
  await assertSharedFullscreen(false);
  await assertViewsUnchanged(ids, independentFits);

  // Floating mode: the control inside the floating reader toggles workspace fullscreen,
  // not an isolated fullscreen state for only that PDF.
  await el('select-workspace-mode').selectOption('floating');
  await el('floating-pdf-window').waitFor();
  await waitForReadersReady();
  await pause(500);
  const floatingViews = await savedViews(ids);
  assert.equal(floatingViews[primaryDoc.id].fit, 'width');
  assert.equal(floatingViews[secondaryDoc.id].fit, 'page');
  await el('button-primary-pdf-fullscreen-from-floating').click();
  await waitForFullscreen(true);
  await assertSharedFullscreen(true);
  assert.equal(await el('floating-pdf-window').getAttribute('data-floating-fullscreen'), 'false',
    'Workspace fullscreen should not independently maximize only the floating window');
  await assertViewsUnchanged(ids, floatingViews);
  await page.keyboard.press('Escape');
  await waitForFullscreen(false);
  await assertSharedFullscreen(false);
  await assertViewsUnchanged(ids, floatingViews);

  // Maximizing only the floating PDF remains local and cannot desynchronize readers.
  await el('button-floating-pdf-fullscreen').click();
  await page.waitForFunction(() =>
    document.querySelector('[data-testid="floating-pdf-window"]')?.getAttribute('data-floating-fullscreen') === 'true',
  );
  await assertSharedFullscreen(false);
  await el('button-floating-pdf-fullscreen').click();
  await page.waitForFunction(() =>
    document.querySelector('[data-testid="floating-pdf-window"]')?.getAttribute('data-floating-fullscreen') === 'false',
  );

  // The alternate global toggle remains synchronized when the floating PDF is hidden.
  await el('button-hide-floating').click();
  await page.waitForFunction(() => !document.querySelector('[data-testid="floating-pdf-window"]'));
  await el('button-primary-pdf-fullscreen').click();
  await waitForFullscreen(true);
  await assertSharedFullscreen(true, 1);
  assert.equal(await el('button-primary-pdf-fullscreen').getAttribute('aria-pressed'), 'true');
  await assertViewsUnchanged(ids, floatingViews);
  await el('button-primary-pdf-fullscreen').click();
  await waitForFullscreen(false);
  await assertSharedFullscreen(false, 1);
  assert.equal(await el('button-primary-pdf-fullscreen').getAttribute('aria-pressed'), 'false');
  await assertViewsUnchanged(ids, floatingViews);

  await el('button-toggle-floating-window').click();
  await el('floating-pdf-window').waitFor();
  await waitForReadersReady();
  await assertViewsUnchanged(ids, floatingViews);
  assert.deepEqual(errors, [], 'Shared fullscreen transitions should not produce browser errors');
  console.log('PASS split and floating workspace fullscreen buttons and Escape keep both readers synchronized and preserve per-file zoom');
} finally {
  if (await page.evaluate(() => Boolean(document.fullscreenElement)).catch(() => false)) {
    await page.keyboard.press('Escape').catch(() => undefined);
  }
  await context.close();
  await browser.close();
}
