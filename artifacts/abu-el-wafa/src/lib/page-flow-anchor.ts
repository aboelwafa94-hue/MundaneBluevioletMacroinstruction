export interface PageFlowAnchorLayout {
  horizontal: boolean;
  tops: number[];
  lefts: number[];
  ws: number[];
  hs: number[];
}

export interface PageFlowAnchor {
  anchorPage: number;
  anchorOffset: number;
}

export interface PageFlowGeometryAnchor extends PageFlowAnchor {
  anchorOffsetPx: number;
  horizontal: boolean;
  preserveFraction: boolean;
}

function lastStartAtOrBefore(starts: number[], position: number) {
  let low = 0;
  let high = starts.length - 1;
  let answer = 0;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (starts[middle] <= position) {
      answer = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return answer;
}

export function capturePageFlowAnchor(
  layout: PageFlowAnchorLayout,
  scrollTop: number,
  scrollLeft = 0,
): PageFlowAnchor {
  const starts = layout.horizontal ? layout.lefts : layout.tops;
  const extents = layout.horizontal ? layout.ws : layout.hs;
  if (!starts.length || !extents.length) return { anchorPage: 1, anchorOffset: 0 };

  const position = layout.horizontal ? scrollLeft : scrollTop;
  let index = lastStartAtOrBefore(starts, Math.max(0, position));
  if (starts[index] + extents[index] <= position && index < starts.length - 1) index += 1;
  return {
    anchorPage: index + 1,
    anchorOffset: Math.max(0, Math.min(1, (position - starts[index]) / Math.max(1, extents[index]))),
  };
}

/**
 * Captures a pixel-relative anchor for geometry-only relayouts. Keeping the
 * same point in CSS pixels prevents a page changing from a fallback size to its
 * measured size from moving the reader by a large fraction of that page.
 */
export function capturePageFlowGeometryAnchor(
  layout: PageFlowAnchorLayout,
  scrollTop: number,
  scrollLeft = 0,
  changedPageIndexes: ReadonlySet<number> = new Set(),
): PageFlowGeometryAnchor {
  const starts = layout.horizontal ? layout.lefts : layout.tops;
  const extents = layout.horizontal ? layout.ws : layout.hs;
  const position = layout.horizontal ? scrollLeft : scrollTop;
  if (!starts.length || !extents.length) {
    return { anchorPage: 1, anchorOffset: 0, anchorOffsetPx: 0, horizontal: layout.horizontal, preserveFraction: false };
  }
  let index = lastStartAtOrBefore(starts, Math.max(0, position));
  if (starts[index] + extents[index] <= position && index < starts.length - 1) index += 1;
  const extent = Math.max(1, extents[index]);
  const anchorOffsetPx = Math.max(0, position - starts[index]);
  return {
    anchorPage: index + 1,
    anchorOffset: Math.max(0, Math.min(1, anchorOffsetPx / extent)),
    anchorOffsetPx,
    horizontal: layout.horizontal,
    preserveFraction: changedPageIndexes.has(index),
  };
}

/** Resolves a geometry anchor, preserving its pixel offset unless that page itself changed size. */
export function pageFlowGeometryScrollPosition(
  layout: PageFlowAnchorLayout,
  anchor: PageFlowGeometryAnchor,
) {
  const starts = layout.horizontal ? layout.lefts : layout.tops;
  const extents = layout.horizontal ? layout.ws : layout.hs;
  if (!starts.length || !extents.length) return 0;
  const index = Math.max(0, Math.min(starts.length - 1, Math.floor(anchor.anchorPage) - 1));
  const extent = Math.max(1, extents[index]);
  const offset = !anchor.preserveFraction && anchor.horizontal === layout.horizontal
    ? Math.min(anchor.anchorOffsetPx, Math.max(0, extent - 1))
    : Math.max(0, Math.min(1, anchor.anchorOffset)) * extent;
  return starts[index] + offset;
}

/** Resolves a saved page-relative reading anchor against the current flow direction. */
export function pageFlowScrollPosition(layout: PageFlowAnchorLayout, anchor: PageFlowAnchor) {
  const starts = layout.horizontal ? layout.lefts : layout.tops;
  const extents = layout.horizontal ? layout.ws : layout.hs;
  if (!starts.length || !extents.length) return 0;
  const index = Math.max(0, Math.min(starts.length - 1, Math.floor(anchor.anchorPage) - 1));
  const offset = Math.max(0, Math.min(1, Number.isFinite(anchor.anchorOffset) ? anchor.anchorOffset : 0));
  return starts[index] + offset * extents[index];
}
