import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

const appRoot = resolve(import.meta.dirname, '../..');

test('compact toolbar uses a floating one-row horizontal viewport without shrinking its controls', async () => {
  const [component, css] = await Promise.all([
    readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/index.css'), 'utf8'),
  ]);
  assert.match(component, /const compactScroll = p\.state\.style === 'compact'/);
  assert.match(component, /const horizontalScroll = compactScroll && !vertical/);
  assert.match(component, /ref=\{scrollViewportRef\}[\s\S]*?data-testid="toolbar-scroll-viewport"/);
  assert.doesNotMatch(component, /data-testid="button-toolbar-scroll-handle"/);
  assert.match(component, /toolbar-horizontal-scroll flex-row flex-nowrap justify-start/);
  assert.match(component, /className="toolbar-tools-content flex items-center gap-0\.5"/);
  assert.match(component, /data-toolbar-scroll-start="ordered-first-tool"/);
  assert.match(component, /const floatingBarScrollStartKey = `\$\{p\.presentation\.floatingBarOrder\.join\(','\)\}\|\$\{p\.presentation\.barTools\.join\(','\)\}`/);
  assert.match(component, /viewport\.scrollLeft = 0;\s*\}, \[floatingBarScrollStartKey, horizontalScroll, p\.state\.collapsed\]\)/);
  assert.match(component, /onPointerDown=\{onToolbarScrollPointerDown\}/);
  assert.match(component, /const isScrollHandle = Boolean\(element\?\.closest\('\[data-toolbar-scroll-handle\]'\)\)/);
  assert.match(component, /data-testid="floating-bar-surface"[\s\S]*?onPointerDown=\{onToolbarScrollPointerDown\}[\s\S]*?onClickCapture=\{suppressToolbarClick\}/);
  assert.match(component, /const viewport = scrollViewportRef\.current;\s*if \(!viewport\) return;[\s\S]*?viewport\.scrollWidth > viewport\.clientWidth/);
  assert.match(component, /const onWheel = \(event: WheelEvent\) => \{/);
  assert.match(component, /getComputedStyle\(viewport\)\.direction === 'rtl'/);
  assert.match(component, /const maxScroll = Math\.max\(0, viewport\.scrollWidth - viewport\.clientWidth\);\s*const endPosition = isRtl \? -maxScroll : maxScroll/);
  assert.match(component, /const mainToolbars = !p\.fullscreen[\s\S]*data-testid="main-document-toolbar"/);
  assert.match(component, /mainToolbarControls\(\)\.map\(\(element\) => element\.getBoundingClientRect\(\)\)/);
  assert.match(component, /requestedLeftReserve/);
  assert.match(component, /requestedRightReserve/);
  assert.match(component, /floating-toolbar-root[^"]*absolute/);
  assert.match(component, /toolbar-action relative shrink-0 size-8/);
  assert.match(css, /\.toolbar-horizontal-scroll\s*\{[^}]*overflow-x:\s*auto/s);
  assert.match(css, /\.toolbar-surface\.toolbar-pan-gesture-surface\[data-toolbar-scroll-axis="x"\]\s*\{[^}]*touch-action:\s*pan-x/s);
  assert.match(css, /\.toolbar-horizontal-scroll\s*\{[^}]*touch-action:\s*pan-x/s);
  assert.match(component, /event\.pointerType === 'touch' && element\?\.closest\('\[data-testid="toolbar-scroll-viewport"\]'\)\) return/);
  assert.match(css, /\.toolbar-surface\.floating-bar-capsule \.toolbar-vertical-scroll\s*\{[^}]*overflow-y:\s*auto;[^}]*touch-action:\s*pan-y/s);
  assert.match(css, /touch-action:\s*none/);
  assert.match(css, /\.toolbar-horizontal-scroll\s*\{[^}]*scrollbar-width:\s*none/s);
  assert.match(css, /\.toolbar-horizontal-scroll::-webkit-scrollbar\s*\{\s*display:\s*none;/);
  assert.match(css, /\.toolbar-horizontal-scroll > \* \{ flex-shrink: 0; \}/);
  assert.match(css, /\.toolbar-surface\.floating-bar-capsule \.toolbar-tools-content\s*\{[^}]*width:\s*max-content;[^}]*margin-inline:\s*auto;/s);
  assert.match(css, /\.toolbar-surface\.floating-bar-capsule \.toolbar-vertical-scroll \.toolbar-tools-content\s*\{[^}]*flex-direction:\s*column;[^}]*margin-inline:\s*0;/s);
  assert.match(css, /\.toolbar-compact\.toolbar-horizontal-scroll \.toolbar-classic-only:not\(\.toolbar-classic-essential\),\s*\.toolbar-compact\.toolbar-vertical-scroll \.toolbar-classic-only:not\(\.toolbar-classic-essential\) \{ display: none; \}/);
  assert.match(css, /\.toolbar-compact\.toolbar-horizontal-scroll \.toolbar-separator\s*\{[^}]*display:\s*block;/s);
  assert.match(css, /\.toolbar-compact\.toolbar-horizontal-scroll \.toolbar-separator\s*\{[^}]*height:\s*20px;[^}]*margin-inline:\s*3px;/s);
  assert.match(css, /\[data-toolbar-theme="dark"\] \.toolbar-compact\.toolbar-horizontal-scroll \.toolbar-action\[aria-pressed="true"\]/);
  assert.match(css, /\[data-toolbar-theme="light"\] \.toolbar-compact\.toolbar-horizontal-scroll \.toolbar-action\[aria-pressed="true"\]/);
  assert.match(css, /\.toolbar-compact\.toolbar-horizontal-scroll \.toolbar-action\s*\{[^}]*width:\s*32px;[^}]*height:\s*32px;/s);
});

test('compact palette opens a color picker outside the scroller without a duplicate quick-color button', async () => {
  const source = await readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8');
  assert.match(source, /anchorToTrigger=\{compactScroll\}/);
  assert.match(source, /createPortal\(content,\s*document\.body\)/);
  assert.match(source, /data-toolbar-flyout=\{anchorToSource \? \(portal \? 'smart-dock' : 'compact'\) : undefined\}/);
  assert.match(source, /data-testid=\{`floating-bar-color-\$\{index\}`\}/);
  assert.match(source, /data-testid=\{`custom-floating-bar-color-\$\{index\}`\}/);
  assert.doesNotMatch(source, /data-testid="button-floating-bar-quick-colors"/);
  assert.match(source, /insidePortaledMenu = target instanceof Element && target\.closest\([\s\S]*data-toolbar-flyout="compact"/);
  assert.match(source, /data-toolbar-theme=\{theme\}/);
  assert.match(source, /border-\[hsl\(220_16%_78%\/0\.9\)\]/);
  assert.match(source, /bg-\[hsl\(42_36%_99%\/0\.96\)\]/);
});
