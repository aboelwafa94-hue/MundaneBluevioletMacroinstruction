import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const browser = await chromium.launch({
  executablePath: '/repl/tools/bin/chromium',
  headless: true,
  args: ['--no-sandbox'],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
let page = await context.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
const el = (id) => page.getByTestId(id);
const settingsUrl = 'http://localhost:80/settings?section=radial';

const readToolbarState = () => page.evaluate(() => JSON.parse(localStorage.getItem('aew:toolbar') || '{}'));
const readPresentation = () => page.evaluate(() => JSON.parse(localStorage.getItem('aew:toolbar-presentation') || '{}'));
const waitForPresentationItem = (field, item, checked) => page.waitForFunction(
  ({ stateField, expectedItem, expectedChecked }) => {
    const values = JSON.parse(localStorage.getItem('aew:toolbar-presentation') || '{}')[stateField];
    return Array.isArray(values) && values.includes(expectedItem) === expectedChecked;
  },
  { stateField: field, expectedItem: item, expectedChecked: checked },
  { timeout: 10000 },
);
const waitForRadialTool = (item, checked) => waitForPresentationItem('radialTools', item, checked);
const waitForClosedItem = (item, checked) => waitForPresentationItem('closedRadialItems', item, checked);
const waitForStyle = (style) => page.waitForFunction(
  (expected) => JSON.parse(localStorage.getItem('aew:toolbar') || '{}').style === expected,
  style,
  { timeout: 10000 },
);
const setCheckbox = async (testId, checked) => {
  const control = el(testId);
  await control.waitFor({ state: 'visible' });
  if ((await control.getAttribute('aria-checked')) !== String(checked)) await control.click();
};
const setToolbarStyle = async (style) => {
  await el(`toolbar-style-${style}`).click();
  await waitForStyle(style);
};
const reopenSettings = async () => {
  await page.close();
  page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(settingsUrl, { waitUntil: 'networkidle' });
  await el('settings-nav-radial').waitFor({ state: 'visible' });
  await el('closed-radial-items-control').waitFor({ state: 'visible' });
};

try {
  await page.goto(settingsUrl, { waitUntil: 'networkidle' });
  await el('settings-nav-radial').waitFor({ state: 'visible' });
  await el('closed-radial-items-control').waitFor({ state: 'visible' });
  await setToolbarStyle('matepad');

  // Exercise add/remove for each requested full radial tool.
  for (const item of ['calculator', 'whiteboard', 'teacherTools']) {
    await setCheckbox(`toggle-radial-tool-${item}`, true);
    await waitForRadialTool(item, true);
    await setCheckbox(`toggle-radial-tool-${item}`, false);
    await waitForRadialTool(item, false);
  }
  await setCheckbox('toggle-radial-tool-calculator', true);
  await waitForRadialTool('calculator', true);
  await setCheckbox('toggle-radial-tool-teacherTools', true);
  await waitForRadialTool('teacherTools', true);
  assert.equal((await readPresentation()).radialTools.includes('whiteboard'), false,
    'Whiteboard should remain removed after its add/remove cycle');

  // Change the actual radial ordering and preserve that order through style changes.
  await el('toolbar-order-up-teacherTools').click();
  await page.waitForFunction(() => {
    const state = JSON.parse(localStorage.getItem('aew:toolbar-presentation') || '{}');
    return state.radialOrder?.indexOf('teacherTools') < state.radialOrder?.indexOf('laser');
  }, null, { timeout: 10000 });

  // Exercise add/remove for collapsed shortcuts, then save a non-default order.
  for (const item of ['calculator', 'whiteboard', 'teacherTools']) {
    await setCheckbox(`closed-radial-item-${item}`, true);
    await waitForClosedItem(item, true);
    await setCheckbox(`closed-radial-item-${item}`, false);
    await waitForClosedItem(item, false);
  }
  for (const item of ['calculator', 'whiteboard', 'teacherTools']) {
    await setCheckbox(`closed-radial-item-${item}`, true);
    await waitForClosedItem(item, true);
  }
  await el('closed-radial-order-calculator').getByTestId('closed-radial-order-down-calculator').click();
  await page.waitForFunction(() => {
    const items = JSON.parse(localStorage.getItem('aew:toolbar-presentation') || '{}').closedRadialItems || [];
    return items.indexOf('calculator') > items.indexOf('whiteboard');
  }, null, { timeout: 10000 });

  const expectedToolbarTools = ['calculator', 'teacherTools'];
  const expectedClosedItems = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('aew:toolbar-presentation') || '{}').closedRadialItems);
  const expectedRadialOrder = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('aew:toolbar-presentation') || '{}').radialOrder);
  const expectedRadialTools = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('aew:toolbar-presentation') || '{}').radialTools);
  assert.deepEqual(['calculator', 'teacherTools'].filter((item) => expectedRadialTools.includes(item)), expectedToolbarTools);
  assert.equal(expectedRadialTools.includes('whiteboard'), false);
  assert.ok(expectedClosedItems.indexOf('calculator') > expectedClosedItems.indexOf('whiteboard'));
  assert.ok(expectedRadialOrder.indexOf('teacherTools') < expectedRadialOrder.indexOf('laser'));

  for (const style of ['classic', 'compact', 'matepad']) {
    await setToolbarStyle(style);
    const state = await readPresentation();
    assert.deepEqual(state.radialTools, expectedRadialTools, `Changing to ${style} must not replace full radial selections`);
    assert.deepEqual(state.closedRadialItems, expectedClosedItems,
      `Changing to ${style} must preserve collapsed radial selection and order`);
    assert.deepEqual(state.radialOrder, expectedRadialOrder,
      `Changing to ${style} must preserve radial order`);
  }

  await reopenSettings();
  const reopenedState = await readPresentation();
  assert.deepEqual(reopenedState.radialTools, expectedRadialTools);
  assert.deepEqual(reopenedState.closedRadialItems, expectedClosedItems);
  assert.deepEqual(reopenedState.radialOrder, expectedRadialOrder);
  assert.equal((await readToolbarState()).style, 'matepad', 'The selected radial style should survive reopening the app');
  assert.equal(await el('toggle-radial-tool-calculator').isChecked(), true);
  assert.equal(await el('toggle-radial-tool-teacherTools').isChecked(), true);
  assert.equal(await el('toggle-radial-tool-whiteboard').isChecked(), false);

  // Simulate a pre-revision configuration where the old radial omitted laser.
  await page.goto('http://localhost:80/', { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    localStorage.setItem('aew:toolbar', JSON.stringify({ style: 'matepad', dock: 'float', x: 90, y: 54, positioned: false, hidden: false, collapsed: false }));
    localStorage.setItem('aew:toolbar-presentation', JSON.stringify({
      radialOrder: ['select', 'pen', 'highlight', 'eraser', 'shapes', 'text', 'teacherTools', 'whiteboard', 'calculator'],
      radialTools: ['select', 'pen', 'highlight', 'eraser', 'shapes', 'text'],
      closedRadialItems: ['quickColor1', 'inputMode', 'whiteboard', 'calculator', 'teacherTools'],
      closedRadialItemsRevision: 0,
    }));
  });
  await page.goto(settingsUrl, { waitUntil: 'networkidle' });
  await el('closed-radial-items-control').waitFor({ state: 'visible' });
  await page.waitForFunction(() => {
    const state = JSON.parse(localStorage.getItem('aew:toolbar-presentation') || '{}');
    return state.closedRadialItemsRevision === 1 && state.closedRadialItems?.includes('laser');
  }, null, { timeout: 10000 });
  let migrated = await readPresentation();
  assert.ok(migrated.closedRadialItems.includes('laser'), 'Legacy collapsed radial settings should receive the laser once');
  assert.equal(await el('closed-radial-item-laser').getAttribute('aria-checked'), 'true');

  await setCheckbox('closed-radial-item-laser', false);
  await waitForClosedItem('laser', false);
  assert.equal((await readPresentation()).closedRadialItemsRevision, 1);
  await setToolbarStyle('classic');
  await setToolbarStyle('matepad');
  await reopenSettings();
  migrated = await readPresentation();
  assert.equal(migrated.closedRadialItemsRevision, 1);
  assert.equal(migrated.closedRadialItems.includes('laser'), false,
    'Removing laser after the first migration must remain saved after changing style and reopening');
  assert.equal(await el('closed-radial-item-laser').getAttribute('aria-checked'), 'false');

  assert.deepEqual(errors, [], 'Radial preference changes and migration should not produce browser errors');
  console.log('PASS radial icon selection, order, style switching, reopening, and one-time laser migration');
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await context.close();
  await browser.close();
}
