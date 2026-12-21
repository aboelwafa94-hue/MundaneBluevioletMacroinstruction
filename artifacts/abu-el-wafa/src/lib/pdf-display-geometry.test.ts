import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computePdfContinuousPageLayout,
  computePdfDisplayGeometry,
  getVisiblePdfPageRange,
  pageAnchorAtViewportCenter,
  pageAnchorAtViewportPoint,
  scaleZoomByFactor,
  scrollPageAnchorToViewportPoint,
  scrollToPageAnchor,
} from './pdf-display-geometry';
import { capturePageFlowAnchor, pageFlowScrollPosition } from './page-flow-anchor';
import { fitWidthReferenceWidth } from './fit-width-reference.mjs';
import { normalizeLayerView } from './whiteboard-state';

describe('PDF display geometry', () => {
  it('keeps fine zoom steps and preserves the existing zoom limits', () => {
    assert.equal(scaleZoomByFactor(10, 1.0014, 0.25, 12), 10.014);
    assert.equal(scaleZoomByFactor(11.999, 1.001, 0.25, 12), 12);
    assert.equal(scaleZoomByFactor(0.251, 0.5, 0.25, 4), 0.25);
  });

  it('fits portrait, landscape, long, and unusual pages without changing their ratio', () => {
    const pages = [
      [595, 842],
      [842, 595],
      [400, 1600],
      [1700, 500],
    ];
    for (const [width, height] of pages) {
      const fit = computePdfDisplayGeometry(width, height, 1360, 760, 'page');
      assert.ok(Math.abs(fit.width / fit.height - width / height) < 1e-8);
      assert.ok(fit.width <= 1360);
      assert.ok(fit.height <= 760);
    }
  });

  it('fills the viewport proportionally and exposes crop as a two-axis pan range', () => {
    const fill = computePdfDisplayGeometry(595, 842, 1360, 760, 'fill');
    assert.ok(Math.abs(fill.width / fill.height - 595 / 842) < 1e-8);
    assert.ok(fill.width >= 1360);
    assert.ok(fill.height >= 760);
    assert.ok(Math.abs(fill.contentWidth - 1360) < 1e-8);
    assert.ok(fill.contentHeight - 760 > 0);
  });

  it('keeps Stretch explicit and independent from proportional fit modes', () => {
    const stretched = computePdfDisplayGeometry(595, 842, 1360, 760, 'stretch');
    assert.ok(Math.abs(stretched.width - 1360) < 1e-8);
    assert.ok(Math.abs(stretched.height - 760) < 1e-8);
    assert.ok(Math.abs(stretched.width / stretched.height - 595 / 842) > 0.01);
    const fill = computePdfDisplayGeometry(595, 842, 1360, 760, 'fill');
    assert.ok(Math.abs(fill.width / 595 - fill.height / 842) < 1e-8);
  });

  it('recenters without changing zoom and preserves a page point through zoom changes', () => {
    const initial = computePdfDisplayGeometry(1700, 500, 1360, 760, 'fill');
    const centered = scrollToPageAnchor({
      pageLeft: initial.left, pageTop: initial.top, pageWidth: initial.width, pageHeight: initial.height,
      anchor: { x: 0.5, y: 0.5 }, viewportWidth: 1360, viewportHeight: 760,
      contentWidth: initial.contentWidth, contentHeight: initial.contentHeight,
    });
    assert.ok(Math.abs(centered.left - (initial.contentWidth - 1360) / 2) < 1e-8);
    assert.ok(Math.abs(centered.top - (initial.contentHeight - 760) / 2) < 1e-8);

    const anchor = pageAnchorAtViewportCenter({
      pageLeft: initial.left, pageTop: initial.top, pageWidth: initial.width, pageHeight: initial.height,
      scrollLeft: 90, scrollTop: 0, viewportWidth: 1360, viewportHeight: 760,
    });
    const zoomed = computePdfDisplayGeometry(1700, 500, 1360, 760, 'manual', initial.scale * 1.25);
    const restored = scrollToPageAnchor({
      pageLeft: zoomed.left, pageTop: zoomed.top, pageWidth: zoomed.width, pageHeight: zoomed.height,
      anchor, viewportWidth: 1360, viewportHeight: 760,
      contentWidth: zoomed.contentWidth, contentHeight: zoomed.contentHeight,
    });
    const preserved = pageAnchorAtViewportCenter({
      pageLeft: zoomed.left, pageTop: zoomed.top, pageWidth: zoomed.width, pageHeight: zoomed.height,
      scrollLeft: restored.left, scrollTop: restored.top, viewportWidth: 1360, viewportHeight: 760,
    });
    assert.ok(Math.abs(preserved.x - anchor.x) < 1e-8);
    assert.ok(Math.abs(preserved.y - anchor.y) < 1e-8);
  });

  it('keeps the point beneath an arbitrary zoom cursor stationary', () => {
    const initial = computePdfDisplayGeometry(1700, 500, 1360, 760, 'manual', 1.5);
    const viewportPoint = { x: 425, y: 280 };
    const anchor = pageAnchorAtViewportPoint({
      pageLeft: initial.left, pageTop: initial.top, pageWidth: initial.width, pageHeight: initial.height,
      scrollLeft: 90, scrollTop: 65, viewportX: viewportPoint.x, viewportY: viewportPoint.y,
    });
    const zoomed = computePdfDisplayGeometry(1700, 500, 1360, 760, 'manual', 1.8);
    const scroll = scrollPageAnchorToViewportPoint({
      pageLeft: zoomed.left, pageTop: zoomed.top, pageWidth: zoomed.width, pageHeight: zoomed.height,
      anchor, viewportX: viewportPoint.x, viewportY: viewportPoint.y,
      viewportWidth: 1360, viewportHeight: 760,
      contentWidth: zoomed.contentWidth, contentHeight: zoomed.contentHeight,
    });
    const preserved = pageAnchorAtViewportPoint({
      pageLeft: zoomed.left, pageTop: zoomed.top, pageWidth: zoomed.width, pageHeight: zoomed.height,
      scrollLeft: scroll.left, scrollTop: scroll.top,
      viewportX: viewportPoint.x, viewportY: viewportPoint.y,
    });
    assert.ok(Math.abs(preserved.x - anchor.x) < 1e-8);
    assert.ok(Math.abs(preserved.y - anchor.y) < 1e-8);
  });

  it('fits rotated current pages to fullscreen width and preserves their viewport anchor', () => {
    const sourcePages = [
      { w: 595, h: 842, rotation: 0 },
      { w: 1100, h: 700, rotation: 90 },
      { w: 400, h: 1600, rotation: 270 },
      { w: 1000, h: 1300, rotation: 0 },
    ];
    const pages = sourcePages.map(({ w, h, rotation }) => rotation === 90 || rotation === 270
      ? { w: h, h: w }
      : { w, h });
    const viewportWidth = 960;
    const viewportHeight = 640;

    for (const referencePage of [1, 2]) {
      const page = pages[referencePage];
      const fit = computePdfDisplayGeometry(page.w, page.h, viewportWidth, viewportHeight, 'width');
      const layout = computePdfContinuousPageLayout({
        pages, referencePage, viewportWidth, viewportHeight, mode: 'width', gap: 2,
      });
      const anchor = { x: 0.37, y: 0.62 };
      const viewportPoint = { x: viewportWidth / 2, y: viewportHeight / 2 };
      const scroll = scrollPageAnchorToViewportPoint({
        pageLeft: layout.lefts[referencePage],
        pageTop: layout.tops[referencePage],
        pageWidth: layout.ws[referencePage],
        pageHeight: layout.hs[referencePage],
        anchor,
        viewportX: viewportPoint.x,
        viewportY: viewportPoint.y,
        viewportWidth,
        viewportHeight,
        contentWidth: layout.totalWidth,
        contentHeight: layout.total,
      });
      const preservedPagePoint = pageAnchorAtViewportPoint({
        pageLeft: layout.lefts[referencePage],
        pageTop: layout.tops[referencePage],
        pageWidth: layout.ws[referencePage],
        pageHeight: layout.hs[referencePage],
        scrollLeft: scroll.left,
        scrollTop: scroll.top,
        viewportX: viewportPoint.x,
        viewportY: viewportPoint.y,
      });

      assert.ok(Math.abs(fit.width - viewportWidth) < 1e-8);
      assert.ok(Math.abs(fit.width / fit.height - page.w / page.h) < 1e-8);
      assert.equal(layout.ws[referencePage], viewportWidth);
      assert.ok(Math.abs(preservedPagePoint.y - anchor.y) < 1e-8);
    }
  });

  it('normalizes the proportional Fill and explicit Stretch modes as distinct saved view choices', () => {
    assert.equal(normalizeLayerView({ fit: 'fill' }).fit, 'fill');
    assert.equal(normalizeLayerView({ fit: 'stretch' }).fit, 'stretch');
    assert.equal(normalizeLayerView({ fit: 'unknown' }).fit, null);
  });

  it('fits every continuous page to the same width in Fit Width mode without distortion', () => {
    const pages = [
      { w: 600, h: 800 },
      { w: 1000, h: 700 },
      { w: 400, h: 1200 },
    ];
    const layout = computePdfContinuousPageLayout({
      pages, referencePage: 0, viewportWidth: 900, viewportHeight: 700, mode: 'width', gap: 20,
    });

    assert.equal(layout.tops.length, pages.length);
    assert.ok(layout.tops[0] < layout.tops[1] && layout.tops[1] < layout.tops[2]);
    assert.equal(layout.tops[1], layout.tops[0] + layout.hs[0] + 20);
    assert.equal(layout.tops[2], layout.tops[1] + layout.hs[1] + 20);
    assert.deepEqual(layout.ws, [900, 900, 900]);
    for (let index = 0; index < pages.length; index += 1) {
      assert.ok(Math.abs(layout.ws[index] / layout.hs[index] - pages[index].w / pages[index].h) < 0.002);
    }
    assert.notEqual(layout.scaleXs[0], layout.scaleXs[1], 'the fit scale is computed from each page width');
    assert.ok(layout.total > layout.hs.reduce((sum, height) => sum + height, 0));
    assert.equal(layout.averagePageHeight, layout.hs.reduce((sum, height) => sum + height, 0) / pages.length);
  });

  it('keeps shared scale outside Fit Width mode', () => {
    const layout = computePdfContinuousPageLayout({
      pages: [{ w: 600, h: 800 }, { w: 1000, h: 700 }],
      referencePage: 0,
      viewportWidth: 900,
      viewportHeight: 700,
      mode: 'manual',
      manualScale: 1.25,
      gap: 2,
    });

    assert.equal(layout.scaleXs[0], 1.25);
    assert.equal(layout.scaleXs[1], 1.25);
    assert.equal(layout.scaleYs[0], 1.25);
    assert.equal(layout.scaleYs[1], 1.25);
  });

  it('keeps the chosen manual zoom while normalizing continuous page widths', () => {
    const pages = [{ w: 600, h: 800 }, { w: 1000, h: 700 }, { w: 400, h: 1200 }];
    const layout = computePdfContinuousPageLayout({
      pages,
      referencePage: 0,
      viewportWidth: 900,
      viewportHeight: 700,
      mode: 'manual',
      manualScale: 1.25,
      normalizePageWidths: true,
      gap: 2,
    });

    assert.deepEqual(layout.ws, [750, 750, 750]);
    assert.equal(layout.scaleXs[0], 1.25, 'the reference page keeps the selected manual zoom');
    assert.notEqual(layout.scaleXs[0], layout.scaleXs[1], 'other pages are normalized by their own widths');
    for (let index = 0; index < pages.length; index += 1) {
      assert.ok(Math.abs(layout.ws[index] / layout.hs[index] - pages[index].w / pages[index].h) < 0.002);
    }
    assert.equal(layout.tops[1] - layout.tops[0] - layout.hs[0], 2);
    assert.equal(layout.lefts[0], layout.lefts[1]);
  });

  it('aligns the measured PDF pages 9 and 10 at a common Fit Width without distortion', () => {
    const pages = [
      { w: 554.88, h: 785.28 },
      { w: 568.32, h: 785.28 },
    ];
    const layout = computePdfContinuousPageLayout({
      pages,
      referencePage: 0,
      viewportWidth: 900,
      viewportHeight: 700,
      mode: 'width',
      gap: 2,
    });

    assert.deepEqual(layout.ws, [900, 900]);
    assert.equal(layout.lefts[0], layout.lefts[1]);
    for (let index = 0; index < pages.length; index += 1) {
      assert.ok(Math.abs(layout.ws[index] / layout.hs[index] - pages[index].w / pages[index].h) < 0.002);
    }
    assert.ok(Math.abs(layout.scaleXs[0] / layout.scaleXs[1] - 1.0242) < 0.0002);
    assert.equal(layout.tops[1] - layout.tops[0] - layout.hs[0], 2);
  });

  it('aligns the measured PDF pages 9 and 10 at manual zoom without changing its reference scale', () => {
    const pages = [
      { w: 554.88, h: 785.28 },
      { w: 568.32, h: 785.28 },
    ];
    const layout = computePdfContinuousPageLayout({
      pages,
      referencePage: 0,
      viewportWidth: 900,
      viewportHeight: 700,
      mode: 'manual',
      manualScale: 4,
      normalizePageWidths: true,
      gap: 2,
    });

    assert.equal(layout.ws[0], layout.ws[1]);
    assert.equal(layout.scaleXs[0], 4);
    assert.ok(Math.abs(layout.scaleXs[0] / layout.scaleXs[1] - 1.0242) < 0.0002);
    assert.ok(Math.abs(layout.ws[0] / layout.hs[0] - pages[0].w / pages[0].h) < 0.002);
    assert.ok(Math.abs(layout.ws[1] / layout.hs[1] - pages[1].w / pages[1].h) < 0.002);
  });

  it('aligns the measured PDF pages 13 and 14 from the fullscreen comparison at manual zoom', () => {
    const pages = [
      { w: 556.8, h: 785.28 },
      { w: 568.32, h: 785.28 },
    ];
    const layout = computePdfContinuousPageLayout({
      pages,
      referencePage: 0,
      viewportWidth: 960,
      viewportHeight: 700,
      mode: 'manual',
      manualScale: 4,
      normalizePageWidths: true,
      gap: 2,
    });

    assert.equal(layout.ws[0], layout.ws[1]);
    assert.equal(layout.scaleXs[0], 4);
    assert.ok(Math.abs(layout.scaleXs[0] / layout.scaleXs[1] - 1.0207) < 0.0002);
    assert.equal(layout.tops[1] - layout.tops[0] - layout.hs[0], 2);
  });

  it('keeps PDF page spacing at 2px after zoom, independent from whiteboard spacing', () => {
    const layout = computePdfContinuousPageLayout({
      pages: [{ w: 595, h: 842 }, { w: 842, h: 595 }, { w: 595, h: 842 }],
      referencePage: 0,
      viewportWidth: 960,
      viewportHeight: 640,
      mode: 'manual',
      manualScale: 1.65,
      gap: 2,
    });
    for (let index = 0; index < layout.tops.length - 1; index += 1) {
      assert.equal(layout.tops[index + 1] - layout.tops[index] - layout.hs[index], 2);
    }
  });

  it('refits a selected mixed-size PDF page after divider resize without moving the reading anchor', () => {
    const pages = [
      { w: 595, h: 842 },
      { w: 1200, h: 700 },
      { w: 420, h: 1400 },
      { w: 800, h: 1100 },
    ];
    const referencePage = 2;
    const parentWidth = 1280;
    const selectedPageWidth = pages[referencePage].w;
    const maxPageWidth = Math.max(...pages.map(({ w }) => w));
    const fitAtRatio = (ratio: number) => {
      const viewportWidth = Math.round(parentWidth * ratio - ratio * 6);
      const fitBasis = fitWidthReferenceWidth({
        layer: 'page',
        spread: false,
        horizontal: false,
        maxPtW: maxPageWidth,
        referencePageWidth: selectedPageWidth,
      });
      const zoom = Math.max(0.25, Math.min(4, (viewportWidth - 24) / fitBasis));
      const layout = computePdfContinuousPageLayout({
        pages,
        referencePage,
        viewportWidth,
        viewportHeight: 680,
        mode: 'manual',
        manualScale: zoom,
        gap: 2,
      });
      return { viewportWidth, zoom, layout, flow: { ...layout, horizontal: false } };
    };

    const beforeResize = fitAtRatio(0.38);
    const oldPageTop = beforeResize.layout.tops[referencePage];
    const oldPageHeight = beforeResize.layout.hs[referencePage];
    const oldScrollTop = oldPageTop + oldPageHeight * 0.43;
    const readingAnchor = capturePageFlowAnchor(beforeResize.flow, oldScrollTop);
    assert.equal(readingAnchor.anchorPage, referencePage + 1);
    assert.ok(Math.abs(readingAnchor.anchorOffset - 0.43) < 1e-8);

    const afterResize = fitAtRatio(0.66);
    const restoredScrollTop = pageFlowScrollPosition(afterResize.flow, readingAnchor);
    const restoredAnchor = capturePageFlowAnchor(afterResize.flow, restoredScrollTop);

    assert.equal(afterResize.layout.ws[referencePage], afterResize.viewportWidth - 24);
    assert.ok(afterResize.layout.ws[referencePage] <= afterResize.viewportWidth);
    assert.equal(restoredAnchor.anchorPage, readingAnchor.anchorPage);
    assert.ok(Math.abs(restoredAnchor.anchorOffset - readingAnchor.anchorOffset) < 1e-8);
    for (let index = 0; index < pages.length; index += 1) {
      assert.ok(Math.abs(
        afterResize.layout.ws[index] / afterResize.layout.hs[index] - pages[index].w / pages[index].h,
      ) < 0.01);
    }
  });

  it('supports a nearly invisible divider between continuous pages', () => {
    const layout = computePdfContinuousPageLayout({
      pages: [{ w: 600, h: 800 }, { w: 600, h: 800 }],
      referencePage: 0, viewportWidth: 900, viewportHeight: 700, mode: 'width', gap: 2,
    });
    assert.equal(layout.tops[1], layout.tops[0] + layout.hs[0] + 2);
    assert.equal(layout.total, layout.hs[0] + layout.hs[1] + 2);
  });

  it('uses the selected reference page for a stable fullscreen scale across mixed page sizes', () => {
    const layout = computePdfContinuousPageLayout({
      pages: [{ w: 600, h: 800 }, { w: 1200, h: 900 }],
      referencePage: 1,
      viewportWidth: 900,
      viewportHeight: 700,
      mode: 'page',
    });
    assert.equal(layout.ws[1], 900);
    assert.equal(layout.scaleXs[0], layout.scaleXs[1]);
    assert.equal(layout.scaleYs[0], layout.scaleYs[1]);
    assert.equal(layout.renderScales[0], layout.renderScales[1]);
  });

  it('tracks the visible and active pages while scrolling through the continuous fullscreen document', () => {
    const tops = [0, 620, 1240];
    const heights = [600, 600, 500];
    assert.deepEqual(getVisiblePdfPageRange(tops, heights, 0, 500), {
      first: 0, last: 0, current: 0,
    });
    assert.deepEqual(getVisiblePdfPageRange(tops, heights, 550, 500), {
      first: 0, last: 1, current: 1,
    });
    assert.deepEqual(getVisiblePdfPageRange(tops, heights, 1200, 500), {
      first: 1, last: 2, current: 2,
    });
  });

  it('keeps the final short page active at the end of a mixed-size document', () => {
    const tops = [0, 610, 1220];
    const heights = [600, 600, 300];
    assert.equal(getVisiblePdfPageRange(tops, heights, 600, 800).current, 1);
    assert.deepEqual(getVisiblePdfPageRange(tops, heights, 720, 800), {
      first: 1, last: 2, current: 2,
    });
  });
});
