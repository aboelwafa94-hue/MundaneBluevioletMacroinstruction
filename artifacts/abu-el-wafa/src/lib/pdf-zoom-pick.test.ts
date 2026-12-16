import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'node:test';
import { applyPdfZoomPick, consumePdfZoomPickPointer, togglePdfZoomPickMode } from './pdf-zoom-pick';

describe('fullscreen PDF point-pick zoom', () => {
  it('keeps the selected direction armed across repeated point taps', () => {
    const first = applyPdfZoomPick(1, 'in');
    const second = applyPdfZoomPick(first.zoom, first.mode);
    assert.deepEqual(first, { zoom: 1.15, mode: 'in' });
    assert.deepEqual(second, { zoom: 1.32, mode: 'in' });
  });

  it('supports repeated zoom-out taps and respects fullscreen limits', () => {
    assert.deepEqual(applyPdfZoomPick(1.15, 'out'), { zoom: 1, mode: 'out' });
    assert.deepEqual(applyPdfZoomPick(12, 'in'), { zoom: 12, mode: 'in' });
    assert.deepEqual(applyPdfZoomPick(0.25, 'out'), { zoom: 0.25, mode: 'out' });
  });

  it('toggles the active picker off and switches directly between directions', () => {
    assert.equal(togglePdfZoomPickMode(null, 'in'), 'in');
    assert.equal(togglePdfZoomPickMode('in', 'in'), null);
    assert.equal(togglePdfZoomPickMode('in', 'out'), 'out');
  });

  it('consumes mouse, touch, and stylus taps before they can start an annotation', () => {
    for (const pointerType of ['mouse', 'touch', 'pen']) {
      let prevented = false;
      let stopped = false;
      let annotationStarted = false;
      const zoomPoints: Array<{ clientX: number; clientY: number }> = [];
      const event = {
        isPrimary: true,
        button: 0,
        pointerType,
        clientX: 245,
        clientY: 380,
        preventDefault: () => { prevented = true; },
        stopPropagation: () => { stopped = true; },
      };

      const consumed = consumePdfZoomPickPointer({
        isFullscreenPdf: true,
        mode: 'in',
        event,
        zoomAtPoint: (point) => zoomPoints.push(point),
      });
      if (!stopped) annotationStarted = true;

      assert.equal(consumed, true, `${pointerType} pointer should be captured`);
      assert.equal(prevented, true, `${pointerType} pointer should not perform its default action`);
      assert.equal(stopped, true, `${pointerType} pointer should not reach the annotation layer`);
      assert.equal(annotationStarted, false, `${pointerType} pointer must not start a mark`);
      assert.deepEqual(zoomPoints, [{ clientX: 245, clientY: 380 }]);
    }
  });

  it('accepts Windows Wacom pen-tip contact reported as non-primary or button -1', () => {
    for (const event of [
      { isPrimary: false, button: 0, buttons: 1 },
      { isPrimary: false, button: -1, buttons: 1 },
    ]) {
      let zoomed = false;
      const consumed = consumePdfZoomPickPointer({
        isFullscreenPdf: true,
        mode: 'in',
        allowNonPrimaryPen: true,
        event: {
          ...event,
          pointerType: 'pen',
          clientX: 120,
          clientY: 240,
          preventDefault: () => undefined,
          stopPropagation: () => undefined,
        },
        zoomAtPoint: () => { zoomed = true; },
      });
      assert.equal(consumed, true);
      assert.equal(zoomed, true);
    }
  });

  it('does not accept non-primary pen contact outside the Windows fallback', () => {
    let zoomed = false;
    consumePdfZoomPickPointer({
      isFullscreenPdf: true,
      mode: 'in',
      allowNonPrimaryPen: false,
      event: {
        isPrimary: false,
        button: -1,
        buttons: 1,
        pointerType: 'pen',
        clientX: 120,
        clientY: 240,
        preventDefault: () => undefined,
        stopPropagation: () => undefined,
      },
      zoomAtPoint: () => { zoomed = true; },
    });
    assert.equal(zoomed, false);
  });

  it('blocks a secondary press without applying a zoom step', () => {
    let stopped = false;
    let zoomed = false;
    const consumed = consumePdfZoomPickPointer({
      isFullscreenPdf: true,
      mode: 'out',
      event: {
        isPrimary: false,
        button: 2,
        clientX: 80,
        clientY: 90,
        preventDefault: () => undefined,
        stopPropagation: () => { stopped = true; },
      },
      zoomAtPoint: () => { zoomed = true; },
    });
    assert.equal(consumed, true);
    assert.equal(stopped, true);
    assert.equal(zoomed, false);
  });

  it('wires the fullscreen surface to consume pointer input before annotation handlers', async () => {
    const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
    assert.match(workspace, /if \(consumePdfZoomPickPointer\(\{[\s\S]*?isFullscreenPdf: isPdfFullscreen,[\s\S]*?mode: zoomPickMode,[\s\S]*?zoomAtPoint: zoomAtPickedPoint,[\s\S]*?\}\)\) return;/);
  });

  it('fits the page to width from the normal and fullscreen zoom controls', async () => {
    const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
    assert.match(workspace, /const fitCurrentPdfWidth = useCallback\(\(\) => \{\s*if \(!isPdfFullscreen\) return;[\s\S]*?applyFitMode\('width'\);/);
    assert.match(workspace, /data-testid="button-fullscreen-fit-page"[\s\S]*?onClick=\{\(\) => isPdfFullscreen \? fitCurrentPdfWidth\(\) : applyFitMode\('width'\)\}[\s\S]*?<ArrowLeftRight className="size-\[22px\](?: [^"]*)?"/);
    assert.doesNotMatch(workspace.match(/const fitCurrentPdfWidth = useCallback\(\(\) => \{[\s\S]*?\n  \}, \[[^\n]+/)?.[0] ?? '', /toggleFullscreen/);
  });

  it('keeps normal Fit Page anchored to the page where the mode was selected', async () => {
    const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
    assert.match(workspace, /const fitPageReferencePage = useRef\(initialPage\)/);
    assert.match(workspace, /if \(nextFit === 'page' && layer === 'page'\) fitPageReferencePage\.current = page/);
    assert.match(workspace, /sizes\[fitPageReferencePage\.current - 1\] \?\? sizes\[0\]/);
    const fitEffect = workspace.match(/useEffect\(\(\) => \{\s*if \(splitDividerDragging \|\| splitResizeAwaitingFitRef\.current\) return;\s*if \(!sizes \|\| !box\.w\) return;[\s\S]*?\n  \}, \[fit, fitRequest,[^\n]+/)?.[0] ?? '';
    assert.ok(fitEffect, 'Fit Page effect remains identifiable');
    const fitDependencies = fitEffect.match(/\}, \[([^\]]+)\]\)/)?.[1] ?? '';
    assert.ok(fitDependencies, 'Fit Page dependencies remain identifiable');
    assert.doesNotMatch(fitDependencies, /(^|,\s*)page(,|$)/, 'passive page changes must not trigger another fit calculation');
  });

  it('clears point-picking and enables writing when a drawing tool is selected', async () => {
    const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
    assert.match(workspace, /const setTool = useCallback\(\(tool: Tool(?:,\s*temporarySelection = false)?\) => \{[\s\S]*?setZoomPickMode\(null\);\s*if \(tool === 'select'\) \{\s*if \(presenterOn \|\| remote\.presenter\.visible\) stopPresenter\(\);\s*\} else if \(inputMode !== 'write' \|\| presenterOn \|\| remote\.presenter\.visible\) \{\s*switchInputMode\('write'\);/);
    assert.match(workspace, /interactive=\{p\.inputMode === 'write' && !p\.presenter/);
  });

  it('renders written ink in page coordinates so zoom does not thicken it visually', async () => {
    const annotationLayer = await readFile(new URL('../components/annotation-layer.tsx', import.meta.url), 'utf8');
    assert.match(annotationLayer, /scaleInkStrokeForZoom\(o, scale\)/);
    assert.match(annotationLayer, /viewBox=\{inkFrame\.viewBox\}/);
  });
});
