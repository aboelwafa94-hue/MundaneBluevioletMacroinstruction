export type TuckSide = 'left' | 'right';

export const EDGE_TUCK_SNAP_DISTANCE = 28;
export const EDGE_TUCK_IDLE_MS = 4000;

/** Which side edge a button at x (left coordinate) is close enough to tuck into, or null. */
export function edgeTuckSide(x: number, viewportWidth: number, hitSize: number, edgeGap: number, snap = EDGE_TUCK_SNAP_DISTANCE): TuckSide | null {
  const maxX = viewportWidth - hitSize - edgeGap;
  if (x <= edgeGap + snap) return 'left';
  if (x >= maxX - snap) return 'right';
  return null;
}

/** Left coordinate that leaves half of the button hidden past the screen edge. */
export function tuckedLeft(side: TuckSide, viewportWidth: number, hitSize: number): number {
  return side === 'left' ? -Math.round(hitSize / 2) : viewportWidth - Math.round(hitSize / 2);
}

export const RADIAL_EDGE_MARGIN = 8;

/** Identifies the edge interaction mode without translating the toolbar's centre away from its touch point. */
export function radialEdgeTuck(input: {
  left: number; width: number; parentWidth: number; arcOnRight: boolean; snap?: number;
}): { side: TuckSide } | null {
  const snap = input.snap ?? EDGE_TUCK_SNAP_DISTANCE;
  if (input.arcOnRight && input.left <= RADIAL_EDGE_MARGIN + snap) return { side: 'left' };
  if (!input.arcOnRight && input.left + input.width >= input.parentWidth - RADIAL_EDGE_MARGIN - snap) {
    return { side: 'right' };
  }
  return null;
}

/** An edge-opened arc remains latched even as its open geometry changes. */
export function isEdgeRadialExpanded(radialLevel: number, edgeTuckExpanded: boolean): boolean {
  return radialLevel > 0 && edgeTuckExpanded;
}
