export type SplitPaneOrientation = 'vertical' | 'horizontal';
export type SplitPaneDirection = 'ltr' | 'rtl';

export const SPLIT_PANE_MIN_RATIO: number;

export function splitRatioFromPointer(
  axisRatio: number,
  orientation: SplitPaneOrientation,
  direction: SplitPaneDirection,
): number;
