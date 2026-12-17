export type MatepadArcLayout = 'stacked' | 'opposed';
export type MatepadArcPinMode = 'automatic' | 'one' | 'both';
export interface MatepadArcAngleRange { start: number; end: number }
export interface MatepadArcVisibleLayout {
  visibleCount: number;
  range: MatepadArcAngleRange;
}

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

export function matepadToolArcAngleRange(layout: MatepadArcLayout): MatepadArcAngleRange {
  return layout === 'stacked'
    ? { start: -90, end: 90 }
    : { start: 90, end: 270 };
}

/** Fits equal-size touch targets along an arc without overlapping their centers. */
export function matepadArcVisibleLayout(
  itemCount: number,
  radius: number,
  availableRange: MatepadArcAngleRange,
  hitDiameter = 36,
  maximumVisible = 6,
  edgeClearance = 0,
): MatepadArcVisibleLayout {
  const safeItemCount = Number.isFinite(itemCount) ? Math.max(0, Math.floor(itemCount)) : 0;
  const safeMaximum = Number.isFinite(maximumVisible) ? Math.max(0, Math.floor(maximumVisible)) : 0;
  const safeRadius = Number.isFinite(radius) ? Math.max(0, radius) : 0;
  const safeDiameter = Number.isFinite(hitDiameter) ? Math.max(0, hitDiameter) : 0;
  const rangeStart = Number.isFinite(availableRange.start) ? availableRange.start : 0;
  const rangeEnd = Number.isFinite(availableRange.end) ? availableRange.end : rangeStart;
  const low = Math.min(rangeStart, rangeEnd);
  const high = Math.max(rangeStart, rangeEnd);
  const edgeInsetDegrees = safeRadius > 0 && edgeClearance > 0
    ? Math.asin(Math.min(1, edgeClearance / safeRadius)) * 180 / Math.PI
    : 0;
  const safeLow = Math.min(high, low + edgeInsetDegrees);
  const safeHigh = Math.max(low, high - edgeInsetDegrees);
  const middle = (safeLow + safeHigh) / 2;
  const availableDegrees = safeHigh - safeLow;
  if (safeItemCount === 0 || safeMaximum === 0) {
    return { visibleCount: 0, range: { start: middle, end: middle } };
  }

  const requestedCount = Math.min(safeItemCount, safeMaximum);
  const angleStep = safeRadius > 0 && safeDiameter > 0
    ? 2 * Math.asin(Math.min(1, safeDiameter / (2 * safeRadius))) * 180 / Math.PI
    : 180;
  const fitCount = angleStep > 0
    ? Math.floor((availableDegrees + 1e-7) / angleStep) + 1
    : requestedCount;
  const visibleCount = Math.max(1, Math.min(requestedCount, fitCount));
  if (visibleCount <= 1) {
    return { visibleCount, range: { start: middle, end: middle } };
  }
  const span = Math.min(availableDegrees, angleStep * (visibleCount - 1));
  return { visibleCount, range: { start: middle - span / 2, end: middle + span / 2 } };
}

