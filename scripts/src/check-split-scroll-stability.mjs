import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ executablePath: '/repl/tools/bin/chromium', headless: true, args: ['--no-sandbox'] });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await context.newPage();
const byTestId = (id) => page.getByTestId(id);
const pause = (ms = 180) => page.waitForTimeout(ms);
const paneReader = (pane) => pane.getByTestId('workspace-scroll');
const panePage = (pane) => pane.getByTestId('input-page-number');
const paneZoom = (pane) => pane.getByTestId('text-zoom');
const makePdf = (pageSizes) => {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${pageSizes.map((_, index) => `${3 + index * 2} 0 R`).join(' ')}] /Count ${pageSizes.length} >>`,
  ];
  pageSizes.forEach(([width, height], index) => {
    const content = `0.1 0.5 0.5 RG 2 w 40 50 ${width - 80} ${height - 100} re S\n`;
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << >> /Contents ${4 + index * 2} 0 R >>`);
    objects.push(`<< /Length ${content.length} >>\nstream\n${content}endstream`);
  });
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => { offsets.push(Buffer.byteLength(pdf)); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`; });
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf);
};

try {
  await page.addInitScript(() => localStorage.setItem('aew:scroll-settings', JSON.stringify({
    preset: 'fast', sensitivity: 115, smooth: false, acceleration: false,
  })));
  await page.goto('http://localhost:80/', { waitUntil: 'networkidle' });

  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R 5 0 R 7 0 R 9 0 R] /Count 4 >>'];
  for (let n = 0; n < 4; n++) {
    const height = n === 1 ? 700 : 842;
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 ${height}] /Resources << >> /Contents ${4 + n * 2} 0 R >>`);
    const content = `0.1 0.5 0.5 RG 2 w 50 50 450 ${height - 100} re S\n`;
    objects.push(`<< /Length ${content.length} >>\nstream\n${content}endstream`);
  }
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => { offsets.push(Buffer.byteLength(pdf)); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`; });
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;

  await byTestId('input-file').setInputFiles({ name: 'Split scroll stability.pdf', mimeType: 'application/pdf', buffer: Buffer.from(pdf) });
  await page.getByText('Split scroll stability', { exact: true }).first().dblclick();
  await byTestId('floating-toolbar').waitFor();
  await byTestId('canvas-pdf-page-1').waitFor();
  const ids = await page.evaluate(async () => {
    const db = await import('/src/lib/db.ts');
    const primaryId = decodeURIComponent(location.pathname.split('/').pop() ?? '');
    const source = await db.getDoc(primaryId);
    const blob = await db.getBlob(primaryId);
    if (!source || !blob) throw new Error('The test PDF is not available in local storage');
    const secondaryId = crypto.randomUUID();
    const now = Date.now();
    const marker = { id: `split-marker-${secondaryId}`, type: 'line', color: '#b5462e', width: 2, x1: 40, y1: 60, x2: 160, y2: 60 };
    await db.createDoc({ ...source, id: secondaryId, title: 'Split scroll stability copy', createdAt: now, updatedAt: now, openedAt: now },
      blob, [[db.annKey(secondaryId, 'page', 3), [marker]]]);
    await db.saveAnnotationBatch(primaryId, [[db.annKey(primaryId, 'page', 3), [{ ...marker, id: `split-marker-${primaryId}` }]]]);
    return { primaryId, secondaryId };
  });

  await byTestId('select-workspace-mode').selectOption('split');
  await byTestId('select-add-workspace-document').selectOption(ids.secondaryId);
  const primary = byTestId('workspace-pane-primary');
  const secondary = byTestId('workspace-pane-secondary');
  const waitReady = async (pane) => {
    await pane.getByTestId('workspace-scroll').waitFor();
    await page.waitForFunction((id) => document.querySelector(`[data-testid="${id}"] [data-testid="workspace-scroll"]`)?.getAttribute('data-view-ready') === 'true',
      await pane.getAttribute('data-testid'));
    await pane.locator('canvas[data-testid^="canvas-pdf-page-"]').first().waitFor();
  };
  await waitReady(primary);
  await waitReady(secondary);

  const scrollState = async (pane) => paneReader(pane).evaluate((node) => ({
    top: node.scrollTop, max: Math.max(1, node.scrollHeight - node.clientHeight),
  }));
  const setTop = async (pane, value) => paneReader(pane).evaluate((node, top) => {
    node.scrollTop = top;
    node.dispatchEvent(new Event('scroll', { bubbles: true }));
  }, value);
  const wheel = async (pane, delta = 90, position = { x: 0.7, y: 0.7 }) => {
    const bounds = await paneReader(pane).boundingBox();
    assert.ok(bounds);
    await page.mouse.move(bounds.x + bounds.width * position.x, bounds.y + bounds.height * position.y);
    await page.mouse.wheel(0, delta);
    await pause();
  };
  const goToPage = async (pane, target) => {
    await panePage(pane).fill(String(target));
    await panePage(pane).press('Enter');
    await page.waitForFunction(({ id, value }) =>
      document.querySelector(`[data-testid="${id}"] input[data-testid="input-page-number"]`)?.value === String(value),
    { id: await pane.getAttribute('data-testid'), value: target });
  };
  const assertSynced = async () => {
    const [a, b] = await Promise.all([scrollState(primary), scrollState(secondary)]);
    assert.ok(Math.abs(a.top / a.max - b.top / b.max) < 0.025,
      `Split scroll progress should match (${a.top}/${a.max}, ${b.top}/${b.max})`);
  };

  await primary.getByTestId('button-zoom-in').click();
  await secondary.getByTestId('button-zoom-out').click();
  assert.notEqual(await paneZoom(primary).textContent(), await paneZoom(secondary).textContent(), 'Zoom is stored independently per PDF');
  await goToPage(primary, 2);
  await goToPage(secondary, 3);
  const secondaryBeforeWheel = (await scrollState(secondary)).top;
  await wheel(primary);
  assert.ok((await scrollState(primary)).top > 200, 'The primary split pane responds to the wheel');
  const secondaryAfterPrimaryWheel = (await scrollState(secondary)).top;
  assert.ok(Math.abs(secondaryAfterPrimaryWheel - secondaryBeforeWheel) < 2,
    `With sync disabled, primary wheel input leaves the other pane in place (${secondaryBeforeWheel} → ${secondaryAfterPrimaryWheel})`);
  const primaryBeforeWheel = (await scrollState(primary)).top;
  await wheel(secondary);
  assert.ok((await scrollState(secondary)).top > secondaryBeforeWheel, 'The secondary split pane responds to the wheel');
  assert.ok(Math.abs((await scrollState(primary)).top - primaryBeforeWheel) < 2, 'With sync disabled, secondary wheel input leaves the other pane in place');
  await goToPage(primary, 3);
  assert.equal(await panePage(secondary).inputValue(), '3', 'Page navigation is independent when sync is disabled');
  await goToPage(secondary, 2);
  assert.equal(await panePage(primary).inputValue(), '3');

  await byTestId('checkbox-sync-scroll').check();
  await wheel(primary, 70);
  await assertSynced();
  await wheel(secondary, 70);
  await assertSynced();
  await goToPage(primary, 2);
  await pause(550);
  await assertSynced();
  await goToPage(secondary, 3);
  await pause(550);
  await assertSynced();

  // Open the scroll preferences from the secondary pane's toolbar menu.
  await byTestId('checkbox-sync-scroll').uncheck();
  await setTop(primary, 430);
  await setTop(secondary, 980);
  await pause(450);
  const zoomBeforeSettings = [await paneZoom(primary).textContent(), await paneZoom(secondary).textContent()];

  // Keep a separate reader open while the first tab edits shared settings.
  const readerTab = await context.newPage();
  await readerTab.goto(`http://localhost:80/document/${encodeURIComponent(ids.primaryId)}`, { waitUntil: 'networkidle' });
  const readerPrimary = readerTab.getByTestId('workspace-pane-primary');
  const readerScroll = paneReader(readerPrimary);
  await readerScroll.waitFor();
  await readerTab.waitForFunction(() =>
    document.querySelector('[data-testid="workspace-pane-primary"] [data-testid="workspace-scroll"]')
      ?.getAttribute('data-view-ready') === 'true');
  await readerPrimary.locator('canvas[data-testid^="canvas-pdf-page-"]').first().waitFor();

  const measureReaderWheelBurst = async () => {
    await setTop(readerPrimary, 500);
    await pause(240);
    return readerScroll.evaluate(async (node) => {
      const start = node.scrollTop;
      for (const deltaY of [35, 35, 35]) {
        node.dispatchEvent(new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true }));
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      await new Promise((resolve) => setTimeout(resolve, 350));
      return node.scrollTop - start;
    });
  };
  const baselineWheelDistance = await measureReaderWheelBurst();
  const baselineReaderState = await scrollState(readerPrimary);
  assert.ok(baselineWheelDistance > 0,
    `A second-tab reader responds to the initial wheel settings (distance=${baselineWheelDistance}, top=${baselineReaderState.top}, max=${baselineReaderState.max})`);
  await setTop(readerPrimary, 430);
  await pause(450);
  const viewBeforeSettings = await page.evaluate(({ first, second }) => ({
    first: JSON.parse(localStorage.getItem(`aew:view:${first}`) ?? '{}'),
    second: JSON.parse(localStorage.getItem(`aew:view:${second}`) ?? '{}'),
  }), { first: ids.primaryId, second: ids.secondaryId });

  const assertReaderViewUnchanged = async (before, label) => {
    const current = {
      top: (await scrollState(readerPrimary)).top,
      page: await panePage(readerPrimary).inputValue(),
      zoom: await paneZoom(readerPrimary).textContent(),
    };
    assert.ok(Math.abs(current.top - before.top) < 2, `${label} leaves the other tab's scroll position unchanged`);
    assert.equal(current.page, before.page, `${label} leaves the other tab on the same page`);
    assert.equal(current.zoom, before.zoom, `${label} leaves the other tab's zoom unchanged`);
  };
  const captureReaderView = async () => ({
    top: (await scrollState(readerPrimary)).top,
    page: await panePage(readerPrimary).inputValue(),
    zoom: await paneZoom(readerPrimary).textContent(),
  });

  await paneReader(secondary).click({ position: { x: 20, y: 20 } });
  await page.bringToFront();
  await secondary.getByTestId('button-main-toolbar-overflow').click();
  await byTestId('button-open-scroll-settings').click();
  await page.waitForURL(/\/settings\?/);
  let readerViewBeforeChange = await captureReaderView();
  await byTestId('scroll-preset-turbo').click();
  const sensitivitySlider = byTestId('slider-scroll-sensitivity');
  await sensitivitySlider.focus();
  await sensitivitySlider.press('End');
  assert.equal(await sensitivitySlider.inputValue(), '200');
  await page.waitForFunction(() => {
    const settings = JSON.parse(localStorage.getItem('aew:scroll-settings') ?? '{}');
    return settings.preset === 'turbo' && settings.sensitivity === 200;
  });
  await assertReaderViewUnchanged(readerViewBeforeChange, 'Changing speed and sensitivity');
  const fasterWheelDistance = await measureReaderWheelBurst();
  assert.ok(fasterWheelDistance > baselineWheelDistance * 1.7,
    `The open reader applies the new speed and sensitivity (${baselineWheelDistance} → ${fasterWheelDistance})`);
  await setTop(readerPrimary, 430);
  await pause(450);

  const accelerationToggle = byTestId('toggle-scroll-acceleration');
  readerViewBeforeChange = await captureReaderView();
  if (!(await accelerationToggle.isChecked())) await accelerationToggle.check();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('aew:scroll-settings') ?? '{}').acceleration === true);
  await assertReaderViewUnchanged(readerViewBeforeChange, 'Changing acceleration');
  const acceleratedWheelDistance = await measureReaderWheelBurst();
  assert.ok(acceleratedWheelDistance > fasterWheelDistance * 1.08,
    `The open reader applies acceleration to wheel bursts (${fasterWheelDistance} → ${acceleratedWheelDistance})`);
  await setTop(readerPrimary, 430);
  await pause(450);

  const smoothToggle = byTestId('toggle-scroll-smooth');
  readerViewBeforeChange = await captureReaderView();
  if (!(await smoothToggle.isChecked())) await smoothToggle.check();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('aew:scroll-settings') ?? '{}').smooth === true);
  await assertReaderViewUnchanged(readerViewBeforeChange, 'Changing smooth scrolling');
  await readerTab.bringToFront();
  await setTop(readerPrimary, 430);
  await pause(240);
  const smoothStart = (await scrollState(readerPrimary)).top;
  const smoothImmediate = await readerScroll.evaluate((node) => {
    node.dispatchEvent(new WheelEvent('wheel', { deltaY: 60, bubbles: true, cancelable: true }));
    return node.scrollTop;
  });
  await pause(350);
  const smoothSettled = (await scrollState(readerPrimary)).top;
  assert.ok(Math.abs(smoothImmediate - smoothStart) < 1,
    'Smooth scrolling does not jump immediately to its final wheel position');
  assert.ok(smoothSettled > smoothImmediate + 1,
    `The other reader advances gradually after the wheel event (${smoothImmediate} → ${smoothSettled})`);
  await setTop(readerPrimary, 430);
  await pause(450);

  await page.goBack({ waitUntil: 'networkidle' });
  await page.waitForURL(new RegExp(`/document/${ids.primaryId}`));
  await waitReady(primary);
  await waitReady(secondary);
  await pause(450);
  const viewAfterSettings = await page.evaluate(({ first, second }) => ({
    first: JSON.parse(localStorage.getItem(`aew:view:${first}`) ?? '{}'),
    second: JSON.parse(localStorage.getItem(`aew:view:${second}`) ?? '{}'),
  }), { first: ids.primaryId, second: ids.secondaryId });
  for (const [before, after] of [[viewBeforeSettings.first, viewAfterSettings.first], [viewBeforeSettings.second, viewAfterSettings.second]]) {
    assert.equal(after.anchorPage, before.anchorPage, 'Changing shared scroll preferences does not change a document’s page position');
    assert.ok(Math.abs(after.anchorOffset - before.anchorOffset) < 0.04,
      `Changing shared scroll preferences does not materially change the within-page position (${before.anchorOffset} → ${after.anchorOffset})`);
  }
  assert.equal(await paneZoom(primary).textContent(), zoomBeforeSettings[0], 'Shared scroll settings leave primary zoom unchanged');
  assert.equal(await paneZoom(secondary).textContent(), zoomBeforeSettings[1], 'Shared scroll settings leave secondary zoom unchanged');
  await readerTab.close();
  await page.bringToFront();

  await setTop(primary, 430);
  await setTop(secondary, 980);
  await pause(450);
  const beforeSwap = await page.evaluate(({ first, second }) => ({
    first: JSON.parse(localStorage.getItem(`aew:view:${first}`) ?? '{}'),
    second: JSON.parse(localStorage.getItem(`aew:view:${second}`) ?? '{}'),
  }), { first: ids.primaryId, second: ids.secondaryId });
  assert.notEqual(beforeSwap.first.anchorPage, beforeSwap.second.anchorPage, 'Each PDF saves its own page anchor');

  for (const pane of [primary, secondary]) {
    await goToPage(pane, 3);
    await page.waitForFunction((testId) => document.querySelector(`[data-testid="${testId}"] [data-testid="page-slot-3"] svg line`) !== null,
      await pane.getAttribute('data-testid'));
    assert.deepEqual(await pane.getByTestId('page-slot-3').locator('svg line').first().evaluate((line) =>
      ['x1', 'y1', 'x2', 'y2'].map((attribute) => line.getAttribute(attribute))),
    ['40', '60', '160', '60'], 'The annotation remains aligned with page three');
  }
  await goToPage(primary, 1);
  await pause(450);
  const swapAnchors = await page.evaluate(({ first, second }) => ({
    first: JSON.parse(localStorage.getItem(`aew:view:${first}`) ?? '{}').anchorPage,
    second: JSON.parse(localStorage.getItem(`aew:view:${second}`) ?? '{}').anchorPage,
  }), { first: ids.primaryId, second: ids.secondaryId });
  assert.notEqual(swapAnchors.first, swapAnchors.second);
  await byTestId('button-swap-panes').click();
  await waitReady(byTestId('workspace-pane-primary'));
  await waitReady(byTestId('workspace-pane-secondary'));
  await page.reload({ waitUntil: 'networkidle' });
  await waitReady(byTestId('workspace-pane-primary'));
  await waitReady(byTestId('workspace-pane-secondary'));
  const afterReload = await page.evaluate(({ first, second }) => ({
    first: JSON.parse(localStorage.getItem(`aew:view:${first}`) ?? '{}').anchorPage,
    second: JSON.parse(localStorage.getItem(`aew:view:${second}`) ?? '{}').anchorPage,
  }), { first: ids.primaryId, second: ids.secondaryId });
  assert.equal(afterReload.first, swapAnchors.first);
  assert.equal(afterReload.second, swapAnchors.second);
  for (const pane of [byTestId('workspace-pane-primary'), byTestId('workspace-pane-secondary')]) {
    await goToPage(pane, 3);
    await page.waitForFunction((testId) => document.querySelector(`[data-testid="${testId}"] [data-testid="page-slot-3"] svg line`) !== null,
      await pane.getAttribute('data-testid'));
    assert.deepEqual(await pane.getByTestId('page-slot-3').locator('svg line').first().evaluate((line) =>
      ['x1', 'y1', 'x2', 'y2'].map((attribute) => line.getAttribute(attribute))),
    ['40', '60', '160', '60'], 'Reopened PDFs keep their page-three annotations aligned');
  }

  await byTestId('select-workspace-mode').selectOption('floating');
  await byTestId('floating-pdf-window').waitFor();
  const floatingPrimary = byTestId('workspace-pane-primary');
  const floatingSecondary = byTestId('workspace-pane-secondary');
  const floatingTop = (await scrollState(floatingSecondary)).top;
  await wheel(floatingPrimary, 55, { x: 0.9, y: 0.9 });
  const floatingAfterPrimaryWheel = (await scrollState(floatingSecondary)).top;
  assert.ok(Math.abs(floatingAfterPrimaryWheel - floatingTop) < 2,
    `Floating PDF scrolling is independent (${floatingTop} → ${floatingAfterPrimaryWheel})`);
  await wheel(floatingSecondary, 55);
  assert.ok((await scrollState(floatingSecondary)).top > floatingTop, 'The floating PDF responds to its own wheel');
  await goToPage(floatingPrimary, 2);
  await goToPage(floatingSecondary, 3);
  assert.equal(await panePage(floatingPrimary).inputValue(), '2', 'Floating page navigation does not change the primary document');

  const compareIds = await page.evaluate(async (pdfBytes) => {
    const db = await import('/src/lib/db.ts');
    const primaryId = decodeURIComponent(location.pathname.split('/').pop() ?? '');
    const source = await db.getDoc(primaryId);
    if (!source) throw new Error('The comparison source PDF is not available in local storage');
    const compareId = crypto.randomUUID();
    const now = Date.now();
    await db.createDoc({ ...source, id: compareId, title: 'Compare scroll geometry', createdAt: now, updatedAt: now, openedAt: now },
      new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' }));
    return { primaryId, compareId };
  }, Array.from(makePdf([[420, 900], [800, 600], [520, 780], [680, 540]])));
  await page.waitForFunction((id) => [...document.querySelectorAll('[data-testid="select-add-workspace-document"] option')].some((option) => option.value === id),
    compareIds.compareId);

  await byTestId('select-workspace-mode').selectOption('compare');
  await waitReady(primary);
  await waitReady(secondary);
  await secondary.click({ position: { x: 30, y: 30 } });
  await byTestId('select-add-workspace-document').selectOption(compareIds.compareId);
  await waitReady(secondary);
  const compareMaxima = await Promise.all([scrollState(primary), scrollState(secondary)]);
  assert.notEqual(compareMaxima[0].max, compareMaxima[1].max,
    'Compare PDFs have different scroll ranges from their page dimensions and zoom');
  assert.notEqual(await paneZoom(primary).textContent(), await paneZoom(secondary).textContent(),
    'Compare PDFs retain independent zoom levels');

  await setTop(primary, 360);
  await setTop(secondary, 1040);
  await pause(300);
  const independentSecondaryTop = (await scrollState(secondary)).top;
  await wheel(primary, 70);
  assert.ok(Math.abs((await scrollState(secondary)).top - independentSecondaryTop) < 2,
    'With Compare sync disabled, primary wheel input leaves the secondary position unchanged');
  const independentPrimaryTop = (await scrollState(primary)).top;
  await wheel(secondary, 70);
  assert.ok(Math.abs((await scrollState(primary)).top - independentPrimaryTop) < 2,
    'With Compare sync disabled, secondary wheel input leaves the primary position unchanged');

  await byTestId('checkbox-sync-scroll').check();
  await wheel(primary, 70);
  await assertSynced();
  await wheel(secondary, 70);
  await assertSynced();
  await goToPage(primary, 2);
  await pause(450);
  await assertSynced();
  await goToPage(secondary, 3);
  await pause(450);
  await assertSynced();

  await byTestId('checkbox-sync-scroll').uncheck();
  await setTop(primary, 360);
  await setTop(secondary, 1040);
  await pause(450);
  const compareAnchorsBeforeSwap = await page.evaluate(({ first, second }) => ({
    first: JSON.parse(localStorage.getItem(`aew:view:${first}`) ?? '{}'),
    second: JSON.parse(localStorage.getItem(`aew:view:${second}`) ?? '{}'),
  }), { first: compareIds.primaryId, second: compareIds.compareId });
  assert.notEqual(compareAnchorsBeforeSwap.first.anchorPage, compareAnchorsBeforeSwap.second.anchorPage,
    'Compare PDFs keep distinct reading anchors before their panes are swapped');
  await byTestId('button-swap-panes').click();
  await waitReady(primary);
  await waitReady(secondary);
  const compareAnchorsAfterSwap = await page.evaluate(({ first, second }) => ({
    first: JSON.parse(localStorage.getItem(`aew:view:${first}`) ?? '{}'),
    second: JSON.parse(localStorage.getItem(`aew:view:${second}`) ?? '{}'),
  }), { first: compareIds.primaryId, second: compareIds.compareId });
  assert.equal(compareAnchorsAfterSwap.first.anchorPage, compareAnchorsBeforeSwap.first.anchorPage,
    'Swapping Compare panes keeps the primary document’s saved reading position');
  assert.equal(compareAnchorsAfterSwap.second.anchorPage, compareAnchorsBeforeSwap.second.anchorPage,
    'Swapping Compare panes keeps the secondary document’s saved reading position');
  await page.reload({ waitUntil: 'networkidle' });
  await waitReady(primary);
  await waitReady(secondary);
  const compareAnchorsAfterReload = await page.evaluate(({ first, second }) => ({
    first: JSON.parse(localStorage.getItem(`aew:view:${first}`) ?? '{}'),
    second: JSON.parse(localStorage.getItem(`aew:view:${second}`) ?? '{}'),
  }), { first: compareIds.primaryId, second: compareIds.compareId });
  assert.equal(compareAnchorsAfterReload.first.anchorPage, compareAnchorsBeforeSwap.first.anchorPage,
    'Reloading Compare does not assign another PDF’s saved position');
  assert.equal(compareAnchorsAfterReload.second.anchorPage, compareAnchorsBeforeSwap.second.anchorPage,
    'Reloading Compare preserves the other PDF’s saved position');

  assert.deepEqual(await page.locator('[data-testid="text-render-error"]').count(), 0, 'Neither PDF should report a render error');
  console.log('PASS split/floating/compare scrolling, compare sync and pane swaps, cross-tab scroll preferences and wheel response, per-file zoom/position, and page-aligned annotations');
} finally {
  await browser.close();
}
