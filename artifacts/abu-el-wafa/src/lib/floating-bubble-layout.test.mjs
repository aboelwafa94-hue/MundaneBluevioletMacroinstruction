import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  clampFloatingBubblePosition,
  floatingBubblesShouldGroup,
  resizeFloatingWindowFromCorner,
  scaleFloatingWindow,
  separateFloatingBubblePositions,
  shouldAutoCollapseFloatingWindow,
} from './floating-bubble-layout.mjs';

test('floating bubbles remain reachable inside the viewport', () => {
  assert.deepEqual(
    clampFloatingBubblePosition({ x: -80, y: -10 }, { width: 320, height: 240 }),
    { x: 8, y: 8 },
  );
  assert.deepEqual(
    clampFloatingBubblePosition({ x: 900, y: 900 }, { width: 320, height: 240 }),
    { x: 264, y: 184 },
  );
});

test('each collapsed PDF window gets its own preview bubble and close action', async () => {
  const [workspace, bubbles, styles] = await Promise.all([
    readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../components/floating-bubble-stack.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../components/calculator.css', import.meta.url), 'utf8'),
  ]);
  assert.match(workspace, /id: `pdf:\$\{floatingWindow\.id\}`/);
  assert.match(workspace, /onDismiss: \(\) => floatingBubbleActionsRef\.current\.close\(floatingWindow\.id\)/);
  assert.match(workspace, /doc\.kind !== 'pdf'[\s\S]*floatingPdfThumbnailFallbacksRef\.current\[doc\.id\]/);
  assert.match(workspace, /const lease = await acquirePdfDocument\(doc\.id, blob, controller\.signal\)/);
  assert.match(workspace, /const thumbnail = await renderPdfFirstPageThumbnail\(lease\.pdf\)/);
  assert.match(workspace, /setFloatingPdfThumbnailFallbacks\(\(current\) => current\[doc\.id\]/);
  assert.match(workspace, /onOpen: \(\) => floatingBubbleActionsRef\.current\.restore\(floatingWindow\.id\)/);
  assert.match(workspace, /useFloatingBubbles\(pdfBubbles\)/);
  assert.match(bubbles, /bubble\.thumbnail\s*\?\s*<span[^>]*floating-mini-document-cover/);
  assert.match(bubbles, /<img src=\{bubble\.thumbnail\} alt="" draggable=\{false\}/);
  assert.match(bubbles, /: <BookOpen aria-hidden="true"/);
  assert.match(bubbles, /data-testid="floating-bubble-trash-drop-zone"/);
  assert.match(bubbles, /border-border\/60 bg-\[hsl\(221_46%_8%\/\.68\)\] text-muted-foreground/);
  assert.match(bubbles, /scale-110 border-destructive bg-destructive text-destructive-foreground/);
  assert.match(bubbles, /if \(drag\.id === 'group'\) \{\s*setPendingDismiss\(dismissTargets\)/);
  assert.match(bubbles, /title=\{t\('تأكيد إغلاق العناصر المطوية'/);
  assert.match(bubbles, /const restoreBubble = \(bubble: FloatingBubbleRegistration\) => \{\s*setExpanded\(false\);\s*bubble\.onOpen\(\);/);
  assert.match(bubbles, /size-12 touch-none place-items-center/);
  assert.match(bubbles, /if \(ignoreClickRef\.current\) return;\s*restoreBubble\(bubble\);/);
  assert.match(bubbles, /!isEdgeBubble && 'theme-chrome'/);
  assert.match(styles, /\.floating-bubble-button\[data-bubble-kind="pdf"\]\[data-bubble-docked="right"\] \.floating-bubble-shell-pdf/);
  assert.match(styles, /\.floating-bubble-button\[data-bubble-kind="pdf"\]\s*\{[^}]*background:\s*transparent !important/s);
  assert.match(styles, /\.floating-mini-document-cover img\s*\{[^}]*object-fit:\s*cover/s);
});

test('bubbles group only when the dragged bubble reaches the merge target', () => {
  assert.equal(floatingBubblesShouldGroup({ x: 100, y: 100 }, { x: 150, y: 100 }), true);
  assert.equal(floatingBubblesShouldGroup({ x: 100, y: 100 }, { x: 160, y: 100 }), false);
  assert.equal(floatingBubblesShouldGroup(null, { x: 100, y: 100 }), false);
});

test('automatic floating-window collapse happens on the primary PDF unless pinned', () => {
  assert.equal(shouldAutoCollapseFloatingWindow({ primaryPdf: true }), true);
  assert.equal(shouldAutoCollapseFloatingWindow({ primaryPdf: true, pinned: true }), false);
  assert.equal(shouldAutoCollapseFloatingWindow({ primaryPdf: true, fullscreen: true }), true);
  assert.equal(shouldAutoCollapseFloatingWindow({ primaryPdf: false }), false);
});

test('document-surface interaction auto-collapses the calculator and primary PDFs collapse floating windows', async () => {
  const [workspace, calculator] = await Promise.all([
    readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../components/calculator.tsx', import.meta.url), 'utf8'),
  ]);
  assert.match(calculator, /document\.addEventListener\('pointerdown', minimizeFromDocumentSurface, true\)/);
  assert.match(calculator, /target\.closest\('\[data-testid="calculator"\]'\)/);
  assert.match(calculator, /target\.closest\('\[data-testid="workspace-scroll"\]'\)/);
  assert.match(calculator, /minimizeIfUnpinned\(\)/);
  assert.match(workspace, /onPrimaryPdfSurfaceInteract=\{pane === 'primary' \? collapseFloatingWindowsFromPrimaryPdf : undefined\}/);
  assert.match(workspace, /meta\?\.kind === 'pdf' && layer === 'page'\) onPrimaryPdfSurfaceInteract\?\.\(\)/);
  assert.match(workspace, /testId\('button-pin-floating'\)/);
  assert.match(calculator, /data-testid="button-pin-calculator"/);
  assert.match(calculator, /aew:calculator-bubble-pinned/);
});

test('floating window size controls scale and clamp the window inside fullscreen viewport bounds', () => {
  const enlarged = scaleFloatingWindow(
    { x: 760, y: 560, width: 400, height: 360 },
    { width: 1000, height: 700 },
    1.12,
  );
  assert.deepEqual(enlarged, { x: 552, y: 297, width: 448, height: 403 });

  const reduced = scaleFloatingWindow(enlarged, { width: 1000, height: 700 }, 1 / 1.12);
  assert.equal(reduced.width, 400);
  assert.equal(reduced.height, 360);
  assert.ok(reduced.x + reduced.width <= 1000);
  assert.ok(reduced.y + reduced.height <= 700);

  const smallViewport = scaleFloatingWindow(
    { x: 0, y: 0, width: 470, height: 510 },
    { width: 280, height: 240 },
    1.12,
  );
  assert.deepEqual(smallViewport, { x: 0, y: 0, width: 280, height: 240 });

  const smaller = Array.from({ length: 12 }, () => null).reduce(
    (rect) => scaleFloatingWindow(rect, { width: 1000, height: 800 }, 1 / 1.12),
    { x: 0, y: 0, width: 470, height: 510 },
  );
  assert.deepEqual(smaller, { x: 0, y: 0, width: 220, height: 180 });
});

test('both lower floating-window corners resize both axes and preserve the opposite horizontal edge', () => {
  const start = { x: 250, y: 120, width: 470, height: 510 };
  const rightCorner = resizeFloatingWindowFromCorner(
    start, { width: 1000, height: 800 }, 'right', -400, -400,
  );
  assert.deepEqual(rightCorner, { ...start, width: 220, height: 180 });

  const leftCorner = resizeFloatingWindowFromCorner(
    start, { width: 1000, height: 800 }, 'left', 300, -400,
  );
  assert.deepEqual(leftCorner, { x: 500, y: 120, width: 220, height: 180 });
  assert.equal(leftCorner.x + leftCorner.width, start.x + start.width);

  const expanded = resizeFloatingWindowFromCorner(
    start, { width: 1000, height: 800 }, 'right', 1000, 1000,
  );
  assert.deepEqual(expanded, { x: 250, y: 120, width: 750, height: 680 });
  assert.ok(expanded.x + expanded.width <= 1000);
  assert.ok(expanded.y + expanded.height <= 800);
});

test('primary and floating PDFs have separate fullscreen controls and states', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(workspace, /data-testid="button-primary-pdf-fullscreen"/,
    'the redundant standalone fullscreen bubble should stay removed');
  assert.match(workspace, /testId\('button-primary-pdf-fullscreen-from-floating'\)/);
  assert.match(workspace, /aew:toggle-primary-pdf-fullscreen/);
  assert.match(workspace, /if \(pane !== 'primary'\) return;/);
  assert.match(workspace, /testId\('button-floating-pdf-fullscreen'\)/);
  assert.match(workspace, /testId\('button-floating-size-down'\)/);
  assert.match(workspace, /testId\('button-floating-size-up'\)/);
  assert.match(workspace, /testId\('button-primary-pdf-fullscreen-from-floating'\)/);
  assert.match(workspace, /data-floating-fullscreen=\{isWindowFullscreen \? 'true' : 'false'\}/);
  assert.match(workspace, /inset: 0, zIndex: 999/);
  assert.match(workspace, /testId\('floating-pdf-resize'\)/);
  assert.match(workspace, /testId\('floating-pdf-resize-left'\)/);
  assert.match(workspace, /startFloatingResize\(floatingWindow\.id, 'left', event\)/);
  assert.match(workspace, /startFloatingResize\(floatingWindow\.id, 'right', event\)/);
  assert.match(workspace, /floatingFitRevision/);
});

test('fullscreen keeps essential controls fixed and folds secondary actions into a labeled menu', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  assert.match(workspace, /data-testid="fullscreen-top-utility-controls"[^]*max-w-\[calc\(100vw-8rem\)\][^]*gap-2/);
  assert.match(workspace, /fullscreenModeMenu[\s\S]*fullscreenToggleButton[\s\S]*fullscreenUtilityMenu/);
  assert.match(workspace, /data-testid="button-fullscreen-utility-menu"/);
  assert.match(workspace, /data-testid="button-fullscreen-files"[\s\S]*DropdownMenuItem/);
  assert.match(workspace, /data-testid="button-open-teacher-tools-fullscreen"[\s\S]*DropdownMenuItem/);
  assert.match(workspace, /data-testid="button-geometry-tools-fullscreen"[\s\S]*DropdownMenuItem/);
  assert.match(workspace, /data-testid="fullscreen-right-utility-controls"[\s\S]*button-fullscreen-back-library/);
  assert.match(workspace, /data-testid="fullscreen-floating-actions"[^]*absolute right-3 top-3 z-\[90\]/);
  assert.match(workspace, /grid size-10 shrink-0 touch-manipulation place-items-center/);
});

test('fullscreen utility buttons keep touch targets while using compact theme-aware surfaces', async () => {
  const [workspace, styles] = await Promise.all([
    readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../index.css', import.meta.url), 'utf8'),
  ]);
  assert.match(workspace, /data-testid="button-workspace-open-mode-menu"[\s\S]*?grid size-10/);
  assert.match(workspace, /data-testid="button-fullscreen-toggle-pinned"[\s\S]*?grid size-10/);
  assert.match(workspace, /data-testid="button-fullscreen-utility-menu"[\s\S]*?grid size-10/);
  assert.match(workspace, /data-testid="button-fullscreen-back-library"[\s\S]*?grid size-10/);
  assert.match(styles, /\[data-testid="fullscreen-top-utility-controls"\] button::before,[\s\S]*?inset: 5px/);
  assert.match(styles, /background-color: hsl\(var\(--background\) \/ \.72\)/);
  assert.match(styles, /color: hsl\(var\(--foreground\)\) !important/);
  assert.match(styles, /data-fullscreen-top-merged="true"\]\) \[data-testid="fullscreen-top-utility-controls"\] button::before,[\s\S]*?display: none/);
});

test('ungrouped bubbles are separated and clamped even near a screen edge', () => {
  const [first, second] = separateFloatingBubblePositions(
    { x: 8, y: 100 },
    { width: 320, height: 240 },
  );
  assert.ok(first.x >= 8 && second.x + 48 <= 312);
  assert.ok(Math.abs(second.x - first.x) > 48);
  assert.equal(first.y, second.y);
});
