import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const app = source('../App.tsx');
const library = source('../pages/library.tsx');
const workspace = source('../pages/workspace.tsx');
const simulator = source('../pages/circuit-simulator.tsx');

test('the circuit lab is routed and reachable from the library and document workspace', () => {
  assert.ok(app.includes('<Route path="/circuit-simulator" component={CircuitSimulator} />'));
  assert.match(library, /data-testid="button-open-circuit-simulator"/);
  assert.match(workspace, /data-testid="button-workspace-open-circuit-simulator"/);
});

test('leaving the document workspace waits for annotation saves and restores its route', () => {
  assert.match(workspace, /await flushWorkspacePanes\(\)/);
  assert.match(workspace, /pending\.current\.size\)\s*\{\s*throw new Error/);
  assert.match(workspace, /circuit-simulator\?from=\$\{encodeURIComponent\(currentLocation\)\}/);
  assert.ok(simulator.includes("get('from')"));
  assert.match(simulator, /navigate\(returnTo\)/);
});

test('the simulator exposes component placement, wiring, rotation, deletion, presets, and readings', () => {
  for (const marker of [
    'button-add-${kind}',
    'getCircuitPortIds(part)',
    'button-rotate-left',
    'button-delete-selection',
    'button-preset-${preset.id}',
    'button-toggle-labels',
    'value-current',
    'value-voltage',
    'value-resistance',
    'row-reading-${part.id}',
  ]) assert.ok(simulator.includes(marker), `missing simulator control ${marker}`);
});

test('the circuit lab exposes a return-to-library action and a fullscreen toggle', () => {
  assert.match(simulator, /data-testid="button-back-circuit-simulator"/);
  assert.match(simulator, /testId="button-toggle-circuit-fullscreen"/);
  assert.match(simulator, /useFullscreenContainer/);
});
