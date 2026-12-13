import { ACTIONS, type ActionId } from './remote';

export type WorkspaceFileDrawerMode = 'handle' | 'edge';
export type WorkspaceFileDrawerAction = 'library' | 'open-documents' | 'none' | ActionId;
export type WorkspaceFileDrawerEdge = 'left' | 'right';
export type AndroidEdgeSwipeZone = 'narrow' | 'balanced' | 'wide';
export type AndroidEdgeSwipeDistance = 'short' | 'balanced' | 'long';

export type WorkspaceFileDrawerSettings = {
  mode: WorkspaceFileDrawerMode;
  leftAction: WorkspaceFileDrawerAction;
  rightAction: WorkspaceFileDrawerAction;
  handleLengthPercent: number;
  androidTouchZone: AndroidEdgeSwipeZone;
  androidTouchDistance: AndroidEdgeSwipeDistance;
};

export const WORKSPACE_EDGE_SHORTCUT_ACTIONS = ACTIONS.filter(
  (action) => action.id !== 'clearPage' && action.id !== 'deleteSelection',
);
export const WORKSPACE_FILE_DRAWER_SETTINGS_KEY = 'aew:workspace-file-drawer';
export const DEFAULT_WORKSPACE_FILE_DRAWER_SETTINGS: WorkspaceFileDrawerSettings = {
  mode: 'edge',
  leftAction: 'open-documents',
  rightAction: 'library',
  handleLengthPercent: 5,
  androidTouchZone: 'wide',
  androidTouchDistance: 'balanced',
};

const drawerModes = new Set<WorkspaceFileDrawerMode>(['handle', 'edge']);
const androidTouchZones = new Set<AndroidEdgeSwipeZone>(['narrow', 'balanced', 'wide']);
const androidTouchDistances = new Set<AndroidEdgeSwipeDistance>(['short', 'balanced', 'long']);
const drawerActions = new Set<string>([
  'library', 'open-documents', 'none', ...WORKSPACE_EDGE_SHORTCUT_ACTIONS.map((action) => action.id),
]);

export function normalizeWorkspaceFileDrawerSettings(value: unknown): WorkspaceFileDrawerSettings {
  const saved = value && typeof value === 'object' ? value as Partial<WorkspaceFileDrawerSettings> : {};
  return {
    mode: drawerModes.has(saved.mode as WorkspaceFileDrawerMode)
      ? saved.mode as WorkspaceFileDrawerMode
      : DEFAULT_WORKSPACE_FILE_DRAWER_SETTINGS.mode,
    leftAction: drawerActions.has(saved.leftAction ?? '')
      ? saved.leftAction as WorkspaceFileDrawerAction
      : DEFAULT_WORKSPACE_FILE_DRAWER_SETTINGS.leftAction,
    rightAction: drawerActions.has(saved.rightAction ?? '')
      ? saved.rightAction as WorkspaceFileDrawerAction
      : DEFAULT_WORKSPACE_FILE_DRAWER_SETTINGS.rightAction,
    handleLengthPercent: Number.isFinite(saved.handleLengthPercent)
      ? Math.max(2, Math.min(100, Math.round(saved.handleLengthPercent!)))
      : DEFAULT_WORKSPACE_FILE_DRAWER_SETTINGS.handleLengthPercent,
    androidTouchZone: androidTouchZones.has(saved.androidTouchZone as AndroidEdgeSwipeZone)
      ? saved.androidTouchZone as AndroidEdgeSwipeZone
      : DEFAULT_WORKSPACE_FILE_DRAWER_SETTINGS.androidTouchZone,
    androidTouchDistance: androidTouchDistances.has(saved.androidTouchDistance as AndroidEdgeSwipeDistance)
      ? saved.androidTouchDistance as AndroidEdgeSwipeDistance
      : DEFAULT_WORKSPACE_FILE_DRAWER_SETTINGS.androidTouchDistance,
  };
}

export function workspaceEdgeSwipeTuning(settings: WorkspaceFileDrawerSettings, androidTouch: boolean) {
  if (!androidTouch) {
    return { activationWidth: 36, triggerDistance: 38, horizontalDominance: 1.25 };
  }
  return {
    activationWidth: settings.androidTouchZone === 'narrow' ? 18 : settings.androidTouchZone === 'balanced' ? 27 : 36,
    triggerDistance: settings.androidTouchDistance === 'short' ? 20 : settings.androidTouchDistance === 'long' ? 36 : 28,
    horizontalDominance: 1.15,
  };
}

export const WORKSPACE_FILE_CARD_DRAG_THRESHOLD_PX = 8;
export const WORKSPACE_FILE_CARD_TOUCH_HOLD_MS = 350;

