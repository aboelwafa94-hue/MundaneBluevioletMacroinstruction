import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const component = readFileSync(new URL('../components/floating-toolbar.tsx', import.meta.url), 'utf8');
const styles = readFileSync(new URL('../index.css', import.meta.url), 'utf8');

test('Huawei radial settings arrows keep their small appearance with a larger offset hit area', () => {
  const start = component.indexOf('data-testid={`radial-options-${entry.id}`}');
  const end = component.indexOf('</button>', start);
  const optionsButton = start >= 0 && end >= 0 ? component.slice(start, end) : '';

  assert.ok(optionsButton, 'expected the radial settings arrow button');
  assert.match(optionsButton, /isMate\s*\?\s*'radial-option-hit-target -bottom-1 -end-1'/);
  assert.match(optionsButton, /isMate && 'radial-c-option-badge'/);
  assert.match(styles, /\.radial-c-option-badge\s*\{[^}]*width:\s*13px;[^}]*height:\s*13px;/s);
  assert.match(styles, /\.radial-option-hit-target::before\s*\{[^}]*inset:\s*-5\.5px;[^}]*border-radius:\s*9999px;/s);
});

test('tapping an already-selected settings tool opens its panel without a timed double-click', () => {
  assert.match(component, /else if \(entry\.option && entry\.active\) toggleFly\(entry\.option, event\)/);
  assert.match(component, /onClick=\{\(event\) => toggleFly\(entry\.option!, event\)\}/);
});
