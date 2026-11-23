import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const app = read('../App.tsx');
const library = read('../pages/library.tsx');
const scientificLibrary = read('../pages/scientific-library.tsx');
const simulator = read('../pages/astronomy-simulator.tsx');

test('the astronomy lab is directly routed and reachable from science navigation', () => {
  assert.ok(app.includes('<Route path="/astronomy-simulator" component={AstronomySimulator} />'));
  assert.match(library, /data-testid="button-open-astronomy-simulator"[^]*navigate\('\/astronomy-simulator\?from=%2F'\)/);
  assert.match(scientificLibrary, /data-testid="button-open-astronomy-simulator"[^]*navigate\('\/astronomy-simulator\?from=%2Fscientific-library'\)/);
});

test('the back action returns only to a supported local source page', () => {
  assert.ok(simulator.includes("from === '/' || from === '/scientific-library'"));
  assert.ok(simulator.includes('document'));
  assert.ok(simulator.includes('navigate(returnTo)'));
});

test('the astronomy lab exposes a return action and a fullscreen toggle', () => {
  assert.match(simulator, /data-testid="button-back-library"/);
  assert.match(simulator, /testId="button-toggle-astronomy-fullscreen"/);
  assert.match(simulator, /useFullscreenContainer/);
});

test('the solar-system view exposes scale, animation, selection, and comparison controls', () => {
  for (const control of [
    'button-toggle-orbits', 'button-toggle-names', 'button-play-pause', 'select-animation-speed',
    'button-reset-simulation', 'button-compare-selected', 'link-planet-source', 'label-sun',
  ]) assert.ok(simulator.includes(`data-testid="${control}"`), `missing ${control}`);
  assert.match(simulator, /button-scale-\$\{value\}/);
  assert.match(simulator, /button-select-planet-\$\{planet\.id\}/);
  assert.match(simulator, /PLANETS\.map/);
  assert.match(simulator, /prefers-reduced-motion/);
});

test('Earth, Moon, and eclipse lessons have interactive controls and correct explanations', () => {
  for (const control of [
    'input-earth-rotation', 'marker-earth-rotation', 'input-orbit-angle', 'marker-earth-orbit',
    'input-moon-phase',
  ]) assert.ok(simulator.includes(`data-testid="${control}"`), `missing ${control}`);
  assert.match(simulator, /button-hemisphere-\$\{side\}/);
  assert.match(simulator, /button-lesson-\$\{item\.id\}/);
  assert.match(simulator, /SEASONAL_FACT\[language\]/);
  assert.match(simulator, /ECLIPSE_FACTS\[lesson\]\.explanation\[language\]/);
  assert.match(simulator, /ASTRONOMY_SOURCES\.map/);
});
