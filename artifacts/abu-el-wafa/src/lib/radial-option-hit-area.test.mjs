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

test('tapping an already-selected tool selects it again instead of opening its panel', () => {
  // The options badge beside the button is the only route to the panel.
  assert.doesNotMatch(component, /else if \(entry\.option && entry\.active\) toggleFly\(entry\.option, event\)/);
  assert.match(component, /onClick=\{\(event\) => toggleFly\(entry\.option!, event\)\}/);
});

test('tapping a tool in the collapsed radial selects it instead of opening its panel', () => {
  const start = component.indexOf('data-testid={`radial-closed-tool-${item}`}');
  const end = component.indexOf('</button>', start);
  const closedToolButton = start >= 0 && end >= 0 ? component.slice(start, end) : '';

  assert.ok(closedToolButton, 'expected the collapsed radial tool button');
  assert.doesNotMatch(closedToolButton, /if \(entry\.option && active\)/);
  assert.match(closedToolButton, /entry\.onClick\(\);/);
  assert.match(closedToolButton, /closeAfterSelection\(\);/);
  assert.match(component, /id: 'laser',[^}]*active: p\.presenterOn, option: 'pointer'/s);
});

test('active radial tools use a soft highlight instead of concentric rings', () => {
  assert.match(styles, /\.radial-closed-tool\[aria-pressed="true"\]\s*\{[^}]*border-color:\s*hsl\(0 0% 7% \/ \.96\)[^}]*box-shadow:\s*0 0 0 1px hsl\(0 0% 7% \/ \.9\)[^;]*;[^}]*transform:\s*scale\(1\.14\);/s);
  assert.match(styles, /\.radial-tool-button\[data-active="true"\]\s*\{[^}]*border-color:\s*hsl\(var\(--gold\)\)[^}]*box-shadow:\s*0 0 0 2px hsl\(var\(--gold\) \/ \.95\)[^;]*;[^}]*transform:\s*scale\(1\.14\);/s);
  assert.match(styles, /\.radial-fixed-control-active\s*\{[^}]*transform:\s*scale\(1\.12\)/s);
  assert.match(styles, /\.radial-closed-color\.radial-fixed-control-active\s*\{[^}]*border-color:\s*hsl\(0 0% 7% \/ \.96\)/s);
  assert.match(styles, /\.radial-current-color-swatch\s*\{[^}]*width:\s*18px;[^}]*height:\s*18px;[^}]*border:\s*2px solid hsl\(0 0% 7% \/ \.98\)/s);
});
