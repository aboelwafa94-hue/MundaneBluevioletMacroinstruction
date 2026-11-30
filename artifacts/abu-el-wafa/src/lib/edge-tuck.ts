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
