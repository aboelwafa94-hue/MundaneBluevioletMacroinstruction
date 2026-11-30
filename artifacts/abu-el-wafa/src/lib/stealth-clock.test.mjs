import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const lib = readFileSync(new URL('./stealth-clock.ts', import.meta.url), 'utf8');
const component = readFileSync(new URL('../components/stealth-clock.tsx', import.meta.url), 'utf8');
const settingsCard = readFileSync(new URL('../components/stealth-clock-settings.tsx', import.meta.url), 'utf8');
const settingsCenter = readFileSync(new URL('../pages/settings-center.tsx', import.meta.url), 'utf8');
const workspace = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');

test('stealth clock settings persist locally with Cairo default and IANA city zones', () => {
  assert.match(lib, /STEALTH_CLOCK_KEY = 'aew:stealth-clock:v1'/);
  assert.match(lib, /id: 'cairo', labelAr: 'القاهرة', labelEn: 'Cairo', timeZone: 'Africa\/Cairo'/);
  assert.match(lib, /timeZone: 'Asia\/Riyadh'/);
  assert.match(lib, /isValidTimeZone[\s\S]*new Intl\.DateTimeFormat\('en-US', \{ timeZone \}\)/);
  assert.match(lib, /const timeZone = isValidTimeZone\(raw\.timeZone\) \? raw\.timeZone : city\.timeZone/);
});

test('stealth clock reveals on hover, pen approach, and touch without intercepting input', () => {
  assert.match(component, /window\.addEventListener\('pointermove', onPointerMove, \{ passive: true \}\)/);
  assert.match(component, /window\.addEventListener\('pointerdown', onPointerDown, \{ passive: true \}\)/);
  assert.match(component, /event\.pointerType === 'pen' && \(event\.buttons & 1\) !== 0/);
  assert.match(component, /event\.pointerType !== 'touch'\) return;/);
  assert.doesNotMatch(component, /preventDefault|stopPropagation/);
  assert.match(component, /pointer-events-none fixed/);
});

test('stealth clock auto-hides after 3 seconds and renders only in fullscreen when enabled', () => {
  assert.match(component, /HIDE_AFTER_MS = 3000/);
  assert.match(component, /if \(!active \|\| !settings\.enabled \|\| !visible\) return null/);
  assert.match(component, /hour12: settings\.hour12/);
  assert.match(component, /timeZone: settings\.timeZone/);
});

test('stealth clock is configurable from settings and mounted in the workspace', () => {
  assert.match(settingsCard, /data-testid="toggle-stealth-clock-enabled"/);
  assert.match(settingsCard, /data-testid="select-stealth-clock-city"/);
  assert.match(settingsCard, /data-testid="select-stealth-clock-format"/);
  assert.match(settingsCard, /data-testid="select-stealth-clock-corner"/);
  assert.match(settingsCenter, /case 'clock': return \(/);
  assert.match(settingsCenter, /\{ id: 'clock', label: 'الساعة'/);
  assert.match(workspace, /<StealthClock active=\{isFullscreen\} \/>/);
});

test('clock can also sit at top-center or bottom-center; default and saved corners are unchanged', () => {
  assert.match(lib, /'top-center' \| 'bottom-center'/);
  assert.match(lib, /corner: 'bottom-start'/);
  assert.match(component, /CENTER_ZONE_HALF_WIDTH_PX/);
  assert.match(component, /translateX\(-50%\)/);
  assert.match(settingsCard, /منتصف أعلى الشاشة/);
  assert.match(settingsCard, /منتصف أسفل الشاشة/);
});
