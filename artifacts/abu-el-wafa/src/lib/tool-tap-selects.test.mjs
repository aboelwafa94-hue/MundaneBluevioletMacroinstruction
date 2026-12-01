import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('a tap on a radial tool always selects it instead of opening its settings', () => {
  const source = read('components/floating-toolbar.tsx');
  // No branch may route an active tool's tap to its options panel.
  assert.doesNotMatch(source, /entry\.option && entry\.active\) toggleFly/);
  assert.doesNotMatch(source, /if \(entry\.option && active\) \{/);
  // The open-radial button selects on every non-palette tap.
  assert.match(source, /if \(isPalette\) toggleFly\('color', event\);\s*else \{ entry\.onClick\(\); closeAfterSelection\(\); \}/);
});

test('floating bar tool buttons select on tap instead of toggling their panel', () => {
  const source = read('components/floating-toolbar.tsx');
  for (const tool of ['pen', 'pencil', 'highlight', 'eraser']) {
    const button = new RegExp(`testId="tool-${tool}"[\\s\\S]{0,320}?onClick=\\{\\(\\) => \\{[\\s\\S]{0,120}?p\\.onTool\\('${tool}'\\);`);
    assert.match(source, button, `${tool} button must call onTool`);
  }
  assert.doesNotMatch(source, /if \(p\.tool === 'pen'\) toggle\('pen'\)/);
  assert.doesNotMatch(source, /if \(p\.tool === 'pencil'\) toggle\('pencil'\)/);
});

test('the selected radial tool is marked with the gold accent, not a black ring', () => {
  const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
  const active = css.slice(css.indexOf('.radial-tool-button[data-active="true"]'));
  const block = active.slice(0, active.indexOf('}'));
  assert.match(block, /border-color: hsl\(var\(--gold\)\)/);
  assert.doesNotMatch(block, /hsl\(0 0% 7%/);
});
