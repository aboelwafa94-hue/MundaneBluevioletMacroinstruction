import type { WorkspaceFileDropLayout } from './workspace-file-drawer';

export type SplitPaneOrientation = 'vertical' | 'horizontal';
export type SplitPaneDirection = 'ltr' | 'rtl';
export type SplitPane = 'primary' | 'secondary';

export const SPLIT_PANE_MIN_RATIO: number;
export const SPLIT_DIVIDER_COLLAPSE_EDGE: number;

export function splitRatioFromPointer(
  axisRatio: number,
  orientation: SplitPaneOrientation,
  direction: SplitPaneDirection,
): number;
export function splitPaneToCollapseFromPointer(
  axisRatio: number,
  orientation: SplitPaneOrientation,
  direction: SplitPaneDirection,
  edgeThreshold?: number,
): SplitPane | null;
export function collapseWorkspacePane(
  layout: WorkspaceFileDropLayout,
  pane: SplitPane,
): WorkspaceFileDropLayout;
