export type SplitPaneOrientation = 'vertical' | 'horizontal';
export type SplitPaneDirection = 'ltr' | 'rtl';

export function splitRatioFromPointer(
  axisRatio: number,
  orientation: SplitPaneOrientation,
  direction: SplitPaneDirection,
): number;