export function classifyWorkspaceFileCardTouchMove(dx: number, dy: number): 'pending' | 'scroll' | 'cancel' {
  if (Math.hypot(dx, dy) < WORKSPACE_FILE_CARD_DRAG_THRESHOLD_PX) return 'pending';
  return Math.abs(dy) >= Math.abs(dx) * 1.15 ? 'scroll' : 'cancel';
}

export function isWithinWorkspaceEdgeSwipeZone(
  edge: WorkspaceFileDrawerEdge,
  pointerX: number,
  left: number,
  right: number,
  activationWidth: number,
) {
  const distanceFromEdge = edge === 'left' ? pointerX - left : right - pointerX;
  return distanceFromEdge >= 0 && distanceFromEdge <= activationWidth;
}

export function isInwardEdgeSwipe(
  edge: WorkspaceFileDrawerEdge,
  dx: number,
  dy: number,
  threshold = 38,
  horizontalDominance = 1.25,
) {
  const inward = edge === 'left' ? dx >= threshold : dx <= -threshold;
  return inward && Math.abs(dx) >= Math.abs(dy) * horizontalDominance;
}

export function workspaceFileDrawerActionForEdge(
  settings: WorkspaceFileDrawerSettings,
  edge: WorkspaceFileDrawerEdge,
): WorkspaceFileDrawerAction {
  return edge === 'left' ? settings.leftAction : settings.rightAction;
}

export type WorkspaceFileDropTarget =
  | 'primary'
  | 'floating'
  | 'split-left'
  | 'split-right'
  | 'split-top'
  | 'split-bottom'
  | 'pane-primary'
  | 'pane-secondary';
export type WorkspacePaneViewScope = 'primary' | 'secondary';

export function workspaceViewStorageKey(baseKey: string, scope: WorkspacePaneViewScope | null = null) {
  return scope ? `${baseKey}:pane:${scope}` : baseKey;
}

export function closeDuplicatePdfPane(layout: WorkspaceFileDropLayout, closingPane: WorkspacePaneViewScope): WorkspaceFileDropLayout {
  if (!layout.secondaryId || layout.primaryId !== layout.secondaryId) return layout;
  return {
    ...layout,
    mode: 'single',
    secondaryId: null,
    activePane: 'primary',
    maximizedPane: null,
    primaryViewSource: closingPane === 'primary' ? 'secondary' : 'primary',
  };
}

export type WorkspaceFileRect = { left: number; top: number; right: number; bottom: number };

function contains(rect: WorkspaceFileRect | null | undefined, x: number, y: number) {
  return !!rect && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}

export function isWorkspaceFileDrawerDrop(
  x: number,
  y: number,
  drawerRects: Array<WorkspaceFileRect | null | undefined>,
) {
  return drawerRects.some((rect) => contains(rect, x, y));
}

export function shouldCloseWorkspaceFileDrawerOnDragOut(
  x: number,
  y: number,
  sourceDrawerRect: WorkspaceFileRect | null | undefined,
  alreadyClosed: boolean,
) {
  return !alreadyClosed && !!sourceDrawerRect && !contains(sourceDrawerRect, x, y);
}

export function resolveWorkspaceFileDropTarget(options: {
  mode: 'single' | 'split' | 'floating' | 'compare';
  x: number;
  y: number;
  canvas: WorkspaceFileRect;
  floating?: WorkspaceFileRect | null;
  primaryPane?: WorkspaceFileRect | null;
  secondaryPane?: WorkspaceFileRect | null;
  floatingVisible?: boolean;
}): WorkspaceFileDropTarget {
  const { mode, x, y, canvas } = options;
  if (mode === 'floating' && options.floatingVisible && contains(options.floating, x, y)) return 'floating';
  if (mode === 'split' || mode === 'compare') {
    if (contains(options.primaryPane, x, y)) return 'pane-primary';
    if (contains(options.secondaryPane, x, y)) return 'pane-secondary';
    return 'pane-primary';
  }

  const width = Math.max(1, canvas.right - canvas.left);
  const height = Math.max(1, canvas.bottom - canvas.top);
  const relativeX = Math.max(0, Math.min(1, (x - canvas.left) / width));
  const relativeY = Math.max(0, Math.min(1, (y - canvas.top) / height));
  const edges = [
    { distance: relativeX, target: 'split-left' as const },
    { distance: 1 - relativeX, target: 'split-right' as const },
    { distance: relativeY, target: 'split-top' as const },
    { distance: 1 - relativeY, target: 'split-bottom' as const },
  ].sort((a, b) => a.distance - b.distance);
  const nearest = edges[0];
  return nearest && nearest.distance <= 0.2 ? nearest.target : 'primary';
}

