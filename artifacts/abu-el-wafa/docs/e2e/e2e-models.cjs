const { chromium } = require('/home/sandbox/repo/node_modules/.pnpm/playwright-core@1.64.1/node_modules/playwright-core');
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const external = []; const log = (s) => console.log(s);
  await ctx.route('**/*', (route) => { const u = new URL(route.request().url()); if (u.hostname !== 'localhost' && u.protocol.startsWith('http')) { external.push(u.href); return route.abort(); } return route.continue(); });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('http://localhost:22088/scientific-models');
  await page.waitForSelector('[data-testid=empty-models]', { timeout: 60000 });
  log('1 empty state ok');
  // corrupt file
  await page.setInputFiles('[data-testid=input-model-file]', '/tmp/cells/truncated.glb');
  await page.waitForSelector('[data-testid=dialog-model-import] [role=alert]', { timeout: 20000 });
  log('2 corrupt file rejected with: ' + (await page.textContent('[data-testid=dialog-model-import] [role=alert]')));
  log('  import button present for corrupt file: ' + (await page.locator('[data-testid=button-confirm-model-import]').count()));
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // wrong type
  await page.setInputFiles('[data-testid=input-model-file]', { name: 'a.obj', mimeType: 'text/plain', buffer: Buffer.from('v 0 0 0') });
  await page.waitForTimeout(800);
  log('3 .obj dialog open: ' + (await page.locator('[data-testid=dialog-model-import]').count()));
  // good file
  await page.setInputFiles('[data-testid=input-model-file]', '/tmp/cells/plant-cell-light.glb');
  await page.waitForSelector('[data-testid=button-confirm-model-import]', { timeout: 60000 });
  await page.screenshot({ path: '/downloads/models-import-dialog.png' });
  const inputs = page.locator('[data-testid=dialog-model-import] input');
  await inputs.nth(0).fill('خلية نباتية');
  await page.selectOption('[data-testid=dialog-model-import] select', 'cell');
  await inputs.nth(1).fill('Grab3D');
  await inputs.nth(2).fill('CC0 (AI-assisted)');
  await page.click('[data-testid=button-confirm-model-import]');
  await page.waitForSelector('[data-testid^=card-model-]', { timeout: 30000 });
  log('4 imported, cards: ' + await page.locator('[data-testid^=card-model-]').count());
  // open viewer
  await page.click('[data-testid^=card-model-] button[aria-label^="فتح"]');
  await page.waitForSelector('[data-testid=model-viewer] canvas', { timeout: 60000 });
  await page.waitForFunction(() => !document.body.innerText.includes('جارٍ تحميل المجسم'), null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: '/downloads/models-viewer-open.png' });
  log('5 viewer open, canvas count: ' + await page.locator('[data-testid=model-viewer] canvas').count());
  await page.click('[data-testid=button-close-model-viewer]'); await page.waitForTimeout(500);
  log('6 viewer closed, canvas count: ' + await page.locator('canvas').count());
  // reload: persisted, thumbnail saved
  await page.reload(); await page.waitForSelector('[data-testid^=card-model-]', { timeout: 60000 });
  log('7 after reload cards: ' + await page.locator('[data-testid^=card-model-]').count() + ', thumbnail img: ' + await page.locator('[data-testid^=card-model-] img').count());
  // search / filter
  await page.fill('[data-testid=input-model-search]', 'zzz'); await page.waitForTimeout(200);
  const none = await page.locator('[data-testid^=card-model-]').count();
  await page.fill('[data-testid=input-model-search]', 'نباتية'); await page.selectOption('[data-testid=select-model-category]', 'physics'); await page.waitForTimeout(200);
  const wrongCat = await page.locator('[data-testid^=card-model-]').count();
  await page.selectOption('[data-testid=select-model-category]', 'cell'); await page.waitForTimeout(200);
  log('8 search none=' + none + ' wrongCategory=' + wrongCat + ' match=' + await page.locator('[data-testid^=card-model-]').count());
  await page.fill('[data-testid=input-model-search]', ''); await page.selectOption('[data-testid=select-model-category]', 'all');
  await page.screenshot({ path: '/downloads/models-grid.png' });
  // reopen after reload with all external hosts blocked (offline for anything but the local dev server)
  await page.click('[data-testid^=card-model-] button[aria-label^="فتح"]');
  await page.waitForSelector('[data-testid=model-viewer] canvas', { timeout: 60000 });
  await page.waitForFunction(() => !document.body.innerText.includes('جارٍ تحميل المجسم'), null, { timeout: 60000 });
  log('9 reopened after reload, error shown: ' + (await page.locator('[data-testid=model-viewer] [role=alert]').count()));
  await page.click('[data-testid=button-close-model-viewer]');
  // delete
  await page.click('[data-testid^=card-model-] button[aria-label="حذف"]'); await page.click('[data-testid=button-confirm-delete-model]'); await page.waitForTimeout(500);
  log('10 after delete cards: ' + await page.locator('[data-testid^=card-model-]').count());
  log('external requests blocked: ' + JSON.stringify(external));
  log('page errors: ' + JSON.stringify(errors.slice(0, 3)));
  await browser.close();
})().catch((e) => { console.log('FAILED', e.message); process.exit(1); });
