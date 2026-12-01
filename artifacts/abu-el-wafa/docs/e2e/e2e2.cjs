const { chromium } = require('/home/sandbox/repo/node_modules/.pnpm/playwright-core@1.64.1/node_modules/playwright-core');
const crypto = require('crypto');
const fs=require('fs');const fl=(d)=>fs.readdirSync(d).map(f=>d+'/'+f);
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const external = []; const log = (s) => console.log(s);
  await ctx.route('**/*', (route) => { const u = new URL(route.request().url()); if (u.hostname !== 'localhost' && u.protocol.startsWith('http')) { external.push(u.href); return route.abort(); } return route.continue(); });
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('http://localhost:22088/scientific-models');
  await page.waitForSelector('[data-testid=empty-models]', { timeout: 60000 });
  await page.screenshot({ path: '/downloads/m-empty.png' });
  const hash = async () => crypto.createHash('md5').update(await page.locator('[data-testid=model-viewer] canvas').screenshot()).digest('hex');
  async function importAndOpen(sel, target, name, shot) {
    await page.setInputFiles(sel, target);
    await page.waitForSelector('[data-testid=button-confirm-model-import]', { timeout: 60000 });
    if (shot) await page.screenshot({ path: '/downloads/m-import.png' });
    const inputs = page.locator('[data-testid=dialog-model-import] input'); await inputs.nth(0).fill(name);
    await page.click('[data-testid=button-confirm-model-import]');
    await page.waitForFunction((n) => document.body.innerText.includes(n), name, { timeout: 30000 });
    await page.waitForTimeout(800);
  }
  async function openNamed(name, shot) {
    await page.locator('[data-testid^=card-model-]', { has: page.getByRole('button', { name: 'فتح ' + name, exact: true }) }).locator('button[aria-label^="فتح"]').click();
    await page.waitForSelector('[data-testid=model-viewer] canvas', { timeout: 60000 });
    await page.waitForFunction(() => !document.body.innerText.includes('جارٍ تحميل المجسم'), null, { timeout: 60000 });
    await page.waitForTimeout(1500);
    const err = await page.locator('[data-testid=model-viewer] [role=alert]').count();
    log('  viewer error shown: ' + err);
    if (shot) await page.screenshot({ path: shot });
    return err;
  }
  async function rotateTest() {
    const box = await page.locator('[data-testid=model-viewer] canvas').boundingBox();
    const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    const before = await hash();
    await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 120, cy + 30, { steps: 10 }); await page.mouse.up(); await page.waitForTimeout(500);
    const after = await hash();
    await page.mouse.move(cx, cy); await page.mouse.wheel(0, -400); await page.waitForTimeout(500);
    const zoomed = await hash();
    await page.getByRole('button', { name: /إعادة الضبط/ }).click(); await page.waitForTimeout(2500);
    const reset = await hash();
    log('  rotate changed view: ' + (before !== after) + ', zoom changed: ' + (after !== zoomed) + ', reset returns to initial: ' + (reset === before));
  }
  log('A multi-file glTF (gltf+bin+png+webp), folder pick');
  await importAndOpen('[data-testid=input-model-file]', fl('/tmp/gt/multi'), 'astro-multi', true);
  await openNamed('astro-multi', '/downloads/m-viewer-multi.png'); await rotateTest();
  await page.click('[data-testid=button-close-model-viewer]');
  log('B Draco GLB');
  await importAndOpen('[data-testid=input-model-file]', '/tmp/gt/draco/astro-draco.glb', 'astro-draco');
  await openNamed('astro-draco', '/downloads/m-viewer-draco.png');
  await page.click('[data-testid=button-close-model-viewer]');
  log('C multi-file Draco glTF');
  await importAndOpen('[data-testid=input-model-file]', fl('/tmp/gt/multidraco'), 'astro-multidraco');
  await openNamed('astro-multidraco', null);
  await page.click('[data-testid=button-close-model-viewer]');
  await page.screenshot({ path: '/downloads/m-grid.png' });
  log('D reload, reopen all three with external hosts blocked');
  await page.reload(); await page.waitForSelector('[data-testid^=card-model-]', { timeout: 60000 });
  log('  cards after reload: ' + await page.locator('[data-testid^=card-model-]').count());
  for (const n of ['astro-multi', 'astro-draco', 'astro-multidraco']) { log(n); await openNamed(n, null); await page.click('[data-testid=button-close-model-viewer]'); }
  log('external requests: ' + JSON.stringify(external)); log('page errors: ' + JSON.stringify(errors));
  await browser.close();
})().catch((e) => { console.log('FAILED', e.message); process.exit(1); });
