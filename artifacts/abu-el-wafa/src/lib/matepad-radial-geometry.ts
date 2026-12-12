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
  _layout: MatepadArcLayout,
): { x: number; y: number } {
  return matepadToolArcOffset(angleRadians, radius, !fixedArcOnRight);
}

export function matepadStackedArcRadii(baseOrbitRadius: number): {
  fixedArcRadius: number;
  toolArcRadius: number;
} {
  const minimumGap = 48;
  const minimumFixedRadius = 40;
  const fixedArcRadius = Math.max(minimumFixedRadius, baseOrbitRadius - minimumGap);
  const toolArcRadius = Math.max(baseOrbitRadius, fixedArcRadius + minimumGap);
  return { fixedArcRadius, toolArcRadius };
}

export function matepadArcPath(radiusPx: number, openSize: number, side: 'left' | 'right'): string {
  const radius = radiusPx * 100 / openSize;
  const angle = 68 * Math.PI / 180;
  const xOffset = radius * Math.cos(angle);
  const yOffset = radius * Math.sin(angle);
  const format = (value: number) => Number(value.toFixed(3)).toString();
  const x = format(50 + (side === 'right' ? xOffset : -xOffset));
  const startY = format(50 - yOffset);
  const endY = format(50 + yOffset);
  const sweep = side === 'right' ? 1 : 0;
  return `M${x} ${startY} A${format(radius)} ${format(radius)} 0 0 ${sweep} ${x} ${endY}`;
}

export function matepadToolArcSide(layout: MatepadArcLayout, fixedArcOnRight: boolean): 'left' | 'right' {
  const range = matepadToolArcAngleRange(layout);
  const middleAngle = ((range.start + range.end) / 2) * Math.PI / 180;
  const { x } = matepadToolArcOffset(middleAngle, 1, !fixedArcOnRight);
  return x < 0 ? 'left' : 'right';
}
