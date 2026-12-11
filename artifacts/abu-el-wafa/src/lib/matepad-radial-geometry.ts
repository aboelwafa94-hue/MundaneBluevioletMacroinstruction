export type MatepadArcLayout = 'stacked' | 'opposed';
export type MatepadArcPinMode = 'automatic' | 'one' | 'both';

export function normalizeMatepadArcPinMode(value: unknown): MatepadArcPinMode {
  return value === 'one' || value === 'both' ? value : 'automatic';
}

export function matepadPinnedArcLevel(mode: MatepadArcPinMode): 0 | 1 | 2 {
  return mode === 'one' ? 1 : mode === 'both' ? 2 : 0;
}

export function normalizeMatepadArcOffset(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(-70, Math.min(70, Math.round(value)));
}

export function normalizeMatepadArcLayout(value: unknown, hasSavedPresentation: boolean): MatepadArcLayout {
  if (value === 'stacked' || value === 'opposed') return value;
  return hasSavedPresentation ? 'opposed' : 'stacked';
}

export function matepadToolArcAngleRange(layout: MatepadArcLayout): { start: number; end: number } {
  return layout === 'stacked'
    ? { start: -68, end: 68 }
    : { start: 130, end: 260 };
}

export function matepadToolArcOffset(
  angleRadians: number,
  radius: number,
  toolArcOnRight: boolean,
): { x: number; y: number } {
  const horizontalDirection = toolArcOnRight ? -1 : 1;
  return {
    x: Math.cos(angleRadians) * radius * horizontalDirection,
    y: Math.sin(angleRadians) * radius,
  };
}

export function matepadToolArcOffsetForLayout(
  angleRadians: number,
  radius: number,
  fixedArcOnRight: boolean,
  layout: MatepadArcLayout,
  verticalOffset = 0,
): { x: number; y: number } {
  const offset = matepadToolArcOffset(angleRadians, radius, !fixedArcOnRight);
  return {
    x: offset.x,
    y: offset.y + (layout === 'stacked' ? verticalOffset : 0),
  };
}

export function matepadToolArcSide(layout: MatepadArcLayout, fixedArcOnRight: boolean): 'left' | 'right' {
  const range = matepadToolArcAngleRange(layout);
  const middleAngle = ((range.start + range.end) / 2) * Math.PI / 180;
  const { x } = matepadToolArcOffset(middleAngle, 1, !fixedArcOnRight);
  return x < 0 ? 'left' : 'right';
}