export type WorkspaceFileDropLayout = {
  openIds: string[];
  primaryId: string;
  secondaryId: string | null;
  activePane: 'primary' | 'secondary';
  mode: 'single' | 'split' | 'floating' | 'compare';
  orientation: 'vertical' | 'horizontal';
  ratio: number;
  syncScroll: boolean;
  syncZoom: boolean;
  maximizedPane: 'primary' | 'secondary' | null;
  primaryViewSource?: WorkspacePaneViewScope | null;
  floating: { x: number; y: number; width: number; height: number; opacity: number; pinned: boolean; hidden: boolean };
};

function addOpenId(openIds: string[], id: string) {
  return openIds.includes(id) ? openIds : [...openIds, id];
}

export function applyWorkspaceFileDrop(
  layout: WorkspaceFileDropLayout,
  target: WorkspaceFileDropTarget,
  droppedId: string,
  isRtl: boolean,
  allowDuplicatePdf = false,
): WorkspaceFileDropLayout {
  const openIds = addOpenId(layout.openIds, droppedId);
  if (target === 'floating') {
    if (layout.secondaryId === droppedId || layout.primaryId === droppedId) return layout;
    return { ...layout, openIds, secondaryId: droppedId, activePane: 'secondary', maximizedPane: null };
  }
  if (target === 'primary') {
    if (layout.primaryId === droppedId) return layout;
    if (layout.mode === 'single' && layout.primaryId) {
      return {
        ...layout,
        openIds,
        secondaryId: droppedId,
        activePane: 'secondary',
        mode: 'split',
        orientation: 'vertical',
        ratio: 0.5,
        maximizedPane: null,
      };
    }
    if (layout.mode === 'floating' && layout.secondaryId === droppedId) {
      return { ...layout, openIds, primaryId: layout.secondaryId, secondaryId: layout.primaryId, activePane: 'primary', maximizedPane: null };
    }
    return { ...layout, openIds, primaryId: droppedId, activePane: 'primary', maximizedPane: null };
  }
  if (target === 'pane-primary' || target === 'pane-secondary') {
    const pane = target === 'pane-primary' ? 'primary' : 'secondary';
    const otherId = pane === 'primary' ? layout.secondaryId : layout.primaryId;
    const paneId = pane === 'primary' ? layout.primaryId : layout.secondaryId;
    if (paneId === droppedId) return layout;
    if (otherId === droppedId && allowDuplicatePdf) {
      return {
        ...layout,
        openIds,
        primaryId: pane === 'primary' ? droppedId : layout.primaryId,
        secondaryId: pane === 'secondary' ? droppedId : layout.secondaryId,
        activePane: pane,
        maximizedPane: null,
      };
    }
    if (otherId === droppedId) {
      return {
        ...layout,
        openIds,
        primaryId: layout.secondaryId ?? layout.primaryId,
        secondaryId: layout.primaryId,
        activePane: pane,
        maximizedPane: null,
      };
    }
    return {
      ...layout,
      openIds,
      primaryId: pane === 'primary' ? droppedId : layout.primaryId,
      secondaryId: pane === 'secondary' ? droppedId : layout.secondaryId,
      activePane: pane,
      maximizedPane: null,
    };
  }

  if (layout.primaryId === droppedId && !allowDuplicatePdf) return layout;
  const orientation = target === 'split-left' || target === 'split-right' ? 'vertical' : 'horizontal';
  const newOnPrimary = target === 'split-top' || target === 'split-right' && isRtl || target === 'split-left' && !isRtl;
  const primaryId = newOnPrimary ? droppedId : layout.primaryId;
  const secondaryId = newOnPrimary ? layout.primaryId : droppedId;
  return {
    ...layout,
    openIds,
    primaryId,
    secondaryId,
    activePane: newOnPrimary ? 'primary' : 'secondary',
    mode: 'split',
    orientation,
    ratio: 0.5,
    maximizedPane: null,
  };
}

export function swapWorkspacePanes(layout: WorkspaceFileDropLayout): WorkspaceFileDropLayout {
  if (!layout.secondaryId) return layout;
  return {
    ...layout,
    primaryId: layout.secondaryId,
    secondaryId: layout.primaryId,
    maximizedPane: null,
  };
}

export function toggleWorkspaceSplitOrientation(layout: WorkspaceFileDropLayout): WorkspaceFileDropLayout {
  return {
    ...layout,
    orientation: layout.orientation === 'vertical' ? 'horizontal' : 'vertical',
    maximizedPane: null,
  };
}
