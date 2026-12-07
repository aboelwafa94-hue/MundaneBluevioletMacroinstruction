import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('active radial tools open settings while other radial taps select', () => {
  const source = read('components/floating-toolbar.tsx');
  const tapHandler = source.slice(source.indexOf('data-active={entry.active'), source.indexOf('className={cn(\'radial-tool-button'));
  assert.match(tapHandler, /if \(isPalette\) toggleFly\('color', event\);/);
  assert.match(tapHandler, /else if \(p\.presenterOn && entry\.id !== 'laser'\) \{\s*entry\.onClick\(\);\s*closeAfterSelection\(\);/);
  assert.match(tapHandler, /else if \(entry\.option && entry\.active\) toggleFly\(entry\.option, event\)/);
  assert.match(tapHandler, /else \{ entry\.onClick\(\); closeAfterSelection\(\); \}/);
  // A closed radial opens settings directly from the active tool's visible button.
  const closedTool = source.slice(
    source.indexOf('data-testid={`radial-closed-tool-${item}`}'),
    source.indexOf("className={cn('radial-closed-tool absolute"),
  );
  assert.match(closedTool, /if \(entry\.option && active\) \{\s*toggleFly\(entry\.option, event\);\s*\}/);
});

test('floating bar selects new tools and opens settings when the selected drawing tool is tapped again', () => {
  const source = read('components/floating-toolbar.tsx');
  const selection = source.slice(source.indexOf('const selectDrawingTool'), source.indexOf('const onPresenterIconClick'));
  const toggle = source.slice(source.indexOf('const toggle ='), source.indexOf('const selectQuickWidth'));
  assert.match(selection, /if \(p\.tool === tool\)\s*\{\s*toggle\(tool\);/);
  assert.match(selection, /setFly\(null\);\s*p\.onTool\(tool\);/);
  assert.match(toggle, /if \(f === 'pen'\) p\.onTool\('pen'\)/);
  for (const tool of ['pen', 'pencil', 'highlight', 'eraser']) {
    assert.match(source, new RegExp(`testId="tool-${tool}"[\\s\\S]{0,420}?selectDrawingTool\\('${tool}'\\)`), `${tool} button uses repeat-tap settings access`);
    if (tool !== 'pen') assert.match(toggle, new RegExp(`else if \\(f === '${tool}'\\) p\\.onTool\\('${tool}'\\)`), `${tool} settings stay associated with the active tool`);
  }
});

test('the selected radial tool is marked with the gold accent, not a black ring', () => {
  const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
  const active = css.slice(css.indexOf('.radial-tool-button[data-active="true"]'));
  const block = active.slice(0, active.indexOf('}'));
  assert.match(block, /border-color: hsl\(var\(--gold\)\)/);
  assert.doesNotMatch(block, /hsl\(0 0% 7%/);
});

test('the empty brush list tells the reader where to add pens', () => {
  const source = read('components/floating-toolbar.tsx');
  const empty = source.slice(source.indexOf('status-no-installed-brushes-'));
  assert.match(empty, /\u0627\u0633\u062a\u0648\u062f\u064a\u0648/, 'empty state must point at the studio button');
  const section = source.slice(source.indexOf('data-testid="drawing-my-brushes"'), source.indexOf('data-testid="drawing-size-section"'));
  assert.match(section, /button-open-brush-studio-/);
  assert.match(section, /status-no-installed-brushes-/);
  // The empty state carries its own full-width studio entry, not just the header button.
  assert.match(section, /button-open-brush-studio-empty-/);
});
