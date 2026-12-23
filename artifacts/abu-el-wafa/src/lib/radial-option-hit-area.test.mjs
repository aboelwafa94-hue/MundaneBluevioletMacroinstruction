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

test('tapping an already-selected tool opens its panel and keeps the arrow direct', () => {
  assert.match(component, /else if \(entry\.option && entry\.active\) toggleFly\(entry\.option, event\)/);
  assert.match(component, /onClick=\{\(event\) => toggleFly\(entry\.option!, event\)\}/);
});

test('tapping an active tool in the collapsed radial opens its options panel', () => {
  const start = component.indexOf('data-testid={`radial-closed-tool-${item}`}');
  const end = component.indexOf('</button>', start);
  const closedToolButton = start >= 0 && end >= 0 ? component.slice(start, end) : '';

  assert.ok(closedToolButton, 'expected the collapsed radial tool button');
  assert.match(closedToolButton, /if \(entry\.option && active\)/);
  assert.doesNotMatch(closedToolButton, /openMateFull\(\)/);
  assert.match(closedToolButton, /toggleFly\(entry\.option, event\)/);
  assert.match(component, /const radialFlyoutVisible = open \|\| \(isMate && mateRadialLevel === 1\)/);
  assert.match(component, /\{radialFlyoutVisible && fly && createPortal/);
  assert.match(component, /id: 'laser',[^}]*active: p\.presenterOn, option: 'pointer'/s);
});

test('settings opened from the first Huawei arc do not reveal the second arc', () => {
  const start = component.indexOf('data-testid="radial-closed-width-settings"');
  const end = component.indexOf('</button>', start);
  const widthSettingsButton = start >= 0 && end >= 0 ? component.slice(start, end) : '';
  assert.ok(widthSettingsButton, 'expected the first-arc width settings button');
  assert.doesNotMatch(widthSettingsButton, /openMateFull\(\)/);
  assert.match(widthSettingsButton, /toggleFly\('width', event\)/);
});

test('active radial tools use a soft highlight instead of concentric rings', () => {
  assert.match(styles, /\.radial-closed-tool\[aria-pressed="true"\]\s*\{[^}]*border-color:\s*hsl\(0 0% 7% \/ \.96\)[^}]*box-shadow:\s*0 0 0 1px hsl\(0 0% 7% \/ \.9\)[^;]*;[^}]*transform:\s*scale\(1\.14\);/s);
  assert.match(styles, /\.radial-c-tool-button\[data-active="true"\]\s*\{[^}]*box-shadow:\s*none !important;[^}]*transform:\s*none !important;/s);
  assert.match(styles, /\.radial-c-tool-button\[data-active="true"\]::before\s*\{[^}]*box-shadow:\s*0 0 0 1px hsl\(var\(--gold\) \/ \.88\)[^;]*;[^}]*transform:\s*scale\(1\.04\);/s);
  assert.match(styles, /\.radial-fixed-control-active\s*\{[^}]*transform:\s*scale\(1\.12\)/s);
  assert.match(styles, /\.radial-closed-color\.radial-fixed-control-active\s*\{[^}]*border-color:\s*hsl\(0 0% 7% \/ \.96\)/s);
  assert.match(styles, /\.radial-current-color-swatch\s*\{[^}]*width:\s*18px;[^}]*height:\s*18px;[^}]*border:\s*2px solid hsl\(0 0% 7% \/ \.98\)/s);
});

test('active Huawei icons render slightly smaller without shrinking the touch target', () => {
  assert.match(component, /const activeMateIconSize = isMate && entry\.active\s*\?\s*mateIconSize \* \(isModern3D \? 0\.86 : 0\.92\)\s*:\s*mateIconSize/);
  assert.match(component, /style=\{\{ width: `\$\{activeMateIconSize\}px`, height: `\$\{activeMateIconSize\}px`/);
  assert.match(component, /isMate \? MATEPAD_TOOL_HIT_SIZE : itemSize \+ 2/);
});

test('Modern 3D Huawei active artwork and gold marker stay inside the hit target', () => {
  assert.match(styles, /\[data-radial-modern-3d="true"\]\.radial-c-tool-button\[data-active="true"\]\s*\{[^}]*box-shadow:\s*none !important;[^}]*transform:\s*none !important;/s);
  assert.match(styles, /\[data-radial-modern-3d="true"\]\.radial-c-tool-button\[data-active="true"\]::before\s*\{[^}]*box-shadow:\s*0 0 0 1px hsl\(var\(--gold\) \/ \.88\);[^}]*transform:\s*none;/s);
});

test('Huawei radial names show for mouse hover only while accessible labels remain', () => {
  assert.match(component, /const showRadialTooltip = !radialMotionSuppressed && \(!isMate \|\| radialTooltipPointerType === 'mouse'\)/);
  assert.match(component, /const updateRadialTooltipPointer = \(event: React\.PointerEvent<HTMLDivElement>\) => \{\s*if \(isMate\) setRadialTooltipPointerType\(event\.pointerType === 'mouse' \? 'mouse' : 'other'\);\s*\}/);
  assert.match(component, /onPointerMoveCapture=\{updateRadialTooltipPointer\} onPointerDownCapture=\{updateRadialTooltipPointer\}/);
  assert.equal((component.match(/\{showRadialTooltip && <TooltipContent/g) ?? []).length, 3);
  assert.match(component, /aria-label=\{entry\.label\}/);
});
