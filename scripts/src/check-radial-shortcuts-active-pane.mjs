import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const browser = await chromium.launch({
  executablePath: '/repl/tools/bin/chromium',
  headless: true,
  args: ['--no-sandbox'],
});
const context = await browser.newContext({ viewport: { width: 1200, height: 760 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
const el = (id) => page.getByTestId(id);
const pause = (ms = 250) => page.waitForTimeout(ms);
const pane = (name) => el(`workspace-pane-${name}`);
const scrollFor = (name) => pane(name).getByTestId('workspace-scroll');
const currentPage = async (name) => scrollFor(name)
  .locator('[data-current-page="true"]')
  .first()
  .getAttribute('data-page');

function makePdf(color) {
  const pages = [];
  for (let index = 0; index < 4; index++) {
    const pageObject = 3 + index * 2;
    const contentObject = pageObject + 1;
    const content = `${color} RG 5 w 35 35 525 772 re S\n`;
    pages.push({
      pageObject,
      page: `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << >> /Contents ${contentObject} 0 R >>`,
      stream: `<< /Length ${content.length} >>\nstream\n${content}endstream`,
    });
  }

  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${pages.map(({ pageObject }) => `${pageObject} 0 R`).join(' ')}] /Count ${pages.length} >>`,
    ...pages.flatMap(({ page, stream }) => [page, stream]),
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

const activePane = () => page.evaluate(() => JSON.parse(localStorage.getItem('aew:multi-workspace') || '{}').activePane);
const waitForActivePane = async (expected) => {
  await page.waitForFunction((name) =>
    JSON.parse(localStorage.getItem('aew:multi-workspace') || '{}').activePane === name,
  expected, { timeout: 10000 });
};
const focusPane = async (name) => {
  if (await activePane() === name) return;
  const bounds = await pane(name).boundingBox();
  assert.ok(bounds, `${name} pane should be visible`);
  await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height * 0.45);
  await waitForActivePane(name);
};
const openRadial = async () => {
  if (await el('button-radial-close').isVisible().catch(() => false)) return;
  const open = el('button-radial-open');
  assert.ok(await open.isVisible().catch(() => false), 'The active pane radial launcher should be visible');
  await open.click();
  await el('floating-toolbar').waitFor({ state: 'visible' });
  await el('button-radial-close').waitFor({ state: 'visible' });
};
const closeRadial = async () => {
  const close = el('button-radial-close');
  if (await close.isVisible().catch(() => false)) await close.click();
};
const findRadialAction = async (testId) => {
  await openRadial();
  let scrolled = false;
  for (let attempt = 0; attempt < 16; attempt++) {
    const target = el(testId);
    if (await target.isVisible().catch(() => false)) {
      if (scrolled) await pause(550);
      return target;
    }
    const mateArc = el('radial-mate-tool-half');
    if (await mateArc.isVisible().catch(() => false)) {
      const bounds = await mateArc.boundingBox();
      assert.ok(bounds, 'The radial tool arc should be positioned before scrolling its tools');
      const side = await mateArc.getAttribute('data-radial-tool-side');
      const startX = bounds.x + bounds.width * (side === 'left' ? 0.28 : 0.72);
      const y = bounds.y + bounds.height / 2;
      await page.mouse.move(startX, y);
      await page.mouse.down();
      await page.mouse.move(startX - 180, y, { steps: 5 });
      await page.mouse.up();
      await pause(180);
      scrolled = true;
      continue;
    }
    const next = el('radial-page-next');
    if (!(await next.isVisible().catch(() => false)) || await next.isDisabled()) break;
    await next.click();
  }
  assert.fail(`Radial action ${testId} should be available in the radial pages`);
};
const clickRadialAction = async (name, testId, closeMenu = true) => {
  await focusPane(name);
  const action = await findRadialAction(testId);
  await action.click();
  await pause();
  if (closeMenu) await closeRadial();
  assert.equal(await activePane(), name, `${testId} should stay attached to the active ${name} pane`);
};
const readAnnotationCount = async (key) => page.evaluate(async (annotationKey) => {
  const db = await import('/src/lib/db.ts');
  return (await db.getAnnotations(annotationKey)).length;
}, key);
const waitForStableAnnotationChange = async (key, previousCount, direction) => {
  const deadline = Date.now() + 10000;
  await pause(650);
  while (Date.now() < deadline) {
    const first = await readAnnotationCount(key);
    await pause(200);
    const second = await readAnnotationCount(key);
    if (first === second && (direction === 'increase' ? second > previousCount : second < previousCount)) return second;
  }
  assert.fail(`Annotation count for ${key} should stably ${direction} from ${previousCount}`);
};
const annotationKey = (docId, pageNumber) => `${docId}::page::${pageNumber}`;

async function drawOneStroke(name) {
  await focusPane(name);
  const key = annotationKey(name === 'primary' ? docIds.primary : docIds.secondary, 1);
  const countBefore = await readAnnotationCount(key);
  const reader = scrollFor(name);
  const inputMode = await reader.getAttribute('data-input-mode');
  if (inputMode !== 'write') {
    const toggle = pane(name).getByTestId('button-pen-scroll-write-toggle');
    if (await toggle.isVisible().catch(() => false)) await toggle.click();
    else await page.keyboard.press('v');
  }
  const surface = pane(name).locator('[data-testid="page-slot-1"] [data-testid="annotation-surface"]').first();
  if (await surface.getAttribute('data-tool') !== 'pen') {
    const pen = await findRadialAction('radial-tool-pen');
    await pen.click();
    await closeRadial();
  }
  await page.waitForFunction((paneName) => {
    const host = document.querySelector(`[data-testid="workspace-pane-${paneName}"]`);
    const surfaceNode = host?.querySelector('[data-testid="page-slot-1"] [data-testid="annotation-surface"]');
    return surfaceNode?.getAttribute('data-tool') === 'pen'
      && surfaceNode.getAttribute('data-interactive') === 'true';
  }, name, { timeout: 10000 });
  const bounds = await surface.boundingBox();
  assert.ok(bounds && bounds.width > 200 && bounds.height > 200, `${name} PDF annotation layer should be drawable`);
  await page.mouse.move(bounds.x + 160, bounds.y + 170);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 195, bounds.y + 185);
  await page.mouse.move(bounds.x + 240, bounds.y + 205);
  await page.mouse.up();
  const countAfter = await waitForStableAnnotationChange(key, countBefore, 'increase');
  if (await reader.getAttribute('data-input-mode') === 'write') {
    const toggle = pane(name).getByTestId('button-pen-scroll-write-toggle');
    if (await toggle.isVisible().catch(() => false)) await toggle.click();
    else await page.keyboard.press('v');
    await page.waitForFunction((paneName) =>
      document.querySelector(`[data-testid="workspace-pane-${paneName}"] [data-testid="workspace-scroll"]`)
        ?.getAttribute('data-input-mode') === 'scroll',
    name, { timeout: 10000 });
  }
  return countAfter;
}

let docIds;
try {
  await page.goto('http://localhost:80/', { waitUntil: 'networkidle' });
  await el('input-file').setInputFiles([
    { name: 'Radial Primary.pdf', mimeType: 'application/pdf', buffer: makePdf('0.1 0.4 0.6') },
    { name: 'Radial Secondary.pdf', mimeType: 'application/pdf', buffer: makePdf('0.7 0.2 0.1') },
  ]);
  await page.getByText('Radial Primary', { exact: true }).first().waitFor();
  await page.getByText('Radial Primary', { exact: true }).first().dblclick();
  await el('workspace-tabs').waitFor();
  const docs = await page.evaluate(async () => {
    const db = await import('/src/lib/db.ts');
    return db.listDocs();
  });
  docIds = {
    primary: docs.find((doc) => doc.title === 'Radial Primary')?.id,
    secondary: docs.find((doc) => doc.title === 'Radial Secondary')?.id,
  };
  assert.ok(docIds.primary && docIds.secondary, 'Both synthetic PDFs should exist in the isolated browser context');
  await el('select-workspace-mode').selectOption('split');
  await el('select-add-workspace-document').selectOption(docIds.secondary);
  await page.waitForFunction(() => ['primary', 'secondary'].every((side) =>
    document.querySelector(`[data-testid="workspace-pane-${side}"] [data-testid="workspace-scroll"]`)
      ?.getAttribute('data-view-ready') === 'true'
  ), null, { timeout: 10000 });

  for (const orientation of ['vertical', 'horizontal']) {
    await el('select-split-orientation').selectOption(orientation);
    await page.waitForFunction((expected) =>
      JSON.parse(localStorage.getItem('aew:multi-workspace') || '{}').orientation === expected,
    orientation, { timeout: 10000 });
    await page.waitForFunction(() => ['primary', 'secondary'].every((side) =>
      document.querySelector(`[data-testid="workspace-pane-${side}"] [data-testid="workspace-scroll"]`)
        ?.getAttribute('data-view-ready') === 'true'
    ), null, { timeout: 10000 });
    for (const name of ['primary', 'secondary']) {
      await scrollFor(name).evaluate((node) => { node.scrollTop = 0; });
    }
    await pause(500);
    assert.deepEqual([await currentPage('primary'), await currentPage('secondary')], ['1', '1']);

    for (const name of ['primary', 'secondary']) {
      const peer = name === 'primary' ? 'secondary' : 'primary';
      const pagesBefore = { primary: await currentPage('primary'), secondary: await currentPage('secondary') };
      await clickRadialAction(name, 'radial-tool-teacher-tools', false);
      await el('teacher-tools-menu').waitFor({ state: 'visible' });
      assert.equal(await el('teacher-tools-menu').count(), 1, 'Teacher tools should open once from the selected pane');
      assert.deepEqual({ primary: await currentPage('primary'), secondary: await currentPage('secondary') }, pagesBefore,
        'Opening teacher tools must not navigate either PDF');
      await el('teacher-tools-outside-close').click();
      await el('teacher-tools-menu').waitFor({ state: 'detached' });
      await closeRadial();

      await clickRadialAction(name, 'radial-tool-calculator');
      await el('calculator').waitFor({ state: 'visible' });
      assert.deepEqual({ primary: await currentPage('primary'), secondary: await currentPage('secondary') }, pagesBefore,
        'Opening the shared calculator must not navigate either PDF');
      assert.equal(await activePane(), name, 'Calculator shortcut should preserve the pane that invoked it');
      await el('button-calc-close').click();
      await el('calculator').waitFor({ state: 'hidden' });

      await clickRadialAction(name, 'radial-tool-whiteboard');
      await page.waitForFunction((side) =>
        document.querySelector(`[data-testid="workspace-pane-${side}"]`)
          ?.getAttribute('data-workspace-board-overlay') === 'true',
      name, { timeout: 10000 });
      assert.equal(await pane(peer).evaluate((node) => node.hasAttribute('data-workspace-board-overlay')), false,
        `The whiteboard shortcut from ${name} should attach to that pane, not ${peer}`);
      assert.deepEqual({ primary: await currentPage('primary'), secondary: await currentPage('secondary') }, pagesBefore,
        'Opening the shared whiteboard must preserve both PDF reading positions');
      await clickRadialAction(name, 'radial-tool-whiteboard');
      await page.waitForFunction((side) =>
        !document.querySelector(`[data-testid="workspace-pane-${side}"]`)
          ?.hasAttribute('data-workspace-board-overlay'),
      name, { timeout: 10000 });
    }

    // Navigation shortcuts must change only the pane that owns the radial toolbar.
    await clickRadialAction('primary', 'radial-next-pdf-page');
    await page.waitForFunction(() =>
      document.querySelector('[data-testid="workspace-pane-primary"] [data-testid="workspace-scroll"] [data-current-page="true"]')
        ?.getAttribute('data-page') === '2'
      && document.querySelector('[data-testid="workspace-pane-secondary"] [data-testid="workspace-scroll"] [data-current-page="true"]')
        ?.getAttribute('data-page') === '1',
    null, { timeout: 10000 });
    await clickRadialAction('secondary', 'radial-next-pdf-page');
    await page.waitForFunction(() =>
      document.querySelector('[data-testid="workspace-pane-secondary"] [data-testid="workspace-scroll"] [data-current-page="true"]')
        ?.getAttribute('data-page') === '2',
    null, { timeout: 10000 });
    await clickRadialAction('secondary', 'radial-previous-pdf-page');
    await page.waitForFunction(() =>
      document.querySelector('[data-testid="workspace-pane-secondary"] [data-testid="workspace-scroll"] [data-current-page="true"]')
        ?.getAttribute('data-page') === '1'
      && document.querySelector('[data-testid="workspace-pane-primary"] [data-testid="workspace-scroll"] [data-current-page="true"]')
        ?.getAttribute('data-page') === '2',
    null, { timeout: 10000 });
    await clickRadialAction('primary', 'radial-previous-pdf-page');
    await page.waitForFunction(() => ['primary', 'secondary'].every((side) =>
      document.querySelector(`[data-testid="workspace-pane-${side}"] [data-testid="workspace-scroll"] [data-current-page="true"]`)
        ?.getAttribute('data-page') === '1'
    ), null, { timeout: 10000 });

    const primaryKey = annotationKey(docIds.primary, 1);
    const secondaryKey = annotationKey(docIds.secondary, 1);
    const beforeDrawCounts = [await readAnnotationCount(primaryKey), await readAnnotationCount(secondaryKey)];
    const primaryAfterDraw = await drawOneStroke('primary');
    assert.equal(await readAnnotationCount(secondaryKey), beforeDrawCounts[1],
      'Drawing in primary must not add marks to secondary');
    const secondaryAfterDraw = await drawOneStroke('secondary');
    assert.equal(await readAnnotationCount(primaryKey), primaryAfterDraw,
      'Drawing in secondary must not add marks to primary');
    assert.ok(primaryAfterDraw > beforeDrawCounts[0] && secondaryAfterDraw > beforeDrawCounts[1],
      'Each pane should accept its own annotation');
    await clickRadialAction('primary', 'radial-tool-undo');
    const primaryAfterUndo = await waitForStableAnnotationChange(primaryKey, primaryAfterDraw, 'decrease');
    assert.equal(await readAnnotationCount(secondaryKey), secondaryAfterDraw, 'Undo in primary must preserve secondary annotations');
    await clickRadialAction('secondary', 'radial-tool-undo');
    const secondaryAfterUndo = await waitForStableAnnotationChange(secondaryKey, secondaryAfterDraw, 'decrease');
    assert.equal(await readAnnotationCount(primaryKey), primaryAfterUndo, 'Undo in secondary must preserve primary annotations');
  }

  assert.deepEqual(errors, [], 'The workspace should not produce browser errors during radial shortcut checks');
  console.log('PASS radial shortcuts target the active pane in side-by-side and top/bottom layouts');
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await context.close();
  await browser.close();
}
