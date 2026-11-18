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

test('tapping an active tool in the collapsed radial opens its options panel', () => {
  const start = component.indexOf('data-testid={`radial-closed-tool-${item}`}');
  const end = component.indexOf('</button>', start);
  const closedToolButton = start >= 0 && end >= 0 ? component.slice(start, end) : '';

  assert.ok(closedToolButton, 'expected the collapsed radial tool button');
  assert.match(closedToolButton, /if \(entry\.option && active\)/);
  assert.match(closedToolButton, /if \(!open\) setOpen\(true\)/);
  assert.match(closedToolButton, /toggleFly\(entry\.option, event\)/);
  assert.match(component, /id: 'laser',[^}]*active: p\.presenterOn, option: 'pointer'/s);
});

test('active radial tools use a soft highlight instead of concentric rings', () => {
  assert.match(styles, /\.radial-closed-tool\[aria-pressed="true"\]\s*\{[^}]*box-shadow:\s*0 2px 7px[^;]*;[^}]*transform:\s*scale\(1\.1\);/s);
  assert.match(styles, /\.radial-tool-button\[data-active="true"\]\s*\{[^}]*box-shadow:\s*0 2px 7px[^;]*;[^}]*transform:\s*scale\(1\.08\);/s);
});
