export type SplitPaneOrientation = 'vertical' | 'horizontal';
export type SplitPaneDirection = 'ltr' | 'rtl';

export const SPLIT_PANE_MIN_RATIO: number;

export function splitRatioFromPointer(
  axisRatio: number,
  orientation: SplitPaneOrientation,
  direction: SplitPaneDirection,
): number;

export function splitDividerEndAxis(
  reason: 'pointerup' | 'pointercancel',
  eventAxis: number,
  latestAxis: number | null,
): number | null;
