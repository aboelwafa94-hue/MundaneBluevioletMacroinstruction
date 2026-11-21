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

/** Resolves a saved page-relative reading anchor against the current flow direction. */
export function pageFlowScrollPosition(layout: PageFlowAnchorLayout, anchor: PageFlowAnchor) {
  const starts = layout.horizontal ? layout.lefts : layout.tops;
  const extents = layout.horizontal ? layout.ws : layout.hs;
  if (!starts.length || !extents.length) return 0;
  const index = Math.max(0, Math.min(starts.length - 1, Math.floor(anchor.anchorPage) - 1));
  const offset = Math.max(0, Math.min(1, Number.isFinite(anchor.anchorOffset) ? anchor.anchorOffset : 0));
  return starts[index] + offset * extents[index];
}
