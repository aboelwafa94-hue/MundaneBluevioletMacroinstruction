import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const PAGE_COUNT = 120;
const PRESETS = ['slow', 'normal', 'fast', 'turbo'];
const APP_URL = process.env.LONG_PDF_TEST_URL || 'http://localhost:22088/';
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || '/repl/tools/bin/chromium',
  headless: true,
  args: ['--no-sandbox'],
});
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await context.newPage();
const byTestId = (id) => page.getByTestId(id);
const waitForReader = async () => {
  await page.waitForFunction(() => document.querySelector('[data-testid="workspace-scroll"]')?.getAttribute('data-view-ready') === 'true');
};

function makeLongPdf(pageCount) {
  const objects = new Array(3 + pageCount * 2);
  const pageRefs = Array.from({ length: pageCount }, (_, index) => `${4 + index * 2} 0 R`).join(' ');
  objects[0] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[1] = `<< /Type /Pages /Kids [${pageRefs}] /Count ${pageCount} >>`;
  objects[2] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';

  for (let index = 0; index < pageCount; index++) {
    const pageObject = 4 + index * 2;
    const contentObject = pageObject + 1;
    const label = String(index + 1).padStart(3, '0');
    const content = [
      'BT /F1 30 Tf 48 770 Td (Long PDF regression page ' + label + ') Tj ET',
      '0.1 0.1 0.1 rg 48 720 480 18 re f',
      '0.1 0.4 0.5 RG 2 w 48 48 499 746 re S',
    ].join('\n');
    objects[pageObject - 1] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentObject} 0 R >>`;
    objects[contentObject - 1] = `<< /Length ${Buffer.byteLength(content, 'ascii')} >>\nstream\n${content}\nendstream`;
  }

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf, 'ascii'));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'ascii');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(pdf, 'ascii');
}

async function waitForScrollToSettle() {
  await page.evaluate(() => new Promise((resolve, reject) => {
    const reader = document.querySelector('[data-testid="workspace-scroll"]');
    if (!reader) return reject(new Error('Workspace scroll area is missing'));
    let previous = reader.scrollTop;
    let stableFrames = 0;
    const startedAt = performance.now();
    const tick = () => {
      const current = reader.scrollTop;
      stableFrames = Math.abs(current - previous) < 0.5 ? stableFrames + 1 : 0;
      previous = current;
      if (stableFrames >= 5) return resolve();
      if (performance.now() - startedAt > 7000) return reject(new Error('Workspace scrolling did not settle within 7 seconds'));
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }));
}

async function visibleRenderedPages() {
  return page.evaluate(() => {
    const reader = document.querySelector('[data-testid="workspace-scroll"]');
    if (!reader) return [];
    const readerBounds = reader.getBoundingClientRect();
    return [...reader.querySelectorAll('[data-testid^="page-slot-"]')].flatMap((slot) => {
      const bounds = slot.getBoundingClientRect();
      if (bounds.bottom <= readerBounds.top || bounds.top >= readerBounds.bottom
        || bounds.right <= readerBounds.left || bounds.left >= readerBounds.right) return [];
      const canvas = slot.querySelector('canvas[data-testid^="canvas-pdf-page-"]');
      if (!canvas || canvas.width < 1 || canvas.height < 1) return [];
      const pixels = canvas.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height).data;
      if (!pixels) return [];
      let darkSamples = 0;
      const step = 12 * 4;
      for (let pixel = 0; pixel < pixels.length; pixel += step) {
        if (pixels[pixel + 3] > 0 && pixels[pixel] < 150 && pixels[pixel + 1] < 150 && pixels[pixel + 2] < 150) darkSamples++;
      }
      return darkSamples > 10 ? [Number(slot.getAttribute('data-testid')?.replace('page-slot-', ''))] : [];
    });
  });
}

async function waitForVisibleRenderedPage() {
  await page.waitForFunction(async () => {
    const reader = document.querySelector('[data-testid="workspace-scroll"]');
    if (!reader) return false;
    const bounds = reader.getBoundingClientRect();
    for (const slot of reader.querySelectorAll('[data-testid^="page-slot-"]')) {
      const slotBounds = slot.getBoundingClientRect();
      if (slotBounds.bottom <= bounds.top || slotBounds.top >= bounds.bottom
        || slotBounds.right <= bounds.left || slotBounds.left >= bounds.right) continue;
      const canvas = slot.querySelector('canvas[data-testid^="canvas-pdf-page-"]');
      if (!canvas || canvas.width < 1 || canvas.height < 1) continue;
      const pixels = canvas.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height).data;
      if (!pixels) continue;
      let darkSamples = 0;
      for (let pixel = 0; pixel < pixels.length; pixel += 48) {
        if (pixels[pixel + 3] > 0 && pixels[pixel] < 150 && pixels[pixel + 1] < 150 && pixels[pixel + 2] < 150) darkSamples++;
        if (darkSamples > 10) return true;
      }
    }
    return false;
  }, undefined, { timeout: 20000 });
}

try {
  await page.addInitScript(() => {
    localStorage.setItem('aew:scroll-settings', JSON.stringify({
      preset: 'normal', sensitivity: 115, smooth: true, acceleration: true,
    }));
  });
  await page.goto(APP_URL, { waitUntil: 'networkidle' });
  await byTestId('input-file').setInputFiles({
    name: 'Long PDF rendering regression.pdf',
    mimeType: 'application/pdf',
    buffer: makeLongPdf(PAGE_COUNT),
  });
  await page.getByText('Long PDF rendering regression', { exact: true }).first().dblclick();
  await page.waitForURL(/\/document\//);
  await waitForReader();
  await byTestId('canvas-pdf-page-1').waitFor();
  await waitForVisibleRenderedPage();
  const mainToolbar = byTestId('main-document-toolbar');
  const pageCount = mainToolbar.getByTestId('text-page-count');
  const pageInput = mainToolbar.getByTestId('input-page-number');
  assert.match(await pageCount.textContent(), new RegExp(`/\\s*${PAGE_COUNT}\\b`), 'The imported local fixture has 120 pages');

  await mainToolbar.getByTestId('button-quick-control-center').click();
  const presetPicker = byTestId('quick-scroll-preset');
  const results = [];
  const reader = byTestId('workspace-scroll');

  for (const preset of PRESETS) {
    await presetPicker.selectOption(preset);
    assert.equal(await presetPicker.inputValue(), preset, `The ${preset} preset is active`);
    await page.waitForFunction((value) => JSON.parse(localStorage.getItem('aew:scroll-settings') ?? '{}').preset === value, preset);

    const forwardStarted = performance.now();
    const bounds = await reader.boundingBox();
    assert.ok(bounds, 'The single-pane PDF scroll area is visible');
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    await page.mouse.wheel(0, 1800);
    await waitForScrollToSettle();
    await waitForVisibleRenderedPage();
    const forwardPage = Number(await pageInput.inputValue());
    assert.ok(forwardPage > 1, `${preset}: forward scrolling advances beyond page 1 (currently ${forwardPage})`);
    const forwardRenderedPages = await visibleRenderedPages();
    assert.ok(forwardRenderedPages.length > 0, `${preset}: at least one visible page has rendered ink`);
    const forwardMs = performance.now() - forwardStarted;

    const backwardStarted = performance.now();
    await page.mouse.wheel(0, -1800);
    await waitForScrollToSettle();
    await waitForVisibleRenderedPage();
    const backwardPage = Number(await pageInput.inputValue());
    assert.ok(backwardPage < forwardPage, `${preset}: backward scrolling returns toward earlier pages (${forwardPage} → ${backwardPage})`);
    const backwardRenderedPages = await visibleRenderedPages();
    assert.ok(backwardRenderedPages.length > 0, `${preset}: a visible page remains rendered after backward navigation`);
    const backwardMs = performance.now() - backwardStarted;

    results.push({ preset, forwardPage, backwardPage, forwardMs: Math.round(forwardMs), backwardMs: Math.round(backwardMs) });
  }

  assert.equal(await page.locator('[data-testid="text-render-error"]').count(), 0, 'No PDF render error is shown');
  console.log(`PASS: ${PAGE_COUNT}-page local PDF rendered and navigated in one workspace pane.`);
  console.log('Browser smoke timings only (milliseconds; not target-Windows hardware measurements):');
  console.table(results);
} finally {
  await browser.close();
}
