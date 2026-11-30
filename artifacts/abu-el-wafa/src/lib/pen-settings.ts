export type PenSpeedPreset = 'fast' | 'balanced' | 'precise';
export type PenStabilizer = 'low' | 'medium' | 'high';
export type PenPressureMode = 'auto' | 'off';
export type HandwritingConversionMode = 'off' | 'manual';
export type PressureCapability = 'undetected' | 'available' | 'unavailable';

export interface PenSettings {
  speedPreset: PenSpeedPreset;
  smoothing: number;
  stabilizer: PenStabilizer;
  lowLatency: boolean;
  /** Draw a few predicted points ahead of the pen tip (visual only) so the line does not trail the pen. */
  predictStroke: boolean;
  handwritingEnhancement: boolean;
  handwritingConversionMode: HandwritingConversionMode;
  pressureMode: PenPressureMode;
  gapRepair: boolean;
  maxGapPx: number;
}

export type PointerSampleLike = Pick<PointerEvent, 'pointerId' | 'timeStamp' | 'clientX' | 'clientY' | 'pressure' | 'buttons'>;

/**
 * Keep coalesced pen samples chronological and remove only exact duplicate
 * samples. Distinct pressure readings at the same position remain available.
 */
export function orderAndDedupePointerSamples<T extends PointerSampleLike>(
  coalesced: readonly T[],
  terminal?: T | null,
): T[] {
  const candidates = [...coalesced, ...(terminal ? [terminal] : [])]
    .map((sample, index) => ({ sample, index }));
  const pointerId = terminal?.pointerId;
  const samePointer = pointerId == null
    ? candidates
    : candidates.filter(({ sample }) => sample.pointerId === pointerId);
  const outOfOrder = samePointer.some(({ sample }, index) =>
    index > 0
    && Number.isFinite(sample.timeStamp)
    && Number.isFinite(samePointer[index - 1]?.sample.timeStamp)
    && sample.timeStamp < samePointer[index - 1]!.sample.timeStamp);
  if (outOfOrder) {
    samePointer.sort((a, b) => {
      const aTime = Number.isFinite(a.sample.timeStamp) ? a.sample.timeStamp : a.index;
      const bTime = Number.isFinite(b.sample.timeStamp) ? b.sample.timeStamp : b.index;
      return aTime - bTime || a.index - b.index;
    });
  }

  const result: T[] = [];
  const seen = new Set<string>();
  for (const { sample } of samePointer) {
    const key = [
      sample.pointerId, sample.timeStamp, sample.clientX, sample.clientY,
      sample.pressure, sample.buttons,
    ].join(':');
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(sample);
  }
  return result;
}

export function shouldStartNewPenSegment({
  gapPx,
  maxGapPx,
  elapsedMs,
  androidAutoInputRouting,
  pointCount,
  pointerType,
}: {
  gapPx: number;
  maxGapPx: number;
  elapsedMs: number;
  androidAutoInputRouting: boolean;
  pointCount: number;
  pointerType?: string;
}) {
  // A held pointer is still one stroke: ordinary sparse samples during quick
  // movement must connect instead of becoming isolated round-capped dots.
  // Split only after a long pause plus a genuinely large discontinuity.
  const severeGapPx = Math.max(maxGapPx * 4, maxGapPx + 64);
  // A real pen reports samples in bursts while moving fast, so a pen stroke only
  // splits after a long stall; touch and mouse keep the 200 ms rule.
  const pauseMs = pointerType === 'pen' ? 1000 : 200;
  const longPause = Number.isFinite(elapsedMs) && elapsedMs >= pauseMs;
  return !androidAutoInputRouting && pointCount >= 2 && longPause && gapPx > severeGapPx;
}

export const PEN_SETTINGS_KEY = 'aew:pen-settings';

export const DEFAULT_PEN_SETTINGS: PenSettings = {
  speedPreset: 'balanced',
  smoothing: 0,
  stabilizer: 'low',
  lowLatency: true,
  predictStroke: true,
  handwritingEnhancement: false,
  handwritingConversionMode: 'off',
  pressureMode: 'auto',
  gapRepair: false,
  maxGapPx: 24,
};

export const TACT_OPTIMIZED_SETTINGS: PenSettings = {
  speedPreset: 'fast',
  smoothing: 0,
  stabilizer: 'low',
  lowLatency: true,
  predictStroke: true,
  handwritingEnhancement: false,
  handwritingConversionMode: 'off',
  pressureMode: 'auto',
  gapRepair: false,
  maxGapPx: 24,
};

export function normalizePenSettings(value: unknown): PenSettings {
  const input = value && typeof value === 'object' ? value as Partial<PenSettings> : {};
  return {
    speedPreset: ['fast', 'balanced', 'precise'].includes(input.speedPreset ?? '')
      ? input.speedPreset as PenSpeedPreset : DEFAULT_PEN_SETTINGS.speedPreset,
    smoothing: Number.isFinite(input.smoothing) ? Math.max(0, Math.min(100, Math.round(input.smoothing!))) : DEFAULT_PEN_SETTINGS.smoothing,
    stabilizer: ['low', 'medium', 'high'].includes(input.stabilizer ?? '')
      ? input.stabilizer as PenStabilizer : DEFAULT_PEN_SETTINGS.stabilizer,
    lowLatency: typeof input.lowLatency === 'boolean' ? input.lowLatency : DEFAULT_PEN_SETTINGS.lowLatency,
    predictStroke: typeof input.predictStroke === 'boolean' ? input.predictStroke : DEFAULT_PEN_SETTINGS.predictStroke,
    handwritingEnhancement: typeof input.handwritingEnhancement === 'boolean' ? input.handwritingEnhancement : DEFAULT_PEN_SETTINGS.handwritingEnhancement,
    handwritingConversionMode: input.handwritingConversionMode === 'manual' ? 'manual' : 'off',
    pressureMode: input.pressureMode === 'off' ? 'off' : 'auto',
    gapRepair: typeof input.gapRepair === 'boolean' ? input.gapRepair : DEFAULT_PEN_SETTINGS.gapRepair,
    maxGapPx: Number.isFinite(input.maxGapPx) ? Math.max(4, Math.min(64, Math.round(input.maxGapPx!))) : DEFAULT_PEN_SETTINGS.maxGapPx,
  };
}

/** Point filtering is immediate (no trailing timer or delayed render). */
export function filterPenPoint(previous: { x: number; y: number }, next: { x: number; y: number }, settings: PenSettings) {
  const speed = settings.speedPreset === 'balanced' ? 0.06 : settings.speedPreset === 'precise' ? 0.12 : 0;
  const stabilizer = settings.stabilizer === 'medium' ? 0.07 : settings.stabilizer === 'high' ? 0.16 : 0;
  const smoothing = (settings.smoothing / 100) * 0.62;
  const enhancement = settings.handwritingEnhancement ? 0.08 : 0;
  const latencyTradeoff = settings.lowLatency ? 0 : 0.08;
  const alpha = Math.max(0.2, 1 - Math.min(0.8, speed + stabilizer + smoothing + enhancement + latencyTradeoff));
  return { x: previous.x + (next.x - previous.x) * alpha, y: previous.y + (next.y - previous.y) * alpha };
}

export function penSampleDistance(settings: PenSettings) {
  return settings.speedPreset === 'fast' ? 1.2 : settings.speedPreset === 'balanced' ? 0.55 : 0.12;
}
