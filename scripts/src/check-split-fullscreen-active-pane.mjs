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
const pause = (ms = 400) => page.waitForTimeout(ms);

function makePdf(color) {
  const pageObjects = [];
  const contents = [];
  for (let index = 0; index < 6; index++) {
    const height = index % 2 === 0 ? 842 : 720;
    const pageObject = 3 + index * 2;
    const contentObject = pageObject + 1;
    pageObjects.push(`${pageObject} 0 R`);
    const content = `${color} RG 5 w 35 35 525 ${height - 70} re S\n`;
    contents.push({
      pageObject,
      contentObject,
      page: `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 ${height}] /Resources << >> /Contents ${contentObject} 0 R >>`,
      stream: `<< /Length ${content.length} >>\nstream\n${content}endstream`,
    });
  }

  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${pageObjects.join(' ')}] /Count ${contents.length} >>`,
    ...contents.flatMap(({ page, stream }) => [page, stream]),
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

const pane = (name) => el(`workspace-pane-${name}`);
const scrollFor = (name) => pane(name).getByTestId('workspace-scroll');
const currentPage = async (name) => scrollFor(name)
  .locator('[data-current-page="true"]')
  .first()
  .getAttribute('data-page');
const activePane = () => page.evaluate(() => JSON.parse(localStorage.getItem('aew:multi-workspace') || '{}').activePane);
const readAnnotations = (key) => page.evaluate(async (annotationKey) => {
  const db = await import('/src/lib/db.ts');
  return db.getAnnotations(annotationKey);
}, key);
const annotationKey = (docId, layer, pageNumber = 1) => `${docId}::${layer}::${pageNumber}`;

async function waitForActivePane(name) {
  await page.waitForFunction((expected) => {
    const layout = JSON.parse(localStorage.getItem('aew:multi-workspace') || '{}');
    return layout.activePane === expected;
  }, name, { timeout: 10000 });
}

async function waitForPanesReady() {
  await page.waitForFunction(() => ['primary', 'secondary'].every((side) =>
    document.querySelector(`[data-testid="workspace-pane-${side}"] [data-testid="workspace-scroll"]`)
      ?.getAttribute('data-view-ready') === 'true'
  ), null, { timeout: 10000 });
}

async function focusPane(name) {
  if (await activePane() === name) return;
  const box = await pane(name).boundingBox();
  assert.ok(box, `The ${name} split pane should be visible`);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.45);
  await waitForActivePane(name);
}

async function preparePenForPane(name, surface) {
  await focusPane(name);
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
  const modeButton = pane(name).getByTestId('button-pen-scroll-write-toggle');
  if (await scrollFor(name).getAttribute('data-input-mode') !== 'write') {
    if (await modeButton.isVisible().catch(() => false)) await modeButton.click();
    else await page.keyboard.press('v');
  }
  await page.waitForFunction(({ paneName, boardMode }) => {
    const host = document.querySelector(`[data-testid="workspace-pane-${paneName}"]`);
    const surfaceSelector = boardMode
      ? '[data-annotation-key*="::board::"]'
      : '[data-testid="page-slot-1"] [data-testid="annotation-surface"]';
    const annotation = host?.querySelector(surfaceSelector);
    return annotation?.getAttribute('data-tool') === 'pen'
      && annotation.getAttribute('data-interactive') === 'true';
  }, { paneName: name, boardMode: (await surface.getAttribute('data-annotation-key'))?.includes('::board::') ?? false }, { timeout: 10000 });
}

async function drawStroke(surface, startX, startY) {
  const box = await surface.boundingBox();
  assert.ok(box && box.width > 200 && box.height > 200, 'The annotation surface should be visible and large enough to draw on');
  const x = box.x + startX;
  const y = box.y + startY;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 35, y + 20);
  await page.mouse.move(x + 110, y + 35);
  await page.mouse.up();
}

async function waitForAnnotationCount(key, count) {
  await page.waitForFunction(async ({ annotationKey: key, expectedCount }) => {
    const db = await import('/src/lib/db.ts');
    return (await db.getAnnotations(key)).length === expectedCount;
  }, { annotationKey: key, expectedCount: count }, { timeout: 10000 });
}

async function openSharedWhiteboardFrom(name) {
  await focusPane(name);
  await el('button-toggle-whiteboard').click();
  await page.waitForFunction((expectedPane) =>
    document.querySelector(`[data-testid="workspace-pane-${expectedPane}"]`)
      ?.getAttribute('data-workspace-board-overlay') === 'true',
  name, { timeout: 10000 });
  const overlay = pane(name);
  const surface = overlay.locator('[data-testid="annotation-surface"][data-annotation-key*="::board::"]').first();
  await surface.waitFor({ state: 'visible' });
  return { overlay, surface };
}

async function closeSharedWhiteboardFrom(name, overlay) {
  await el('button-toggle-whiteboard').click();
  await page.waitForFunction((expectedPane) =>
    !document.querySelector(`[data-testid="workspace-pane-${expectedPane}"]`)
      ?.hasAttribute('data-workspace-board-overlay'),
  name, { timeout: 10000 });
}

async function setReadingFraction(name, fraction) {
  const scroller = scrollFor(name);
  for (const ratio of [fraction, Math.min(0.92, fraction + 0.12), Math.min(0.96, fraction + 0.22)]) {
    await scroller.evaluate((node, scrollFraction) => {
      node.scrollTop = Math.round((node.scrollHeight - node.clientHeight) * scrollFraction);
    }, ratio);
    await pause(700);
    const pageNumber = Number(await currentPage(name));
    if (pageNumber > 1) return;
  }
  assert.fail(`The ${name} PDF should scroll away from its first page`);
}

async function assertScrubberPlacement(name) {
  const placement = await pane(name).evaluate((paneNode) => {
    const reader = paneNode.querySelector('[data-testid="workspace-scroll"]');
    const scrubber = paneNode.querySelector('[data-testid="pdf-page-scrubber"]');
    if (!reader || !scrubber) return null;
    const rect = (node) => {
      const box = node.getBoundingClientRect();
      return { left: box.left, top: box.top, right: box.right, bottom: box.bottom };
    };
    const readerRect = rect(reader);
    const scrubberRect = rect(scrubber);
    const obstructions = Array.from(document.querySelectorAll(
      '[data-testid="button-fullscreen-toggle-pinned"], [data-testid="floating-toolbar"][data-toolbar-style="compact"], [data-testid="fullscreen-top-utility-controls"], [data-testid="fullscreen-reader-controls"], [data-testid="fullscreen-page-counter"], [data-testid="button-add-whiteboard-page-gesture"]',
    )).map(rect);
    return { axis: scrubber.getAttribute('data-axis'), readerRect, scrubberRect, obstructions };
  });
  assert.ok(placement, `${name} multi-page PDF should have a page scrubber`);
  if (placement.axis === 'vertical') {
    assert.ok(placement.scrubberRect.top >= placement.readerRect.top - 1, `${name} scrubber should begin within the PDF reader`);
    assert.ok(placement.scrubberRect.bottom <= placement.readerRect.bottom + 1, `${name} scrubber should end within the PDF reader`);
  } else {
    assert.ok(placement.scrubberRect.left >= placement.readerRect.left - 1, `${name} scrubber should begin within the PDF reader`);
    assert.ok(placement.scrubberRect.right <= placement.readerRect.right + 1, `${name} scrubber should end within the PDF reader`);
  }
  for (const obstruction of placement.obstructions) {
    const overlaps = obstruction.left < placement.scrubberRect.right
      && obstruction.right > placement.scrubberRect.left
      && obstruction.top < placement.scrubberRect.bottom
      && obstruction.bottom > placement.scrubberRect.top;
    assert.equal(overlaps, false, `${name} page scrubber should not overlap fullscreen or top toolbar controls`);
  }
}

async function ensureExpandedReaderControls() {
  const collapseState = el('fullscreen-page-controls');
  for (let attempt = 0; attempt < 3; attempt++) {
    if (await collapseState.getAttribute('data-collapse-level') === '2') return;
    await el('button-reader-controls-toggle').click();
    await page.waitForFunction(() =>
      document.querySelector('[data-testid="fullscreen-page-controls"]')?.getAttribute('data-collapse-level') !== null,
    );
  }
  assert.equal(await collapseState.getAttribute('data-collapse-level'), '2', 'Fullscreen reader controls should expand');
}

async function setCollapseLevel(containerTestId, buttonTestId, targetLevel) {
  const container = el(containerTestId);
  const button = el(buttonTestId);
  for (let attempt = 0; attempt < 4; attempt++) {
    if (await container.getAttribute('data-collapse-level') === String(targetLevel)) return;
    const before = await container.getAttribute('data-collapse-level');
    await button.click();
    await page.waitForFunction(({ id, previous }) =>
      document.querySelector(`[data-testid="${id}"]`)?.getAttribute('data-collapse-level') !== previous,
    { id: containerTestId, previous: before }, { timeout: 2000 });
  }
  assert.equal(await container.getAttribute('data-collapse-level'), String(targetLevel), `${containerTestId} should reach collapse level ${targetLevel}`);
}

async function assertCollapsedArrowsHaveNoVisibleFrame() {
  await setCollapseLevel('fullscreen-page-controls', 'button-reader-controls-toggle', 0);
  await setCollapseLevel('fullscreen-page-counter', 'button-fullscreen-page-controls-toggle', 0);
  await page.waitForTimeout(250);
  const collapsed = await page.evaluate(() => {
    const left = document.querySelector('[data-testid="fullscreen-page-controls"]');
    const right = document.querySelector('[data-testid="fullscreen-page-counter"]');
    const leftButton = left.querySelector('[data-testid="button-reader-controls-toggle"]');
    const rightButton = right.querySelector('[data-testid="button-fullscreen-page-controls-toggle"]');
    const leftIcon = leftButton.querySelector('span');
    const rightIcon = rightButton.querySelector('span');
    const bounds = (node) => {
      const box = node.getBoundingClientRect();
      return { x: box.x, y: box.y, width: box.width, height: box.height };
    };
    return {
      leftFrame: getComputedStyle(left, '::before').display,
      rightFrame: getComputedStyle(right, '::before').display,
      leftFrameBorderWidth: getComputedStyle(left, '::before').borderTopWidth,
      leftIconBackground: getComputedStyle(leftIcon).backgroundColor,
      rightIconBackground: getComputedStyle(rightIcon).backgroundColor,
      leftIconBorderWidth: getComputedStyle(leftIcon).borderTopWidth,
      rightIconBorderWidth: getComputedStyle(rightIcon).borderTopWidth,
      leftButton: bounds(leftButton),
      rightButton: bounds(rightButton),
      leftDock: bounds(left),
      rightDock: bounds(right),
    };
  });
  assert.equal(collapsed.leftFrame, 'none', 'The collapsed left dock should not show its background panel');
  assert.equal(collapsed.rightFrame, 'none', 'The collapsed right dock should not show its background panel');
  const backgroundAlpha = (color) => Number.parseFloat(
    color.match(/\/\s*([0-9.]+)\)$/)?.[1]
      ?? color.match(/,\s*([0-9.]+)\)$/)?.[1]
      ?? '1',
  );
  const leftBackgroundAlpha = backgroundAlpha(collapsed.leftIconBackground);
  const rightBackgroundAlpha = backgroundAlpha(collapsed.rightIconBackground);
  assert.equal(leftBackgroundAlpha, 0, 'The left chevron should be a bare icon');
  assert.equal(rightBackgroundAlpha, 0, 'The right chevron should be a bare icon');
  assert.equal(collapsed.leftIconBorderWidth, '0px', 'The left chevron should not have a frame');
  assert.equal(collapsed.rightIconBorderWidth, '0px', 'The right chevron should not have a frame');
  assert.ok(collapsed.leftButton.width >= 56 && collapsed.leftButton.height >= 56, 'The left arrow keeps its large touch area');
  assert.ok(collapsed.rightButton.width >= 56 && collapsed.rightButton.height >= 56, 'The right arrow keeps its large touch area');
  assert.equal(collapsed.leftButton.width, collapsed.rightButton.width, 'Both arrows should have the same width');
  assert.equal(collapsed.leftButton.height, collapsed.rightButton.height, 'Both arrows should have the same height');
  await page.screenshot({ path: '/tmp/abu-el-wafa-collapsed-dock-arrows.png' });

  await ensureExpandedReaderControls();
  await setCollapseLevel('fullscreen-page-counter', 'button-fullscreen-page-controls-toggle', 2);
  const expanded = await page.evaluate(() => {
    const left = document.querySelector('[data-testid="fullscreen-page-controls"]');
    const right = document.querySelector('[data-testid="fullscreen-page-counter"]');
    const leftButton = left.querySelector('[data-testid="button-reader-controls-toggle"]');
    const rightButton = right.querySelector('[data-testid="button-fullscreen-page-controls-toggle"]');
    const bounds = (node) => {
      const box = node.getBoundingClientRect();
      return { width: box.width, height: box.height };
    };
    return {
      leftFrame: getComputedStyle(left, '::before').display,
      leftFrameBorderWidth: getComputedStyle(left, '::before').borderTopWidth,
      leftFrameBackground: getComputedStyle(left, '::before').backgroundColor,
      rightFrame: getComputedStyle(right, '::before').display,
      leftButton: bounds(leftButton),
      rightButton: bounds(rightButton),
      leftDock: bounds(left),
      rightDock: bounds(right),
    };
  });
  assert.notEqual(expanded.leftFrame, 'none', 'The expanded left dock should show its bar');
  assert.equal(expanded.leftFrameBorderWidth, '0px', 'The expanded left bar should not have a long outlined frame');
  assert.ok(backgroundAlpha(expanded.leftFrameBackground) > 0, 'The left bar should keep its theme background behind the icons');
  assert.notEqual(expanded.rightFrame, 'none', 'The expanded right dock should show its bar');
  assert.ok(expanded.leftDock.width > collapsed.leftDock.width + 24, 'The left bar should grow when its icons expand');
  assert.ok(expanded.rightDock.width > collapsed.rightDock.width + 24, 'The right bar should grow when its tools expand');
  assert.equal(expanded.leftDock.height, expanded.rightDock.height, 'Expanded left and right bars should have matching heights');
  assert.equal(expanded.leftButton.width, collapsed.leftButton.width, 'The left touch area should stay the same size');
  assert.equal(expanded.rightButton.width, collapsed.rightButton.width, 'The right touch area should stay the same size');
  await page.screenshot({ path: '/tmp/abu-el-wafa-expanded-dock-bars.png' });
}

async function assertFullscreenControlsFollow(name) {
  await waitForActivePane(name);
  await el('fullscreen-reader-controls').waitFor();
  await page.waitForFunction(() =>
    document.querySelectorAll('[data-testid="fullscreen-reader-controls"]').length === 1
    && document.querySelectorAll('[data-testid="fullscreen-page-counter"]').length === 1,
  );
  await ensureExpandedReaderControls();
  const activeInput = el('fullscreen-reader-controls').getByTestId('input-page-number');
  await activeInput.waitFor();
  const panePage = await currentPage(name);
  const controlPage = await activeInput.inputValue();
  assert.equal(controlPage, panePage, `Fullscreen page controls should reflect the ${name} PDF (${panePage})`);
  assert.equal(await activePane(), name, `The ${name} pane should own the shared reader controls`);
}

async function enterFullscreenFrom(name) {
  await focusPane(name);
  await el('button-fullscreen-toggle-pinned').click();
  await page.waitForFunction(() => Boolean(document.fullscreenElement), null, { timeout: 10000 });
  await page.waitForFunction(() => document.querySelector('[data-testid="multi-pdf-workspace"]')?.getAttribute('data-fullscreen') === 'true');
  await page.waitForFunction(() => ['primary', 'secondary'].every((side) => {
    const node = document.querySelector(`[data-testid="workspace-pane-${side}"] [data-testid="workspace-scroll"]`);
    return node && node.getAttribute('data-view-ready') === 'true';
  }), null, { timeout: 10000 });
  assert.equal(await el('workspace-pane-primary').count(), 1, 'Fullscreen should keep the primary PDF visible');
  assert.equal(await el('workspace-pane-secondary').count(), 1, 'Fullscreen should keep the secondary PDF visible');
  await assertScrubberPlacement(name);
  await assertCollapsedArrowsHaveNoVisibleFrame();
  await assertFullscreenControlsFollow(name);
}

async function exitFullscreenFrom(name) {
  await focusPane(name);
  await el('button-fullscreen-toggle-pinned').click();
  await page.waitForFunction(() => !document.fullscreenElement, null, { timeout: 10000 });
  await page.waitForFunction(() => document.querySelector('[data-testid="multi-pdf-workspace"]')?.getAttribute('data-fullscreen') === 'false');
  await page.waitForFunction(() => ['primary', 'secondary'].every((side) =>
    document.querySelector(`[data-testid="workspace-pane-${side}"] [data-testid="workspace-scroll"]`)?.getAttribute('data-view-ready') === 'true'
  ), null, { timeout: 10000 });
}

try {
  await page.goto('http://localhost:80/', { waitUntil: 'networkidle' });
  await el('input-file').setInputFiles([
    { name: 'Fullscreen Primary.pdf', mimeType: 'application/pdf', buffer: makePdf('0.1 0.4 0.6') },
    { name: 'Fullscreen Secondary.pdf', mimeType: 'application/pdf', buffer: makePdf('0.7 0.2 0.1') },
  ]);
  await page.getByText('Fullscreen Primary', { exact: true }).first().waitFor();
  await page.getByText('Fullscreen Primary', { exact: true }).first().dblclick();
  await el('workspace-tabs').waitFor();
  await el('canvas-pdf-page-1').waitFor();

  const docs = await page.evaluate(async () => {
    const db = await import('/src/lib/db.ts');
    return db.listDocs();
  });
  const primaryDoc = docs.find((doc) => doc.title === 'Fullscreen Primary');
  const secondaryDoc = docs.find((doc) => doc.title === 'Fullscreen Secondary');
  assert.ok(primaryDoc && secondaryDoc, 'Both test PDFs should be imported');

  await el('select-workspace-mode').selectOption('split');
  await el('select-add-workspace-document').selectOption(secondaryDoc.id);
  await page.waitForFunction(() => ['primary', 'secondary'].every((side) =>
    document.querySelector(`[data-testid="workspace-pane-${side}"] [data-testid="workspace-scroll"]`)?.getAttribute('data-view-ready') === 'true'
  ), null, { timeout: 10000 });
  await page.waitForFunction(() => ['primary', 'secondary'].every((side) => {
    const node = document.querySelector(`[data-testid="workspace-pane-${side}"] [data-testid="workspace-scroll"]`);
    return node && node.scrollHeight > node.clientHeight + 1000;
  }), null, { timeout: 10000 });

  await setReadingFraction('primary', 0.44);
  await setReadingFraction('secondary', 0.82);
  await pause(700);
  const initialPages = {
    primary: await currentPage('primary'),
    secondary: await currentPage('secondary'),
  };
  assert.ok(initialPages.primary && initialPages.secondary, 'Both PDFs should have a current page before fullscreen');
  await assertScrubberPlacement('primary');
  await assertScrubberPlacement('secondary');
  const initialScroll = await page.evaluate(() => Object.fromEntries(['primary', 'secondary'].map((side) => {
    const node = document.querySelector(`[data-testid="workspace-pane-${side}"] [data-testid="workspace-scroll"]`);
    return [side, { top: node.scrollTop, height: node.scrollHeight, clientHeight: node.clientHeight }];
  })));
  assert.notEqual(initialPages.primary, initialPages.secondary, `The test PDFs should start at distinct pages: ${JSON.stringify({ initialPages, initialScroll })}`);
  assert.ok(initialScroll.primary.top > 200 && initialScroll.secondary.top > initialScroll.primary.top, `Set independent reading positions: ${JSON.stringify(initialScroll)}`);
  const initialViews = await page.evaluate((ids) => Object.fromEntries(Object.entries(ids).map(([side, id]) =>
    [side, JSON.parse(localStorage.getItem(`aew:view:${id}`) || 'null')]
  )), { primary: primaryDoc.id, secondary: secondaryDoc.id });

  // Enter from the primary pane; while fullscreen, focus the other pane and verify
  // the shared bottom controls now report that document's current page.
  await enterFullscreenFrom('primary');
  await focusPane('secondary');
  await assertFullscreenControlsFollow('secondary');
  await exitFullscreenFrom('secondary');

  // Repeat the entry from the secondary side and switch back while fullscreen.
  await enterFullscreenFrom('secondary');
  await focusPane('primary');
  await assertFullscreenControlsFollow('primary');
  await exitFullscreenFrom('primary');

  await pause(700);
  const restoredScroll = await page.evaluate(() => Object.fromEntries(['primary', 'secondary'].map((side) => {
    const node = document.querySelector(`[data-testid="workspace-pane-${side}"] [data-testid="workspace-scroll"]`);
    return [side, { top: node.scrollTop, height: node.scrollHeight, clientHeight: node.clientHeight }];
  })));
  const restoredViews = await page.evaluate((ids) => Object.fromEntries(Object.entries(ids).map(([side, id]) =>
    [side, JSON.parse(localStorage.getItem(`aew:view:${id}`) || 'null')]
  )), { primary: primaryDoc.id, secondary: secondaryDoc.id });
  const restoredPages = {
    primary: await currentPage('primary'),
    secondary: await currentPage('secondary'),
  };
  for (const side of ['primary', 'secondary']) {
    assert.ok(
      restoredPages[side] === initialPages[side],
      `Exiting fullscreen should restore the ${side} PDF reading page: ${JSON.stringify({ initialPages, initialViews, restoredPages, restoredScroll, restoredViews })}`,
    );
    assert.equal(
      restoredViews[side]?.zoom,
      initialViews[side]?.zoom,
      `Exiting fullscreen should restore the ${side} PDF zoom`,
    );
    assert.equal(
      restoredViews[side]?.anchorPage,
      initialViews[side]?.anchorPage,
      `Exiting fullscreen should restore the ${side} PDF anchor page`,
    );
    assert.ok(
      Math.abs((restoredViews[side]?.anchorOffset ?? 0) - (initialViews[side]?.anchorOffset ?? 0)) < 0.02,
      `Exiting fullscreen should restore the ${side} PDF position within its page: ${JSON.stringify({
        initial: initialViews[side],
        restored: restoredViews[side],
        initialScroll: initialScroll[side],
        restoredScroll: restoredScroll[side],
      })}`,
    );
    assert.ok(
      Math.abs(restoredScroll[side].top - initialScroll[side].top) <= 5,
      `Exiting fullscreen should restore the ${side} PDF scroll offset`,
    );
  }

  // A shared whiteboard belongs to the open document pair, not either PDF.
  for (const side of ['primary', 'secondary']) {
    await scrollFor(side).evaluate((node) => { node.scrollTop = 0; node.scrollLeft = 0; });
  }
  await page.waitForFunction(() => ['primary', 'secondary'].every((side) =>
    document.querySelector(`[data-testid="workspace-pane-${side}"] [data-current-page="true"]`)?.getAttribute('data-page') === '1'
  ), null, { timeout: 10000 });
  const pdfAnnotationKeys = {
    primary: annotationKey(primaryDoc.id, 'page'),
    secondary: annotationKey(secondaryDoc.id, 'page'),
  };
  for (const side of ['primary', 'secondary']) {
    const pdfSurface = pane(side).getByTestId('page-slot-1').getByTestId('annotation-surface');
    await preparePenForPane(side, pdfSurface);
    await drawStroke(pdfSurface, 120, 140);
    await waitForAnnotationCount(pdfAnnotationKeys[side], 1);
  }
  const originalPdfAnnotations = {
    primary: await readAnnotations(pdfAnnotationKeys.primary),
    secondary: await readAnnotations(pdfAnnotationKeys.secondary),
  };
  const pdfPagesBeforeBoard = {
    primary: await currentPage('primary'),
    secondary: await currentPage('secondary'),
  };
  assert.deepEqual(pdfPagesBeforeBoard, { primary: '1', secondary: '1' });
  const expectedSharedBoardId = `workspace-whiteboard:${[primaryDoc.id, secondaryDoc.id].sort().map(encodeURIComponent).join(':')}`;
  const expectedSharedBoardKey = annotationKey(expectedSharedBoardId, 'board');

  const primaryBoard = await openSharedWhiteboardFrom('primary');
  const initialBoardKey = await primaryBoard.surface.getAttribute('data-annotation-key');
  assert.equal(initialBoardKey, expectedSharedBoardKey, 'The board opened from the primary pane should use the sorted document-pair scope');
  await preparePenForPane('primary', primaryBoard.surface);
  await drawStroke(primaryBoard.surface, 150, 160);
  await waitForAnnotationCount(expectedSharedBoardKey, 1);
  const boardAnnotationsBeforeSwap = await readAnnotations(expectedSharedBoardKey);
  assert.equal(boardAnnotationsBeforeSwap.length, 1, 'Drawing on the shared board should save exactly one board annotation');
  await closeSharedWhiteboardFrom('primary', primaryBoard.overlay);
  assert.deepEqual(await readAnnotations(pdfAnnotationKeys.primary), originalPdfAnnotations.primary,
    'Drawing on the shared board must not change the primary PDF annotations');
  assert.deepEqual(await readAnnotations(pdfAnnotationKeys.secondary), originalPdfAnnotations.secondary,
    'Drawing on the shared board must not change the secondary PDF annotations');
  assert.deepEqual({
    primary: await currentPage('primary'),
    secondary: await currentPage('secondary'),
  }, pdfPagesBeforeBoard, 'Opening the board must not change either PDF page');

  const secondaryBoard = await openSharedWhiteboardFrom('secondary');
  assert.equal(await secondaryBoard.surface.getAttribute('data-annotation-key'), initialBoardKey,
    'Opening the board from the secondary pane should show the same shared board');
  assert.deepEqual(await readAnnotations(expectedSharedBoardKey), boardAnnotationsBeforeSwap,
    'The board opened from either pane should show the same saved marks');
  await closeSharedWhiteboardFrom('secondary', secondaryBoard.overlay);

  await el('button-swap-panes').click();
  await waitForPanesReady();
  assert.equal(await pane('primary').getByTestId('text-doc-title').textContent(), 'Fullscreen Secondary');
  assert.equal(await pane('secondary').getByTestId('text-doc-title').textContent(), 'Fullscreen Primary');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelector('[data-testid="multi-pdf-workspace"]')?.getAttribute('data-workspace-mode') === 'split');
  await waitForPanesReady();
  const reloadedPrimaryBoard = await openSharedWhiteboardFrom('primary');
  assert.equal(await reloadedPrimaryBoard.surface.getAttribute('data-annotation-key'), initialBoardKey,
    'Reopening the swapped workspace should retain the same shared-board key');
  assert.deepEqual(await readAnnotations(expectedSharedBoardKey), boardAnnotationsBeforeSwap,
    'The shared-board annotation should survive swapping documents and reloading the split layout');
  await closeSharedWhiteboardFrom('primary', reloadedPrimaryBoard.overlay);
  const reloadedSecondaryBoard = await openSharedWhiteboardFrom('secondary');
  assert.equal(await reloadedSecondaryBoard.surface.getAttribute('data-annotation-key'), initialBoardKey,
    'The shared board should remain available from the other PDF after reopening the workspace');
  assert.deepEqual(await readAnnotations(expectedSharedBoardKey), boardAnnotationsBeforeSwap);
  await closeSharedWhiteboardFrom('secondary', reloadedSecondaryBoard.overlay);

  assert.deepEqual(await readAnnotations(pdfAnnotationKeys.primary), originalPdfAnnotations.primary,
    'The primary PDF annotations should remain unchanged after swapping and reopening the workspace');
  assert.deepEqual(await readAnnotations(pdfAnnotationKeys.secondary), originalPdfAnnotations.secondary,
    'The secondary PDF annotations should remain unchanged after swapping and reopening the workspace');
  assert.deepEqual({
    primary: await currentPage('primary'),
    secondary: await currentPage('secondary'),
  }, { primary: pdfPagesBeforeBoard.secondary, secondary: pdfPagesBeforeBoard.primary },
  'Swapping and reopening the layout should preserve the PDFs without moving their page annotations');

  assert.deepEqual(errors, [], 'Split fullscreen should not produce browser errors');
  console.log('PASS split PDFs restore their positions; shared-board marks stay pair-scoped through pane access, swaps, and reloads');
} finally {
  await context.close();
  await browser.close();
}
