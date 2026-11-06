import type { WhiteboardOrientation, WhiteboardViewMode } from './whiteboard-model';

export interface WhiteboardViewFrame {
  pageWidth: number;
  pageHeight: number;
  paperWidth: number;
  paperHeight: number;
  paperLeft: number;
  paperTop: number;
  contentLeft: number;
  contentTop: number;
  contentWidth: number;
  contentHeight: number;
  contentScaleX: number;
  contentScaleY: number;
  contentScale: number;
}

/** Compute a view frame without changing saved annotation/image coordinates. */
export function calculateWhiteboardViewFrame(
  viewportWidth: number,
  viewportHeight: number,
  contentWidth: number,
  contentHeight: number,
  orientation: WhiteboardOrientation,
  viewMode: WhiteboardViewMode,
): WhiteboardViewFrame {
  const viewW = Math.max(1, Number.isFinite(viewportWidth) ? viewportWidth : 1);
  const viewH = Math.max(1, Number.isFinite(viewportHeight) ? viewportHeight : 1);
  const logicalW = Math.max(1, Number.isFinite(contentWidth) ? contentWidth : 1);
  const logicalH = Math.max(1, Number.isFinite(contentHeight) ? contentHeight : 1);
  const pageWidth = orientation === 'landscape' ? Math.max(logicalW, logicalH) : Math.min(logicalW, logicalH);
  const pageHeight = orientation === 'landscape' ? Math.min(logicalW, logicalH) : Math.max(logicalW, logicalH);

  let paperWidth: number;
  let paperHeight: number;
  if (viewMode === 'stretch') {
    paperWidth = viewW;
    paperHeight = viewH;
  } else {
    const widthScale = viewW / pageWidth;
    const heightScale = viewH / pageHeight;
    const uniformScale = viewMode === 'fill'
      ? Math.max(widthScale, heightScale)
      : Math.min(widthScale, heightScale);
    paperWidth = pageWidth * uniformScale;
    paperHeight = pageHeight * uniformScale;
  }

  const contentScale = viewMode === 'stretch'
    ? 1
    : Math.min(paperWidth / logicalW, paperHeight / logicalH);
  const contentWidthOnPage = viewMode === 'stretch' ? paperWidth : logicalW * contentScale;
  const contentHeightOnPage = viewMode === 'stretch' ? paperHeight : logicalH * contentScale;

  return {
    pageWidth,
    pageHeight,
    paperWidth,
    paperHeight,
    paperLeft: Math.max(0, (viewW - paperWidth) / 2),
    paperTop: Math.max(0, (viewH - paperHeight) / 2),
    contentLeft: (paperWidth - contentWidthOnPage) / 2,
    contentTop: (paperHeight - contentHeightOnPage) / 2,
    contentWidth: viewMode === 'stretch' ? logicalW : contentWidthOnPage,
    contentHeight: viewMode === 'stretch' ? logicalH : contentHeightOnPage,
    contentScaleX: viewMode === 'stretch' ? paperWidth / logicalW : contentScale,
    contentScaleY: viewMode === 'stretch' ? paperHeight / logicalH : contentScale,
    contentScale,
  };
}
