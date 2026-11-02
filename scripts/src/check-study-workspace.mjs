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
let oldFileId = '';

try {
  await page.goto('http://localhost:80/', { waitUntil: 'networkidle' });
  await el('button-open-settings').click();
  await el('board-background-dark').click();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('aew:settings') ?? '{}').boardBackground === 'dark');
  await page.goto('http://localhost:80/', { waitUntil: 'networkidle' });
  await el('button-calculator').click();
  await page.screenshot({ path: '/tmp/abu-el-wafa-calculator-reference.png' });
  assert.equal(await page.locator('.calculator-science-row').first().evaluate((row) => getComputedStyle(row).gridTemplateColumns.split(' ').length), 6);
  await el('input-calc-expression').fill('12+34');
  await el('input-calc-expression').evaluate((input) => input.setSelectionRange(2, 2));
  await el('calc-key-right').click();
  assert.equal(await el('input-calc-expression').evaluate((input) => input.selectionStart), 3);
  await el('calc-key-left').click();
  assert.equal(await el('input-calc-expression').evaluate((input) => input.selectionStart), 2);
  await page.keyboard.press('9');
  await checkExpr('129+34');
  await el('calc-key-ac').click();
  await checkExpr('');
  await page.setViewportSize({ width: 360, height: 650 });
  const narrowBox = await el('calculator').boundingBox();
  assert.ok(narrowBox && narrowBox.x >= 0 && narrowBox.y >= 0 && narrowBox.x + narrowBox.width <= 360 && narrowBox.y + narrowBox.height <= 650, 'Calculator should stay inside a narrow viewport');
  assert.ok(await page.locator('.calculator-body').evaluate((body) => body.scrollHeight >= body.clientHeight), 'Calculator body must remain scrollable when height is constrained');
  await page.setViewportSize({ width: 1280, height: 800 });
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

  await el('input-calc-expression').fill('1/3');
  await el('input-calc-expression').press('Enter');
  await el('calc-key-sd').click();
  assert.equal((await el('text-calc-result').textContent()).trim(), '1/3');
  await el('calc-key-sd').click();
  await el('calc-key-ac').click();
  await el('calc-key-fraction').click();
  assert.equal(await el('input-calc-expression').inputValue(), '()/()');
  assert.equal(await el('input-calc-expression').evaluate((input) => input.selectionStart), 1);
  await el('input-calc-expression').fill('3/4');
  await el('input-calc-expression').press('Enter');
  await el('calc-key-sd').click();
  assert.equal((await el('text-calc-result').textContent()).trim(), '3/4');
  await el('calc-key-sd').click();

  await el('input-calc-expression').fill('log(8,2)');
  await el('input-calc-expression').press('Enter');
  assert.equal((await el('text-calc-result').textContent()).trim(), '3');
  await el('input-calc-expression').fill('integral(x^2,0,1)');
  await el('input-calc-expression').press('Enter');
  assert.match((await el('text-calc-result').textContent()).trim(), /^0\.333333/);
  await el('input-calc-expression').fill('solve(x^2-9,2)');
  await el('input-calc-expression').press('Enter');
  assert.equal((await el('text-calc-result').textContent()).trim(), '3');

  await el('calc-key-hyp').click();
  assert.equal(await el('calc-key-hyp').getAttribute('aria-pressed'), 'true');
  await el('calc-key-sin').click();
  assert.equal(await el('input-calc-expression').inputValue(), 'sinh(');
  await el('calc-key-hyp').click();
  await el('input-calc-expression').fill('90');
  await el('input-calc-expression').press('Enter');
  await el('calc-key-dms').click();
  assert.match((await el('text-calc-result').textContent()).trim(), /^90°00′00/);
  await el('calc-key-eng').click();
  await el('input-calc-expression').fill('12345');
  await el('input-calc-expression').press('Enter');
  assert.equal((await el('text-calc-result').textContent()).trim(), '12.345×10^3');
  await el('calc-key-eng').click();

  await el('calc-key-mode-menu').click();
  await el('calc-mode-statistics').click();
  await el('calc-mode-mean').click();
  await el('input-calc-expression').press('Enter');
  assert.equal((await el('text-calc-result').textContent()).trim(), '2.5');
  await el('calc-key-mode-menu').click();
  await el('calc-mode-matrix').click();
  await el('calc-mode-det').click();
  await el('input-calc-expression').press('Enter');
  assert.equal((await el('text-calc-result').textContent()).trim(), '-2');
  await el('calc-key-mode-menu').click();
  await el('calc-mode-vector').click();
  await el('calc-mode-dot').click();
  await el('input-calc-expression').press('Enter');
  assert.equal((await el('text-calc-result').textContent()).trim(), '11');
  await el('calc-key-mode-menu').click();
  await el('calc-mode-complex').click();
  await el('calc-mode-magnitude').click();
  await el('input-calc-expression').press('Enter');
  assert.equal((await el('text-calc-result').textContent()).trim(), '5');

  const calculatorBeforeResize = await el('calculator').boundingBox();
  await el('button-calc-size-up').click();
  await pause(100);
  const calculatorAfterButtonResize = await el('calculator').boundingBox();
  assert.ok(calculatorBeforeResize && calculatorAfterButtonResize && calculatorAfterButtonResize.width > calculatorBeforeResize.width && calculatorAfterButtonResize.height > calculatorBeforeResize.height, 'Calculator size controls should enlarge the panel');
  const resizeHandle = await el('button-calc-resize').boundingBox();
  assert.ok(resizeHandle);
  await page.mouse.move(resizeHandle.x + resizeHandle.width / 2, resizeHandle.y + resizeHandle.height / 2);
  await page.mouse.down();
  await page.mouse.move(resizeHandle.x + 75, resizeHandle.y + 55, { steps: 5 });
  await page.mouse.up();
  await pause(100);
  const calculatorAfterDrag = await el('calculator').boundingBox();
  assert.ok(calculatorAfterDrag && calculatorAfterButtonResize && calculatorAfterDrag.width > calculatorAfterButtonResize.width && calculatorAfterDrag.height > calculatorAfterButtonResize.height, 'Dragging the calculator corner should resize the panel');
  const persistedCalculatorSize = { width: calculatorAfterDrag.width, height: calculatorAfterDrag.height };
  await el('input-calc-expression').fill('Ans+2');
  await el('button-calc-close').click();
  await page.reload({ waitUntil: 'networkidle' });
  await el('button-calculator').click();
  await checkExpr('Ans+2');
  const calculatorAfterReload = await el('calculator').boundingBox();
  assert.ok(calculatorAfterReload && Math.abs(calculatorAfterReload.width - persistedCalculatorSize.width) < 2 && Math.abs(calculatorAfterReload.height - persistedCalculatorSize.height) < 2, 'Calculator size should persist across reloads');
  await el('button-calc-close').click();
  console.log('PASS compact scientific calculator, fractions, calculus, modes, persistence and history continuation');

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
  await page.setViewportSize({ width: 1024, height: 664 });
  await el('input-file').setInputFiles({ name: 'Scrolling regression.pdf', mimeType: 'application/pdf', buffer: Buffer.from(pdf) });
  await page.getByText('Scrolling regression', { exact: true }).first().dblclick();
  await el('floating-toolbar').waitFor();
  await el('canvas-pdf-page-1').waitFor();
  assert.equal(await el('button-radial-open').count(), 1, 'MatePad radial should start as a compact floating launcher');
  const closedRadialBounds = await el('floating-toolbar').boundingBox();
  assert.ok(closedRadialBounds && closedRadialBounds.height <= 64, 'Closed radial launcher should not obstruct the PDF');
  await el('button-radial-open').click();
  assert.equal(await el('floating-toolbar').getAttribute('data-toolbar-size'), 'small', 'A new radial toolbar should open at the compact default size');
  const matepadRing = await page.locator('.radial-matepad-c-ring').evaluate((node) => getComputedStyle(node).backgroundImage);
  assert.match(matepadRing, /radial-gradient/);
  assert.doesNotMatch(matepadRing, /conic-gradient/, 'MatePad layout should use a continuous, complete circular ring');
  const openRadialBounds = await el('floating-toolbar').boundingBox();
  assert.ok(openRadialBounds && openRadialBounds.width <= 232, 'Compact MatePad radial should stay smaller than the previous oversized arc');
  assert.equal(await el('radial-input-mode').count(), 1, 'Open radial should expose the labeled SCROLL/WRITE toggle');
  await pause(300);
  await page.screenshot({ path: '/tmp/abu-el-wafa-matepad-radial.png' });
  assert.equal(await el('radial-page-indicator').textContent(), '1 / 3');
  await el('radial-page-next').click();
  assert.equal(await el('radial-page-indicator').textContent(), '2 / 3');
  assert.equal(await el('radial-shape-ellipse').count(), 1, 'Second radial page should expose direct shape tools');
  await el('radial-page-next').click();
  assert.equal(await el('radial-page-indicator').textContent(), '3 / 3');
  assert.equal(await el('radial-tool-calculator').count(), 1, 'Third radial page should expose presentation utilities');
  await el('radial-page-prev').click();
  await el('radial-page-prev').click();
  await el('button-radial-close').click();
  assert.equal(await el('input-mode-scroll').count(), 0);
  assert.equal(await el('input-mode-write').count(), 0);
  await el('button-open-toolbar-settings').click();
  await page.screenshot({ path: '/tmp/abu-el-wafa-toolbar-settings.png' });
  await el('toolbar-style-compact').click();
  assert.ok(await page.locator('[data-toolbar-style="compact"]').count());
  const readerAreaBeforeDocking = await el('workspace-scroll').evaluate((node) => ({ width: node.clientWidth, height: node.clientHeight }));
  await el('toolbar-position-right').click();
  await pause(150);
  let readerBounds = await el('workspace-scroll').boundingBox();
  let toolbarBounds = await el('floating-toolbar').boundingBox();
  assert.deepEqual(await el('workspace-scroll').evaluate((node) => ({ width: node.clientWidth, height: node.clientHeight })), readerAreaBeforeDocking, 'Right-docked toolbar should overlay without changing reader size');
  await el('toolbar-position-left').click();
  await pause(150);
  readerBounds = await el('workspace-scroll').boundingBox();
  toolbarBounds = await el('floating-toolbar').boundingBox();
  assert.deepEqual(await el('workspace-scroll').evaluate((node) => ({ width: node.clientWidth, height: node.clientHeight })), readerAreaBeforeDocking, 'Left-docked toolbar should overlay without changing reader size');
  await el('toolbar-position-bottom').click();
  await pause(150);
  readerBounds = await el('workspace-scroll').boundingBox();
  toolbarBounds = await el('floating-toolbar').boundingBox();
  assert.deepEqual(await el('workspace-scroll').evaluate((node) => ({ width: node.clientWidth, height: node.clientHeight })), readerAreaBeforeDocking, 'Bottom-docked toolbar should overlay without changing reader size');
  await el('toolbar-position-float').click();
  await pause(150);
  readerBounds = await el('workspace-scroll').boundingBox();
  toolbarBounds = await el('floating-toolbar').boundingBox();
  assert.ok(readerBounds && toolbarBounds && toolbarBounds.x > readerBounds.x && toolbarBounds.y > readerBounds.y && toolbarBounds.x + toolbarBounds.width < readerBounds.x + readerBounds.width, 'Free-floating toolbar should overlay the reader without reserving a dock gutter');
  assert.deepEqual(await el('workspace-scroll').evaluate((node) => ({ width: node.clientWidth, height: node.clientHeight })), readerAreaBeforeDocking);
  await el('button-toolbar-reset').click();
  await page.keyboard.press('Escape');
  await el('button-open-toolbar-settings').click();
  await el('toolbar-style-compact').click();
  await page.keyboard.press('Escape');
  await pause(150);
  await el('button-open-toolbar-settings').click();
  await el('toolbar-bar-tool-text').click();
  await page.waitForFunction(() => {
    const saved = JSON.parse(localStorage.getItem('aew:toolbar-presentation') || '{}');
    return Array.isArray(saved.barTools) && !saved.barTools.includes('text');
  });
  await page.keyboard.press('Escape');
  assert.equal(await el('tool-text').isVisible(), false, 'Hiding a tool in Floating Bar settings should remove it from the bar');
  await el('button-open-toolbar-settings').click();
  await el('toolbar-bar-tool-text').click();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('aew:toolbar-presentation') || '{}').barTools?.includes('text'));
  await page.keyboard.press('Escape');
  assert.equal(await el('tool-text').isVisible(), true, 'A hidden tool should be addable back to the bar');
  await el('button-toolbar-collapse').click();
  assert.equal(await el('floating-toolbar').getAttribute('data-toolbar-collapsed'), 'true');
  const collapsedToolbarBounds = await el('floating-toolbar').boundingBox();
  assert.ok(collapsedToolbarBounds && collapsedToolbarBounds.width < 170 && collapsedToolbarBounds.height < 48, 'Collapsed toolbar should leave only a small floating handle');
  assert.equal(await el('input-mode-toggle').isVisible(), true, 'SCROLL/WRITE must remain accessible while the toolbar is collapsed');
  await el('button-toolbar-expand').click();
  assert.equal(await el('floating-toolbar').getAttribute('data-toolbar-collapsed'), 'false');
  readerBounds = await el('page-slot-1').boundingBox();
  toolbarBounds = await el('floating-toolbar').boundingBox();
  assert.ok(readerBounds && toolbarBounds, 'Top-docked toolbar and PDF should both remain visible while overlapping the reader viewport');
  assert.deepEqual(await el('workspace-scroll').evaluate((node) => ({ width: node.clientWidth, height: node.clientHeight })), readerAreaBeforeDocking, 'Top-docked toolbar should overlay without changing reader size');
  const setInputMode = async (target) => {
    if (await el('workspace-scroll').getAttribute('data-input-mode') !== target) await el('input-mode-toggle').click();
    await pause(60);
    assert.equal(await el('workspace-scroll').getAttribute('data-input-mode'), target);
  };
  await setInputMode('scroll');
  await el('button-open-scroll-settings').click();
  await el('scroll-settings-dialog').waitFor();
  await el('scroll-preset-turbo').click();
  await page.screenshot({ path: '/tmp/abu-el-wafa-scroll-settings.png' });
  const scrollSensitivityThumb = el('slider-scroll-sensitivity').locator('[role="slider"]');
  await scrollSensitivityThumb.focus();
  await scrollSensitivityThumb.press('End');
  assert.equal(await el('text-scroll-sensitivity').textContent(), '200%');
  await el('toggle-scroll-acceleration').click();
  await el('toggle-scroll-smooth').click();
  assert.equal(await el('toggle-scroll-acceleration').isChecked(), false);
  assert.equal(await el('toggle-scroll-smooth').isChecked(), false);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('aew:scroll-settings')).preset), 'turbo');
  await el('toggle-scroll-smooth').click();
  await el('toggle-scroll-acceleration').click();
  await el('scroll-preset-fast').click();
  await scrollSensitivityThumb.focus();
  await scrollSensitivityThumb.press('Home');
  for (let step = 0; step < 13; step++) await scrollSensitivityThumb.press('ArrowRight');
  assert.equal(await el('text-scroll-sensitivity').textContent(), '115%');
  await page.keyboard.press('Escape');
  await el('scroll-settings-dialog').waitFor({ state: 'hidden' });
  const wheelBefore = await el('workspace-scroll').evaluate((node) => node.scrollTop);
  const workspaceBounds = await el('workspace-scroll').boundingBox();
  assert.ok(workspaceBounds);
  await page.mouse.move(workspaceBounds.x + workspaceBounds.width * 0.7, workspaceBounds.y + workspaceBounds.height * 0.7);
  await page.mouse.wheel(0, 120);
  await pause(220);
  const wheelAfter = await el('workspace-scroll').evaluate((node) => node.scrollTop);
  assert.ok(wheelAfter > wheelBefore + 80, `Fast mouse/trackpad wheel should produce responsive continuous movement (${wheelBefore} → ${wheelAfter})`);

  // Split and floating panes share wheel preferences but retain per-document view state.
  const splitDocIds = await page.evaluate(async () => {
    const db = await import('/src/lib/db.ts');
    const primaryId = decodeURIComponent(location.pathname.split('/').pop() ?? '');
    const source = await db.getDoc(primaryId);
    const blob = await db.getBlob(primaryId);
    if (!source || !blob) throw new Error('The scrolling regression PDF must be available to duplicate');
    const secondaryId = crypto.randomUUID();
    const now = Date.now();
    const marker = { id: `split-marker-${secondaryId}`, type: 'line', color: '#b5462e', width: 2, x1: 40, y1: 60, x2: 160, y2: 60 };
    await db.createDoc({ ...source, id: secondaryId, title: 'Scrolling regression copy', createdAt: now, updatedAt: now, openedAt: now, lastPage: 1 },
      blob, [[db.annKey(secondaryId, 'page', 3), [marker]]]);
    await db.saveAnnotationBatch(primaryId, [[db.annKey(primaryId, 'page', 3), [{
      ...marker, id: `split-marker-${primaryId}`,
    }]]]);
    return { primaryId, secondaryId };
  });
  const primaryPane = el('workspace-pane-primary');
  const secondaryPane = el('workspace-pane-secondary');
  const paneReader = (pane) => pane.getByTestId('workspace-scroll');
  const panePage = (pane) => pane.getByTestId('input-page-number');
  const paneZoom = (pane) => pane.getByTestId('text-zoom');
  const waitPaneReady = async (pane) => {
    await page.waitForFunction((testId) => document.querySelector(`[data-testid="${testId}"] [data-testid="workspace-scroll"]`)?.getAttribute('data-view-ready') === 'true',
      await pane.getAttribute('data-testid'));
    await pane.getByTestId('canvas-pdf-page-1').waitFor();
  };
  await el('select-workspace-mode').selectOption('split');
  await el('select-add-workspace-document').selectOption(splitDocIds.secondaryId);
  await waitPaneReady(primaryPane);
  await waitPaneReady(secondaryPane);

  const setPaneScrollTop = async (pane, top) => paneReader(pane).evaluate((node, value) => {
    node.scrollTop = value;
    node.dispatchEvent(new Event('scroll', { bubbles: true }));
  }, top);
  const getPaneScrollState = async (pane) => paneReader(pane).evaluate((node) => ({
    top: node.scrollTop,
    max: Math.max(1, node.scrollHeight - node.clientHeight),
  }));
  const wheelPane = async (pane, deltaY = 90) => {
    const bounds = await paneReader(pane).boundingBox();
    assert.ok(bounds);
    await page.mouse.move(bounds.x + bounds.width * 0.7, bounds.y + bounds.height * 0.7);
    await page.mouse.wheel(0, deltaY);
    await pause(180);
  };
  const normalizedPaneScrollsMatch = async () => {
    const [primary, secondary] = await Promise.all([getPaneScrollState(primaryPane), getPaneScrollState(secondaryPane)]);
    assert.ok(Math.abs(primary.top / primary.max - secondary.top / secondary.max) < 0.025,
      `Synchronized panes should have matching normalized positions (${primary.top}/${primary.max}, ${secondary.top}/${secondary.max})`);
  };
  const navigatePaneTo = async (pane, number) => {
    await panePage(pane).fill(String(number));
    await panePage(pane).press('Enter');
    await page.waitForFunction(({ testId, expected }) => {
      const input = document.querySelector(`[data-testid="${testId}"] input[data-testid="input-page-number"]`);
      return input?.value === String(expected);
    }, { testId: await pane.getAttribute('data-testid'), expected: number });
  };
  const openPaneScrollSettings = async (pane) => {
    await paneReader(pane).click({ position: { x: 20, y: 20 } });
    await pane.getByTestId('button-open-scroll-settings').click();
    const dialog = page.locator('[data-testid="scroll-settings-dialog"]:visible');
    await dialog.waitFor();
    return dialog;
  };

  // Independent scrolling and page navigation while synchronization is off.
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('aew:multi-workspace') ?? '{}').syncScroll === false);
  await primaryPane.getByTestId('button-zoom-in').click();
  await secondaryPane.getByTestId('button-zoom-out').click();
  const independentZooms = [await paneZoom(primaryPane).textContent(), await paneZoom(secondaryPane).textContent()];
  assert.notEqual(independentZooms[0], independentZooms[1], 'Each PDF keeps its own zoom');
  await navigatePaneTo(primaryPane, 2);
  await navigatePaneTo(secondaryPane, 3);
  const pageBeforeWheels = [await panePage(primaryPane).inputValue(), await panePage(secondaryPane).inputValue()];
  const secondaryTopBeforePrimaryWheel = (await getPaneScrollState(secondaryPane)).top;
  await wheelPane(primaryPane);
  assert.ok((await getPaneScrollState(primaryPane)).top > 200, 'Mouse wheel should scroll the primary split pane');
  assert.ok(Math.abs((await getPaneScrollState(secondaryPane)).top - secondaryTopBeforePrimaryWheel) < 2,
    'With sync off, primary wheel input must not move the secondary pane');
  const primaryTopBeforeSecondaryWheel = (await getPaneScrollState(primaryPane)).top;
  await wheelPane(secondaryPane);
  assert.ok((await getPaneScrollState(secondaryPane)).top > secondaryTopBeforePrimaryWheel, 'Mouse wheel should scroll the secondary split pane');
  assert.ok(Math.abs((await getPaneScrollState(primaryPane)).top - primaryTopBeforeSecondaryWheel) < 2,
    'With sync off, secondary wheel input must not move the primary pane');
  await navigatePaneTo(primaryPane, 3);
  assert.equal(await panePage(secondaryPane).inputValue(), pageBeforeWheels[1], 'Primary page navigation must not change the secondary page when sync is off');
  await navigatePaneTo(secondaryPane, 2);
  assert.equal(await panePage(primaryPane).inputValue(), '3', 'Secondary page navigation must not change the primary page when sync is off');

  // Wheel and page navigation synchronize in either direction.
  await el('checkbox-sync-scroll').check();
  await setPaneScrollTop(primaryPane, 650);
  await pause(100);
  await normalizedPaneScrollsMatch();
  await wheelPane(secondaryPane, 70);
  await normalizedPaneScrollsMatch();
  await navigatePaneTo(primaryPane, 2);
  await pause(550);
  await normalizedPaneScrollsMatch();
  await navigatePaneTo(secondaryPane, 3);
  await pause(550);
  await normalizedPaneScrollsMatch();

  // Update shared controls from the secondary reader, then verify the primary sees them.
  const stateBeforeSharedSettings = await Promise.all([
    getPaneScrollState(primaryPane), getPaneScrollState(secondaryPane),
    paneZoom(primaryPane).textContent(), paneZoom(secondaryPane).textContent(),
  ]);
  let settingsDialog = await openPaneScrollSettings(secondaryPane);
  await settingsDialog.getByTestId('scroll-preset-turbo').click();
  const sensitivityThumb = settingsDialog.getByTestId('slider-scroll-sensitivity').locator('[role="slider"]');
  await sensitivityThumb.focus();
  await sensitivityThumb.press('End');
  assert.equal(await settingsDialog.getByTestId('text-scroll-sensitivity').textContent(), '200%');
  await page.keyboard.press('Escape');
  await settingsDialog.waitFor({ state: 'hidden' });
  settingsDialog = await openPaneScrollSettings(primaryPane);
  assert.equal(await settingsDialog.getByTestId('text-scroll-sensitivity').textContent(), '200%',
    'Scroll sensitivity changed from one pane must be reflected in the other pane');
  assert.equal(await settingsDialog.getByTestId('scroll-preset-turbo').getAttribute('aria-checked'), 'true',
    'The scroll preset changed from one pane must be shared');
  await page.keyboard.press('Escape');
  await settingsDialog.waitFor({ state: 'hidden' });
  await page.waitForFunction(() => {
    const saved = JSON.parse(localStorage.getItem('aew:scroll-settings') ?? '{}');
    return saved.preset === 'turbo' && saved.sensitivity === 200;
  });
  const stateAfterSharedSettings = await Promise.all([
    getPaneScrollState(primaryPane), getPaneScrollState(secondaryPane),
    paneZoom(primaryPane).textContent(), paneZoom(secondaryPane).textContent(),
  ]);
  assert.ok(Math.abs(stateAfterSharedSettings[0].top - stateBeforeSharedSettings[0].top) < 2,
    'Changing shared scroll controls must not move the primary document');
  assert.ok(Math.abs(stateAfterSharedSettings[1].top - stateBeforeSharedSettings[1].top) < 2,
    'Changing shared scroll controls must not move the secondary document');
  assert.equal(stateAfterSharedSettings[2], stateBeforeSharedSettings[2], 'Changing shared scroll controls must not alter primary zoom');
  assert.equal(stateAfterSharedSettings[3], stateBeforeSharedSettings[3], 'Changing shared scroll controls must not alter secondary zoom');

  // Save distinct per-file positions, then verify swapping panes restores the matching document state.
  await el('checkbox-sync-scroll').uncheck();
  await setPaneScrollTop(primaryPane, 430);
  await setPaneScrollTop(secondaryPane, 980);
  await pause(450);
  let savedViewStates = await page.evaluate(({ primaryId, secondaryId }) => ({
    primary: JSON.parse(localStorage.getItem(`aew:view:${primaryId}`) ?? '{}'),
    secondary: JSON.parse(localStorage.getItem(`aew:view:${secondaryId}`) ?? '{}'),
  }), splitDocIds);
  assert.notEqual(savedViewStates.primary.anchorPage, savedViewStates.secondary.anchorPage,
    'Each document must persist an independent page anchor');
  await navigatePaneTo(primaryPane, 3);
  await navigatePaneTo(secondaryPane, 3);
  await Promise.all([
    primaryPane.getByTestId('page-slot-3').locator('svg line').waitFor(),
    secondaryPane.getByTestId('page-slot-3').locator('svg line').waitFor(),
  ]);
  const markerCoords = await Promise.all([
    primaryPane.getByTestId('page-slot-3').locator('svg line').first().evaluate((line) => [line.getAttribute('x1'), line.getAttribute('y1'), line.getAttribute('x2'), line.getAttribute('y2')]),
    secondaryPane.getByTestId('page-slot-3').locator('svg line').first().evaluate((line) => [line.getAttribute('x1'), line.getAttribute('y1'), line.getAttribute('x2'), line.getAttribute('y2')]),
  ]);
  assert.deepEqual(markerCoords, [['40', '60', '160', '60'], ['40', '60', '160', '60']],
    'Each file’s page-three annotation should remain aligned to its PDF page');
  await navigatePaneTo(primaryPane, 1);
  await pause(450);
  savedViewStates = await page.evaluate(({ primaryId, secondaryId }) => ({
    primary: JSON.parse(localStorage.getItem(`aew:view:${primaryId}`) ?? '{}'),
    secondary: JSON.parse(localStorage.getItem(`aew:view:${secondaryId}`) ?? '{}'),
  }), splitDocIds);
  assert.notEqual(savedViewStates.primary.anchorPage, savedViewStates.secondary.anchorPage,
    'The two files should still have distinct saved page positions before swapping');
  await el('button-swap-panes').click();
  await waitPaneReady(el('workspace-pane-primary'));
  await waitPaneReady(el('workspace-pane-secondary'));
  assert.equal(await el('workspace-pane-primary').getByTestId('text-doc-title').textContent(), 'Scrolling regression copy');
  assert.equal(await el('workspace-pane-secondary').getByTestId('text-doc-title').textContent(), 'Scrolling regression');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelector('[data-testid="multi-pdf-workspace"]')?.getAttribute('data-workspace-mode') === 'split');
  await waitPaneReady(el('workspace-pane-primary'));
  await waitPaneReady(el('workspace-pane-secondary'));
  const reloadedDocViews = await page.evaluate(({ primaryId, secondaryId }) => ({
    primary: JSON.parse(localStorage.getItem(`aew:view:${primaryId}`) ?? '{}'),
    secondary: JSON.parse(localStorage.getItem(`aew:view:${secondaryId}`) ?? '{}'),
  }), splitDocIds);
  assert.equal(reloadedDocViews.primary.anchorPage, savedViewStates.secondary.anchorPage);
  assert.equal(reloadedDocViews.secondary.anchorPage, savedViewStates.primary.anchorPage);
  for (const pane of [el('workspace-pane-primary'), el('workspace-pane-secondary')]) {
    await navigatePaneTo(pane, 3);
    await pane.getByTestId('page-slot-3').locator('svg line').waitFor();
    assert.deepEqual(await pane.getByTestId('page-slot-3').locator('svg line').first().evaluate((line) =>
      [line.getAttribute('x1'), line.getAttribute('y1'), line.getAttribute('x2'), line.getAttribute('y2')]),
    ['40', '60', '160', '60'], 'Reopening a document should restore its annotation on the correct PDF page');
  }

  // Floating readers remain independent and still use the shared wheel settings.
  await el('select-workspace-mode').selectOption('floating');
  await el('floating-pdf-window').waitFor();
  const floatingPrimary = el('workspace-pane-primary');
  const floatingSecondary = el('workspace-pane-secondary');
  const floatingSecondaryTop = (await getPaneScrollState(floatingSecondary)).top;
  await wheelPane(floatingPrimary, 55);
  assert.ok(Math.abs((await getPaneScrollState(floatingSecondary)).top - floatingSecondaryTop) < 2,
    'Floating PDF position remains independent from the primary reader');
  await wheelPane(floatingSecondary, 55);
  assert.ok((await getPaneScrollState(floatingSecondary)).top > floatingSecondaryTop,
    'The floating PDF responds to its own mouse-wheel input');
  await navigatePaneTo(floatingPrimary, 2);
  const floatingSecondaryPage = await panePage(floatingSecondary).inputValue();
  await navigatePaneTo(floatingSecondary, 3);
  assert.equal(await panePage(floatingPrimary).inputValue(), '2', 'Floating PDF page navigation must not move the primary page');
  await page.waitForFunction(() => {
    const saved = JSON.parse(localStorage.getItem('aew:scroll-settings') ?? '{}');
    return saved.preset === 'turbo' && saved.sensitivity === 200;
  });
  assert.ok(await page.locator('[data-testid="floating-pdf-window"]').isVisible());
  await el('select-workspace-mode').selectOption('single');
  await pause(300);
  await page.evaluate(() => localStorage.setItem('aew:scroll-settings', JSON.stringify({
    preset: 'fast', sensitivity: 115, smooth: true, acceleration: true,
  })));
  await page.reload({ waitUntil: 'networkidle' });
  await el('floating-toolbar').waitFor();
  assert.ok(floatingSecondaryPage.length > 0, 'Floating PDF page navigation should have reported its current page');

  const emitTouch = async (type, id, x, y, primary) => page.evaluate(({ type, id, x, y, primary }) => {
    const target = document.querySelector('[data-testid="workspace-scroll"]');
    target.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', isPrimary: primary,
      button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: y,
    }));
  }, { type, id, x, y, primary });
  const zoomBeforePinch = parseInt(await el('text-zoom').textContent(), 10);
  await emitTouch('pointerdown', 51, 450, 360, true);
  await emitTouch('pointerdown', 52, 650, 360, false);
  await emitTouch('pointermove', 52, 730, 360, false);
  await pause(100);
  const zoomAfterPinch = parseInt(await el('text-zoom').textContent(), 10);
  assert.ok(zoomAfterPinch > zoomBeforePinch, `Two-touch pinch should increase zoom (${zoomBeforePinch}% → ${zoomAfterPinch}%)`);
  await emitTouch('pointerup', 52, 730, 360, false);
  await emitTouch('pointerup', 51, 450, 360, true);
  const scrollLeftBefore = await el('workspace-scroll').evaluate((node) => node.scrollLeft);
  await emitTouch('pointerdown', 53, 700, 430, true);
  await emitTouch('pointermove', 53, 500, 430, true);
  await emitTouch('pointerup', 53, 500, 430, true);
  assert.ok(await el('workspace-scroll').evaluate((node, before) => node.scrollLeft > before, scrollLeftBefore), 'Scroll-mode drag should pan horizontally when zoomed in');
  await el('button-fit-width').click();
  await pause(250);
  await setInputMode('write');
  await pause(1200);
  assert.equal(await el('text-render-error').count(), 0);
  const touchSurface = page.locator('[data-testid="annotation-surface"]').first();
  const touchRect = await touchSurface.boundingBox();
  assert.ok(touchRect);
  const pinchX = touchRect.x + 120, pinchY = touchRect.y + 120;
  const emitSurfaceTouch = async (type, id, x, y, primary) => page.evaluate(({ type, id, x, y, primary }) => {
    const target = document.querySelector('[data-testid="annotation-surface"]');
    target.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', isPrimary: primary,
      button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: y,
    }));
  }, { type, id, x, y, primary });
  await emitSurfaceTouch('pointerdown', 54, pinchX, pinchY, true);
  await emitSurfaceTouch('pointerdown', 55, pinchX + 120, pinchY, false);
  await emitSurfaceTouch('pointermove', 55, pinchX + 190, pinchY, false);
  await pause(80);
  await emitSurfaceTouch('pointerup', 55, pinchX + 190, pinchY, false);
  await emitSurfaceTouch('pointerup', 54, pinchX, pinchY, true);
  const annotationsAfterWritePinch = await page.evaluate(async () => {
    const db = await import('/src/lib/db.ts');
    const id = location.pathname.split('/').pop();
    return db.getAnnotations(db.annKey(id, 'page', 1));
  });
  assert.equal(annotationsAfterWritePinch.length, 0, 'Two-touch pinch in WRITE mode must not save a partial annotation');
  await el('button-fit-width').click();
  await pause(250);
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
  assert.ok(await page.locator('[data-testid="page-footer-indicator"]:visible').count() > 0, 'Continuous pages should retain their footers outside fullscreen');
  const heightBeforeFullscreen = await el('workspace-scroll').evaluate((node) => node.clientHeight);
  oldFileId = await page.evaluate(async () => {
    const db = await import('/src/lib/db.ts');
    const now = Date.now();
    const id = crypto.randomUUID();
    await db.createDoc({ id, kind: 'note', title: 'Earlier study note', pageCount: 1, createdAt: now, updatedAt: now, openedAt: now,
      favorite: false, folderId: null, size: 0, thumbnail: null, lastPage: 1, paper: 'plain' });
    return id;
  });
  await el('button-header-fullscreen').click();
  await page.waitForFunction(() => document.querySelector('[data-testid="multi-pdf-workspace"]')?.getAttribute('data-fullscreen') === 'true');
  assert.equal(await el('fullscreen-reader-controls').isVisible(), true, 'Fullscreen exposes the compact reader controls');
  assert.equal(await el('workspace-tabs').count(), 0, 'Fullscreen hides the document tab strip');
  assert.equal(await el('input-page-number').isVisible(), true, 'Page navigation is available in fullscreen');
  assert.equal(await el('text-current-page').isVisible(), false, 'Fullscreen hides the reader status badge');
  assert.equal(await el('calculator').isVisible(), false, 'Fullscreen hides the calculator without clearing it');
  assert.equal(await el('floating-toolbar').isVisible(), true, 'The annotation toolbar stays visible in fullscreen');
  assert.equal(await el('button-fullscreen-files').isVisible(), true, 'A compact file-sidebar control stays available');
  assert.equal(await el('button-header-fullscreen').isVisible(), true, 'Fullscreen can be exited from the reader controls');
  const pageBeforeControls = Number(await el('input-page-number').inputValue());
  await el('button-prev-page').click();
  await page.waitForFunction((expected) => document.querySelector('[data-testid="input-page-number"]')?.value === String(expected), pageBeforeControls - 1);
  await el('button-next-page').click();
  await page.waitForFunction((expected) => document.querySelector('[data-testid="input-page-number"]')?.value === String(expected), pageBeforeControls);
  const zoomBeforeControls = Number((await el('text-zoom').textContent()).replace('%', ''));
  await el('button-zoom-in').click();
  await page.waitForFunction((expected) => Number(document.querySelector('[data-testid="text-zoom"]')?.textContent?.replace('%', '')) > expected, zoomBeforeControls);
  await el('button-zoom-out').click();
  await el('button-reader-controls-toggle').click();
  assert.equal(await el('input-page-number').isVisible(), false, 'The page and zoom bar can be collapsed');
  assert.equal(await el('button-header-fullscreen').isVisible(), true, 'Essential fullscreen controls remain available when collapsed');
  assert.equal(await el('button-toggle-whiteboard').isVisible(), true);
  assert.equal(await el('button-open-calculator').isVisible(), true);
  await el('button-reader-controls-toggle').click();
  assert.equal(await el('input-page-number').isVisible(), true);
  await el('button-toggle-whiteboard').click();
  await el('whiteboard-canvas-background').waitFor({ state: 'visible' });
  assert.equal(await el('whiteboard-canvas-background').getAttribute('data-board-background'), 'dark', 'The board uses the locally selected dark background');
  await el('button-toggle-whiteboard').click();
  await el('button-open-calculator').click();
  await el('calculator').waitFor({ state: 'visible' });
  await el('button-calc-close').click();
  assert.equal(await page.locator('[data-testid="page-footer-indicator"]:visible').count(), 0, 'Fullscreen should hide duplicate page footer labels');
  await el('button-fullscreen-files').click();
  await el('files-sidebar').waitFor();
  await el(`sidebar-file-${oldFileId}`).waitFor();
  const originalDocId = await page.evaluate(() => decodeURIComponent(location.pathname.split('/').pop() ?? ''));
  await el(`sidebar-file-${oldFileId}`).click();
  await page.waitForURL(new RegExp(oldFileId));
  await page.waitForFunction(() => document.querySelector('[data-testid="multi-pdf-workspace"]')?.getAttribute('data-fullscreen') === 'true');
  assert.equal(await el('workspace-tabs').count(), 0, 'Switching documents keeps fullscreen chrome hidden');
  assert.equal(await el('button-fullscreen-files').isVisible(), true, 'File navigation stays available after switching documents');
  await el('button-fullscreen-files').click();
  await el(`sidebar-file-${originalDocId}`).waitFor();
  await el(`sidebar-file-${originalDocId}`).click();
  await page.waitForURL(docUrl);
  await page.waitForFunction(() => document.querySelector('[data-testid="multi-pdf-workspace"]')?.getAttribute('data-fullscreen') === 'true');
  await el('floating-toolbar').waitFor({ state: 'visible' });
  await page.locator('canvas[data-testid^="canvas-pdf-page-"]').first().waitFor({ state: 'visible' });
  await page.screenshot({ path: '/tmp/abu-el-wafa-reader-fullscreen.png' });
  const heightInFullscreen = await el('workspace-scroll').evaluate((node) => node.clientHeight);
  assert.ok(heightInFullscreen > heightBeforeFullscreen, 'Fullscreen reader should give the PDF the whole viewport');
  await el('button-header-fullscreen').click();
  await page.waitForFunction(() => document.querySelector('[data-testid="multi-pdf-workspace"]')?.getAttribute('data-fullscreen') === 'false');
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
  await page.keyboard.press('Home');
  await pause(450);
  const remotePageBefore = Number(await el('input-page-number').inputValue());
  await page.keyboard.press('PageDown');
  await pause(450);
  const remotePageAfter = Number(await el('input-page-number').inputValue());
  assert.equal(remotePageAfter, remotePageBefore + 1, 'Air Mouse PageDown should navigate to the next page');
  assert.deepEqual(errors, []);
  console.log('PASS mixed-size continuous PDF, page navigation, bounded canvases, per-page annotation reload, toolbar hide/show, document calculator continuity');
} finally {
  await browser.close();
}
