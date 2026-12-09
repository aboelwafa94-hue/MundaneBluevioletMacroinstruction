export const WHITEBOARD_PAGE_GAP = 4;

export type WhiteboardPageFlowAxis = 'horizontal' | 'vertical';

export interface WhiteboardPageFlow {
  lefts: number[];
  tops: number[];
  width: number;
  height: number;
}

/** Places already-scaled whiteboard pages while keeping the visible gap fixed in screen pixels. */
export function computeWhiteboardPageFlow(
  pages: Array<{ w: number; h: number }>,
  axis: WhiteboardPageFlowAxis,
): WhiteboardPageFlow {
  const lefts = Array.from({ length: pages.length }, () => 0);
  const tops = Array.from({ length: pages.length }, () => 0);
  const maxWidth = Math.max(0, ...pages.map(({ w }) => w));
  const maxHeight = Math.max(0, ...pages.map(({ h }) => h));

  if (axis === 'horizontal') {
    let left = 0;
    for (let index = 0; index < pages.length; index += 1) {
      lefts[index] = left;
      tops[index] = Math.round((maxHeight - pages[index].h) / 2);
      left += pages[index].w + WHITEBOARD_PAGE_GAP;
    }
    return {
      lefts,
      tops,
      width: pages.length ? left - WHITEBOARD_PAGE_GAP : 0,
      height: maxHeight,
    };
  }

  let top = 0;
  for (let index = 0; index < pages.length; index += 1) {
    tops[index] = top;
    top += pages[index].h + WHITEBOARD_PAGE_GAP;
  }
  return {
    lefts,
    tops,
    width: maxWidth,
    height: pages.length ? top - WHITEBOARD_PAGE_GAP : 0,
  };
}
