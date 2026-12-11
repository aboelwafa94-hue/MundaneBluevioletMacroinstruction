import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
const workspace = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
const calculator = readFileSync(new URL('../components/calculator.tsx', import.meta.url), 'utf8');
const toolbar = readFileSync(new URL('../components/floating-toolbar.tsx', import.meta.url), 'utf8');
const smartDock = readFileSync(new URL('../components/smart-dock-frame.tsx', import.meta.url), 'utf8');

test('motion uses shared timing and honors reduced-motion preferences', () => {
  assert.match(css, /--studio-motion-fast:\s*180ms/);
  assert.match(css, /--studio-motion-normal:\s*300ms/);
  assert.match(css, /--studio-motion-slow:\s*460ms/);
  assert.match(css, /--studio-motion-ease:\s*cubic-bezier\(\.22,\s*1,\s*\.36,\s*1\)/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  for (const selector of [
    'studio-motion-surface',
    'studio-motion-dialog',
    'studio-motion-sheet',
    'aew-motion-document-tab',
    'aew-motion-page-counter',
    'aew-motion-drawer',
    'aew-motion-calculator',
  ]) {
    assert.match(css, new RegExp(`\\.${selector}`));
  }
});

test('document and page feedback animates small controls rather than PDF or ink canvases', () => {
  assert.match(workspace, /aew-motion-document-tab workspace-tab-card/);
  assert.match(workspace, /data-selected=\{selected \? 'true' : 'false'\}/);
  assert.match(css, /\.workspace-tab-card\[data-selected="true"\][\s\S]*?scale:\s*1\.015/);
  assert.match(css, /\.workspace-tab-card\[data-selected="true"\][\s\S]*?border-color:\s*hsl\(var\(--gold\) \/ \.9\)[\s\S]*?background-color:\s*hsl\(var\(--petrol\) \/ \.34\)[\s\S]*?inset 0 -3px 0 hsl\(var\(--gold\)\)/);
  assert.match(css, /@media \(any-hover:\s*hover\)[\s\S]*?workspace-tab-card:not\(\[data-selected="true"\]\):hover[\s\S]*?scale:\s*1\.025/);
  assert.match(css, /workspace-tab-card:not\(\[data-selected="true"\]\):is\(:hover,\s*:focus-within\)[\s\S]*?scale:\s*1/);
  assert.match(workspace, /aew-motion-page-counter/);
  assert.match(workspace, /data-motion-direction=\{pageMotionDirection\}/);
  assert.match(toolbar, /function AnimatedPageCount/);
  assert.match(toolbar, /data-motion-direction=\{direction\}/);
  assert.match(toolbar, /testId="floating-app-page-count" currentPage=\{p\.currentPage\}/);
  assert.match(toolbar, /testId="floating-view-page-count" currentPage=\{p\.currentPage\}/);
  assert.equal((toolbar.match(/aew-motion-toolbar-mode/g) ?? []).length, 2);
  assert.match(css, /@keyframes aew-toolbar-mode-enter/);
  assert.match(css, /aew-page-counter-enter/);
  const motionSectionStart = css.indexOf('.aew-motion-document-tab');
  const reducedMotionStart = css.indexOf('@media (prefers-reduced-motion: reduce)', motionSectionStart);
  const customMotionRules = css.slice(motionSectionStart, reducedMotionStart);
  assert.doesNotMatch(customMotionRules, /\b(?:canvas|ink-layer|annotation-layer)\b/i);
});

test('calculator stays mounted for its transition but is inert and hidden when closed', () => {
  const calculatorShellStart = calculator.indexOf('ref={boxRef}');
  const calculatorShellEnd = calculator.indexOf('<div className="calculator-content"', calculatorShellStart);
  const calculatorShell = calculator.slice(calculatorShellStart, calculatorShellEnd);
  assert.doesNotMatch(calculatorShell, /(^|\s)hidden=\{!visible\}/m);
  assert.match(calculator, /aria-hidden=\{!visible\}/);
  assert.match(calculator, /inert=\{!visible\}/);
  assert.match(calculator, /data-visible=\{visible \? 'true' : 'false'\}/);
  assert.match(css, /\.aew-motion-calculator\[data-visible="true"\]/);
});

test('floating toolbar motion follows its speed setting and keeps reduced-motion support', () => {
  assert.match(toolbar, /data-animation-speed=\{p\.presentation\.animationSpeed\}/);
  assert.match(css, /\.floating-toolbar-root\[data-animation-speed="fast"\]/);
  assert.match(css, /\.floating-toolbar-root\[data-animation-speed="slow"\]/);
  assert.match(css, /\.floating-toolbar-root:not\(\[data-toolbar-dragging="true"\]\)\s*\{[^}]*transition-duration:\s*var\(--toolbar-motion-duration/s);
  assert.match(css, /\.tool-settings-anchored-popover\s*\{[^}]*animation:\s*tool-settings-enter var\(--studio-motion-sheet\) var\(--studio-motion-ease\) both/s);
  assert.match(css, /@keyframes tool-settings-enter/);
  assert.match(css, /@media \(prefers-reduced-motion:\s*reduce\)[\s\S]*?\.tool-settings-anchored-popover[\s\S]*?animation:\s*none/s);
  assert.match(css, /\.toolbar-action\[aria-pressed="true"\] > :is\(svg, \.floating-bar-3d-icon\)/);
  assert.match(toolbar, /const animationMs = window\.matchMedia\('\(prefers-reduced-motion: reduce\)'\)\.matches/);
  assert.match(toolbar, /p\.presentation\.animationSpeed === 'fast' \? 180 : p\.presentation\.animationSpeed === 'slow' \? 460 : 300/);
});

test('toolbar hover, selection, and touch feedback stay separate across all three bars', () => {
  assert.match(css, /@media \(hover: hover\) and \(pointer: fine\)/);
  assert.match(css, /\.toolbar-surface \.toolbar-action:is\(\[aria-pressed="true"\], \[aria-expanded="true"\]\)/);
  assert.match(css, /\.smart-dock-frame \.toolbar-action:is\(\[aria-pressed="true"\], \[aria-expanded="true"\]\)/);
  assert.match(css, /--radial-hover-x/);
  assert.match(css, /\.radial-tool-button\[data-pen-hovered="true"\]/);
  assert.match(css, /\.radial-closed-tool\[data-pen-hovered="true"\]/);
  assert.match(css, /\.toolbar-quick-color-slot\[aria-pressed="true"\]/);
  assert.match(css, /\.floating-bar-width-choice\[aria-pressed="true"\]/);
  assert.match(css, /button:active:not\(:disabled\)/);
  assert.match(toolbar, /event\.pointerType === 'pen' && event\.buttons === 0/);
  assert.match(toolbar, /'data-pen-hovered': penHoveredRadialItem === id/);
  assert.match(smartDock, /markPenHover\('grip', event\)/);
  assert.match(smartDock, /data-pen-hovered/);
  const reducedMotionStart = css.indexOf('@media (prefers-reduced-motion: reduce)');
  const reducedMotionEnd = css.indexOf('@media (max-width: 520px)', reducedMotionStart);
  const reducedMotionRules = css.slice(reducedMotionStart, reducedMotionEnd);
  assert.match(reducedMotionRules, /radial-tool-motion-icon/);
  assert.match(reducedMotionRules, /transform: none !important/);
  assert.match(toolbar, /onClick=\{\(\) => onApply\(color, opacities\[index\] \?\? undefined\)\}/);
});