/** Finds the smallest orbit that fits the requested count while keeping full buttons inside a half-arc. */
export function matepadArcRadiusForVisibleCount(
  itemCount: number,
  availableRange: MatepadArcAngleRange,
  hitDiameter = 36,
  maximumVisible = 6,
  edgeClearance = hitDiameter / 2,
  minimumRadius = 0,
  maximumRadius = Number.POSITIVE_INFINITY,
): number {
  const safeItemCount = Number.isFinite(itemCount) ? Math.max(0, Math.floor(itemCount)) : 0;
  const safeMaximum = Number.isFinite(maximumVisible) ? Math.max(0, Math.floor(maximumVisible)) : 0;
  const targetCount = Math.min(safeItemCount, safeMaximum);
  const lowBound = Math.max(0, Number.isFinite(minimumRadius) ? minimumRadius : 0);
  const highBound = Number.isFinite(maximumRadius)
    ? Math.max(lowBound, maximumRadius)
    : Math.max(lowBound, Math.max(hitDiameter, 1) * 16);
  if (targetCount <= 1) return lowBound;

  const fits = (candidateRadius: number) => matepadArcVisibleLayout(
    safeItemCount, candidateRadius, availableRange, hitDiameter, safeMaximum, edgeClearance,
  ).visibleCount >= targetCount;
  if (!fits(highBound)) return highBound;
  if (fits(lowBound)) return lowBound;

  let low = lowBound;
  let high = highBound;
  for (let iteration = 0; iteration < 40; iteration += 1) {
    const middle = (low + high) / 2;
    if (fits(middle)) high = middle;
    else low = middle;
  }
  return Math.ceil(high * 100) / 100;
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

export function matepadStackedArcRadii(
  baseOrbitRadius: number,
  itemDiameter = 36,
  visibleClearance = 12,
): {
  fixedArcRadius: number;
  toolArcRadius: number;
  radialGap: number;
} {
  const radialGap = Math.max(0, itemDiameter) + Math.max(0, visibleClearance);
  const minimumToolRadius = 40;
  // Keep tool buttons at full size while using a compact, calculated orbit.
  // The second arc remains outside it by one button diameter plus clearance.
  const toolArcRadius = Math.max(minimumToolRadius, baseOrbitRadius);
  const fixedArcRadius = toolArcRadius + radialGap;
  return { fixedArcRadius, toolArcRadius, radialGap };
}

export function matepadRadialCanvasSize(
  outerArcRadius: number,
  itemDiameter: number,
  optionHitAreaReach = 16,
  customOffsetExtent = 0,
): number {
  const fullHitExtent = Math.max(0, itemDiameter) / 2 + Math.max(0, optionHitAreaReach);
  return Math.ceil(2 * (Math.max(0, outerArcRadius) + fullHitExtent + Math.max(0, customOffsetExtent)));
}

export type MatepadRadialAnchorSide = 'left' | 'right' | 'center';
export type MatepadRadialAnchorVertical = 'top' | 'bottom' | 'center';

/** Converts a viewport-space center correction into the toolbar containing block's local CSS pixels. */
export function matepadRadialViewportDeltaToLocalOffset(input: {
  deltaX: number;
  deltaY: number;
  parentLayoutWidth: number;
  parentLayoutHeight: number;
  parentRectWidth: number;
  parentRectHeight: number;
}): MatepadArcOffset {
  const scaleX = input.parentLayoutWidth > 0 && input.parentRectWidth > 0
    ? input.parentRectWidth / input.parentLayoutWidth : 1;
  const scaleY = input.parentLayoutHeight > 0 && input.parentRectHeight > 0
    ? input.parentRectHeight / input.parentLayoutHeight : 1;
  return {
    x: input.deltaX / (Number.isFinite(scaleX) && scaleX > 0 ? scaleX : 1),
    y: input.deltaY / (Number.isFinite(scaleY) && scaleY > 0 ? scaleY : 1),
  };
}

/** Calculates the open-state translation that keeps the scaled closed center at the same screen point. */
export function matepadRadialCenterAnchorOffset(input: {
  canvasSize: number;
  openRootHeight: number;
  closedRootWidth: number;
  closedRootHeight: number;
  closedSurfaceWidth: number;
  closedSurfaceHeight: number;
  closedScale: number;
  closedCenterX: number;
  closedCenterY: number;
  horizontalSide: MatepadRadialAnchorSide;
  verticalSide: MatepadRadialAnchorVertical;
}): MatepadArcOffset {
  const scale = Number.isFinite(input.closedScale) ? Math.max(0, input.closedScale) : 0;
  // The closed surface is scaled around its own center, so its contents also
  // receive this origin offset inside the unscaled surface's bounding box.
  const closedCenterX = input.closedSurfaceWidth * (1 - scale) / 2 + input.closedCenterX * scale;
  const closedCenterY = input.closedSurfaceHeight * (1 - scale) / 2 + input.closedCenterY * scale;
  const x = input.horizontalSide === 'left'
    ? closedCenterX - input.canvasSize / 2
    : input.horizontalSide === 'right'
      ? input.canvasSize / 2 - input.closedRootWidth + closedCenterX
      : closedCenterX - input.closedRootWidth / 2;
  const y = input.verticalSide === 'top'
    ? closedCenterY - input.canvasSize / 2
    : input.verticalSide === 'bottom'
      ? input.openRootHeight - input.canvasSize / 2 - input.closedRootHeight + closedCenterY
      : (input.openRootHeight - input.canvasSize) / 2 + closedCenterY - input.closedRootHeight / 2;
  return { x, y };
}

export interface MatepadArcOffset {
  x: number;
  y: number;
}

function clampMatepadOffsetVector(offset: MatepadArcOffset, maximumLength: number): MatepadArcOffset {
  const length = Math.hypot(offset.x, offset.y);
  const limit = Math.max(0, maximumLength);
  if (!Number.isFinite(length) || length <= limit || length === 0) {
    return Number.isFinite(length) ? { ...offset } : { x: 0, y: 0 };
  }
  const scale = limit / length;
  return { x: offset.x * scale, y: offset.y * scale };
}

export function resolveMatepadStackedArcGeometry(input: {
  baseOrbitRadius: number;
  itemDiameter: number;
  visibleClearance: number;
  maximumCanvasSize: number;
  toolOffset: MatepadArcOffset;
  fixedOffset: MatepadArcOffset;
  optionHitAreaReach?: number;
}) {
  const optionHitAreaReach = input.optionHitAreaReach ?? 16;
  const radii = matepadStackedArcRadii(input.baseOrbitRadius, input.itemDiameter, input.visibleClearance);
  const hitExtent = Math.max(0, input.itemDiameter) / 2 + Math.max(0, optionHitAreaReach);
  const maxCanvas = Math.max(0, input.maximumCanvasSize);
  const maxOuterRadiusAtZeroOffset = Math.max(0, maxCanvas / 2 - hitExtent);
  const toolArcRadius = Math.min(
    radii.toolArcRadius,
    Math.max(0, maxOuterRadiusAtZeroOffset - radii.radialGap),
  );
  const fixedArcRadius = toolArcRadius + radii.radialGap;
  const toolOffset = clampMatepadOffsetVector(
    input.toolOffset,
    maxOuterRadiusAtZeroOffset - toolArcRadius,
  );
  const fixedOffset = clampMatepadOffsetVector(
    input.fixedOffset,
    maxOuterRadiusAtZeroOffset - fixedArcRadius,
  );
  const outerExtent = Math.max(
    toolArcRadius + Math.hypot(toolOffset.x, toolOffset.y),
    fixedArcRadius + Math.hypot(fixedOffset.x, fixedOffset.y),
  );
  return {
    toolArcRadius,
    fixedArcRadius,
    radialGap: radii.radialGap,
    toolOffset,
    fixedOffset,
    canvasSize: Math.min(maxCanvas, matepadRadialCanvasSize(
      outerExtent, input.itemDiameter, optionHitAreaReach,
    )),
  };
}

export function matepadArcPath(radiusPx: number, openSize: number, side: 'left' | 'right'): string {
  return matepadArcPathForRange(radiusPx, openSize, side === 'right' ? 1 : -1, { start: -90, end: 90 });
}

export function matepadArcPathForRange(
  radiusPx: number,
  openSize: number,
  horizontalDirection: 1 | -1,
  range: MatepadArcAngleRange,
): string {
  const radius = Math.max(0, radiusPx) * 100 / Math.max(1, openSize);
  const pointAt = (angleDegrees: number) => {
    const angle = angleDegrees * Math.PI / 180;
    return {
      x: 50 + horizontalDirection * Math.cos(angle) * radius,
      y: 50 + Math.sin(angle) * radius,
    };
  };
  const start = pointAt(range.start);
  const end = pointAt(range.end);
  const format = (value: number) => Number(value.toFixed(3)).toString();
  const sweep = horizontalDirection * (range.end - range.start) >= 0 ? 1 : 0;
  return `M${format(start.x)} ${format(start.y)} A${format(radius)} ${format(radius)} 0 0 ${sweep} ${format(end.x)} ${format(end.y)}`;
}

export function matepadToolArcSide(layout: MatepadArcLayout, fixedArcOnRight: boolean): 'left' | 'right' {
  const range = matepadToolArcAngleRange(layout);
  const middleAngle = ((range.start + range.end) / 2) * Math.PI / 180;
  const { x } = matepadToolArcOffset(middleAngle, 1, !fixedArcOnRight);
  return x < 0 ? 'left' : 'right';
}
