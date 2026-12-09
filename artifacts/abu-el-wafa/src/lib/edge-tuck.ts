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

/**
 * Closed matepad radial near a side edge: returns how far to slide it so only the centre icon stays
 * on screen, half hidden past the edge. Null when it is not at the edge (arc stays open as usual).
 * `centerOffset` is the centre icon's x inside the radial; the arc extends away from the edge.
 */
export function radialEdgeTuck(input: {
  left: number; width: number; parentWidth: number; centerOffset: number; arcOnRight: boolean; snap?: number;
}): { side: TuckSide; shift: number } | null {
  const snap = input.snap ?? EDGE_TUCK_SNAP_DISTANCE;
  const center = input.left + input.centerOffset;
  if (input.arcOnRight && input.left <= RADIAL_EDGE_MARGIN + snap) return { side: 'left', shift: -center };
  if (!input.arcOnRight && input.left + input.width >= input.parentWidth - RADIAL_EDGE_MARGIN - snap) {
    return { side: 'right', shift: input.parentWidth - center };
  }
  return null;
}
