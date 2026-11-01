import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ executablePath: '/repl/tools/bin/chromium', headless: true, args: ['--no-sandbox'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const el = (id) => page.getByTestId(id);
const errors = [];
let ids = [];
page.on('pageerror', (e) => errors.push(e.message));
try {
  await page.goto('http://localhost:80/', { waitUntil: 'networkidle' });
  ids = await page.evaluate(async () => {
    const db = await import('/src/lib/db.ts');
    const make = (title, openedAt) => ({
      id: crypto.randomUUID(), kind: 'note', title, pageCount: 3,
      createdAt: Date.now(), updatedAt: Date.now(), openedAt, favorite: false,
      folderId: null, size: 0, thumbnail: null, lastPage: 1, paper: 'plain',
    });
    const a = make('Sidebar First', Date.now() - 1000);
    const b = make('Sidebar Second', Date.now());
    await Promise.all([db.createDoc(a), db.createDoc(b)]);
    return [a.id, b.id];
  });
  await page.goto(`http://localhost:80/document/${ids[0]}`, { waitUntil: 'networkidle' });
  await el('floating-toolbar').waitFor();

  await el('button-open-toolbar-settings').click();
  await el('toolbar-style-compact').click();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('[data-toolbar-style="compact"]').count(), 1);
  assert.equal(await el('quick-color-13213a').isVisible(), true);
  assert.equal(await el('quick-width-3').isVisible(), true);
  assert.equal(await el('button-color').isVisible(), false);
  assert.equal(await el('button-toolbar-pen-settings').isVisible(), false, 'TACT pen settings should stay hidden in the compact toolbar layout');
  const rowSpread = await page.locator('[data-toolbar-style="compact"] button').evaluateAll((buttons) => {
    const visible = buttons.map((b) => b.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
    return visible.length ? Math.max(...visible.map((r) => r.top)) - Math.min(...visible.map((r) => r.top)) : Infinity;
  });
  assert.ok(rowSpread < 10, `Compact controls should fit in one row (vertical spread: ${rowSpread}px)`);
  await el('quick-color-13213a').click();
  await el('quick-width-3').click();
  assert.equal(await el('quick-width-3').getAttribute('aria-pressed'), 'true');
  await page.screenshot({ path: '/tmp/abu-el-wafa-toolbar-compact.png' });
  await page.reload({ waitUntil: 'networkidle' });
  await el('floating-toolbar').waitFor();
  assert.equal(await page.locator('[data-toolbar-style="compact"]').count(), 1, 'Toolbar choice should persist');
  await el('button-open-toolbar-settings').click();
  assert.equal(await el('button-settings-pen').isVisible(), true, 'TACT pen settings should be available in settings');
  await el('button-settings-pen').click();
  await el('pen-settings-dialog').waitFor();
  assert.equal(await el('pen-settings-dialog').isVisible(), true);
  await el('button-close-pen-settings').click();
  await el('button-open-toolbar-settings').click();
  await el('toolbar-kind-radial').click();
  await el('toolbar-theme-light').click();
  await el('toolbar-animation-slow').click();
  await el('toolbar-style-classic').click();
  await page.waitForFunction(() => {
    const state = JSON.parse(localStorage.getItem('aew:toolbar-presentation') || '{}');
    return state.theme === 'light' && state.animationSpeed === 'slow';
  });
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('[data-toolbar-style="classic"]').count(), 1);
  assert.equal(await page.locator('[data-toolbar-theme="light"]').count(), 1, 'Radial appearance preference should apply to the selected layout');
  await el('button-radial-open').click();
  assert.match(await page.locator('.radial-classic').evaluate((node) => getComputedStyle(node).backgroundImage), /conic-gradient/);
  const fullRingStyle = await page.locator('.radial-classic').evaluate((node) => getComputedStyle(node).maskImage || getComputedStyle(node).webkitMaskImage);
  assert.match(fullRingStyle, /radial-gradient/);
  const activeToolsBeforeOptions = await page.locator('[data-testid^="radial-tool-"][aria-pressed]').evaluateAll((nodes) =>
    nodes.map((node) => [node.getAttribute('data-testid'), node.getAttribute('aria-pressed')]));
  const radialButtons = await page.locator('[data-radial-entry] > button[data-testid^="radial-tool-"]').evaluateAll((nodes) =>
    nodes.map((node) => {
      const box = node.getBoundingClientRect();
      return { width: box.width, height: box.height, cx: box.left + box.width / 2, cy: box.top + box.height / 2 };
    }));
  assert.ok(radialButtons.length >= 5, 'The main radial ring should expose its annotation tools');
  assert.ok(radialButtons.every((button) => Math.abs(button.width - radialButtons[0].width) < 1 && Math.abs(button.height - radialButtons[0].height) < 1),
    'Radial icon hit areas should use consistent dimensions');
  const radialCenter = {
    x: radialButtons.reduce((sum, { cx }) => sum + cx, 0) / radialButtons.length,
    y: radialButtons.reduce((sum, { cy }) => sum + cy, 0) / radialButtons.length,
  };
  const radialRadii = radialButtons.map(({ cx, cy }) =>
    Math.hypot(cx - radialCenter.x, cy - radialCenter.y));
  assert.ok(Math.max(...radialRadii) - Math.min(...radialRadii) < 2, 'Radial icons should stay evenly spaced on a common orbit');
  await el('radial-options-pen').click();
  const paletteLayout = await el('pen-color-13213a').evaluate((node) => {
    const style = getComputedStyle(node.parentElement);
    return { display: style.display, flexWrap: style.flexWrap };
  });
  assert.deepEqual(paletteLayout, { display: 'flex', flexWrap: 'wrap' }, 'Pen colors should wrap cleanly in radial options');
  assert.equal(await el('radial-tool-options').isVisible(), true, 'Radial tool options should remain available after switching layout');
  const activeToolsAfterOptions = await page.locator('[data-testid^="radial-tool-"][aria-pressed]').evaluateAll((nodes) =>
    nodes.map((node) => [node.getAttribute('data-testid'), node.getAttribute('aria-pressed')]));
  assert.deepEqual(activeToolsAfterOptions, activeToolsBeforeOptions, 'Opening a tool submenu must not activate the tool');
  const submenuBox = await el('radial-tool-options').boundingBox();
  assert.ok(submenuBox && submenuBox.x >= 0 && submenuBox.y >= 0 && submenuBox.x + submenuBox.width <= 1440 && submenuBox.y + submenuBox.height <= 900,
    'Radial submenus should stay inside the viewport');
  await el('button-close-tool-options').click();
  await el('radial-tool-pen').click();
  await el('button-radial-open').click();
  assert.equal(await el('radial-tool-pen').getAttribute('aria-pressed'), 'true', 'The main pen button should activate pen directly');
  await el('radial-options-eraser').click();
  await el('eraser-type-area').click();
  assert.equal(await el('eraser-type-area').getAttribute('aria-checked'), 'true', 'Area eraser must be selectable from its submenu');
  await el('button-close-tool-options').click();
  await el('radial-options-highlight').click();
  await el('radial-highlight-opacity').focus();
  for (let step = 0; step < 6; step++) await page.keyboard.press('ArrowLeft');
  assert.equal(await page.locator('[data-testid="radial-highlight-opacity"] + output').textContent(), '70%');
  await el('button-close-tool-options').click();

  await el('button-radial-close').click();
  await el('button-open-toolbar-settings').click();
  await el('toolbar-radial-tool-text').click();
  await page.waitForFunction(() => {
    const saved = JSON.parse(localStorage.getItem('aew:toolbar-presentation') || '{}');
    return Array.isArray(saved.radialTools) && !saved.radialTools.includes('text');
  });
  await page.keyboard.press('Escape');
  await el('button-radial-open').click();
  assert.equal(await el('radial-tool-text').count(), 0, 'Hidden icons should leave the main ring');
  await el('radial-page-next').click();
  assert.equal(await el('radial-tool-text').count(), 1, 'Hidden tools should remain available on the More page');
  await el('button-radial-close').click();
  await el('button-radial-close').click();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload({ waitUntil: 'networkidle' });
  await el('floating-toolbar').waitFor();
  await el('button-radial-open').click();
  const compactRadialBox = await el('floating-toolbar').boundingBox();
  assert.ok(compactRadialBox && compactRadialBox.x >= 0 && compactRadialBox.y >= 0
    && compactRadialBox.x + compactRadialBox.width <= 390 && compactRadialBox.y + compactRadialBox.height <= 844,
  'Radial menu should fit a narrow screen without clipping');
  await el('radial-options-pen').click();
  const narrowSubmenuBox = await el('radial-tool-options').boundingBox();
  assert.ok(narrowSubmenuBox && narrowSubmenuBox.x >= 0 && narrowSubmenuBox.y >= 0
    && narrowSubmenuBox.x + narrowSubmenuBox.width <= 390 && narrowSubmenuBox.y + narrowSubmenuBox.height <= 844,
  'Tool submenus should reposition and remain visible on a narrow screen');
  await el('button-close-tool-options').click();
  await el('button-radial-close').waitFor();
  await el('button-radial-close').click();
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const [position, edge] of [['top', 'top'], ['left', 'left'], ['right', 'right']]) {
    await el('button-open-toolbar-settings').click();
    await el(`toolbar-position-${position}`).click();
    await page.keyboard.press('Escape');
    await el('button-radial-open').click();
    const docked = await el('floating-toolbar').boundingBox();
    const reader = await el('workspace-scroll').boundingBox();
    assert.ok(docked, `${position}-docked radial toolbar should be measurable`);
    assert.ok(reader, 'PDF viewport should be measurable');
    if (edge === 'top') assert.ok(docked.y <= reader.y + 16, 'Top docking should place the same radial design flush to the PDF viewport edge');
    if (edge === 'left') assert.ok(docked.x <= reader.x + 16, 'Left docking should place the same radial design flush to the PDF viewport edge');
    if (edge === 'right') assert.ok(docked.x + docked.width >= reader.x + reader.width - 20, 'Right docking should place the same radial design flush to the PDF viewport edge');
    await el('button-radial-close').waitFor();
    await el('button-radial-close').click();
  }

  await el('button-header-toggle-files').click();
  await el('files-sidebar').waitFor();
  assert.equal(await el(`sidebar-file-${ids[0]}`).count(), 1);
  assert.equal(await el(`sidebar-file-${ids[1]}`).count(), 1);
  await el('input-sidebar-file-search').fill('Second');
  assert.equal(await el(`sidebar-file-${ids[0]}`).count(), 0);
  assert.equal(await el(`sidebar-file-${ids[1]}`).count(), 1);
  await el(`sidebar-file-${ids[1]}`).click();
  await page.waitForURL(`**/document/${ids[1]}`);
  await page.waitForFunction((expected) => document.querySelector('[data-testid="text-doc-title"]')?.textContent?.trim() === expected, 'Sidebar Second');
  assert.equal((await el('text-doc-title').textContent()).trim(), 'Sidebar Second');
  assert.equal(await el('files-sidebar').count(), 0, 'Sidebar should close on document switch');
  await page.keyboard.press('Control+Shift+O');
  await el('files-sidebar').waitFor();
  await el('button-close-files-sidebar').click();
  assert.equal(await el('files-sidebar').count(), 0);
  assert.equal(await el('workspace-scroll').getAttribute('data-input-mode'), 'scroll');
  await el('button-open-shortcuts').click();
  assert.equal((await el('text-binding-toggleFiles').textContent()).trim(), 'Ctrl+Shift+O');
  await el('button-reset-shortcuts').click();
  assert.deepEqual(errors, []);
  console.log('PASS compact/classic controls and saved style, quick palette/thickness, searchable recent-file sidebar, document switch, default shortcut');
} finally {
  if (ids.length) {
    try {
      await page.evaluate(async (ids) => {
        const db = await import('/src/lib/db.ts');
        await Promise.all(ids.map((id) => db.deleteDoc(id)));
      }, ids);
    } catch { /* Browser may already be on a closed/test page. */ }
  }
  await browser.close();
}
