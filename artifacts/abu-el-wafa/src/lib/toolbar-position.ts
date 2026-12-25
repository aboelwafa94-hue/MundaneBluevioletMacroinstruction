export type ToolbarDock = 'top' | 'bottom' | 'left' | 'right' | 'float';

export interface ToolbarPositionState {
  dock: ToolbarDock;
  x: number;
  y: number;
  positioned: boolean;
}

export interface ToolbarDragDropInput {
  pointerX: number;
  pointerY: number;
  offsetX: number;
  offsetY: number;
  parentWidth: number;
  parentHeight: number;
  toolbarWidth: number;
  toolbarHeight: number;
  snapDistance?: number;
}

const DOCKS: ToolbarDock[] = ['top', 'bottom', 'left', 'right', 'float'];
const DEFAULT_X = 80;
const DEFAULT_Y = 80;

export function toolbarDockAxis(dock: ToolbarDock): 'horizontal' | 'vertical' {
  return dock === 'left' || dock === 'right' ? 'vertical' : 'horizontal';
}

export function shouldExpandFloatingBarAfterDrop(style: string, dock: ToolbarDock): boolean {
  return style === 'compact' && dock !== 'float';
}

export function expandCompactToolbarForNormalView<T extends { style: string; collapsed: boolean }>(
  state: T,
): Omit<T, 'collapsed'> & { collapsed: boolean } {
  return state.style === 'compact' ? { ...state, collapsed: false } : state;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

export function mapToolbarDragOffset(offset: number, sourceLength: number, targetLength: number): number {
  const target = Math.max(0, Number.isFinite(targetLength) ? targetLength : 0);
  const source = Math.max(0, Number.isFinite(sourceLength) ? sourceLength : 0);
  if (source === 0) return target / 2;
  const ratio = clamp(Number.isFinite(offset) ? offset / source : 0.5, 0, 1);
  return ratio * target;
}

export function clampToolbarToBounds(input: {
  x: number;
  y: number;
  parentWidth: number;
  parentHeight: number;
  toolbarWidth: number;
  toolbarHeight: number;
  margin?: number;
}): { x: number; y: number } {
  const margin = Math.max(0, Number.isFinite(input.margin) ? input.margin! : 0);
  return {
    x: clamp(input.x, 0, input.parentWidth - input.toolbarWidth - margin),
    y: clamp(input.y, 0, input.parentHeight - input.toolbarHeight - margin),
  };
}

export function normalizeToolbarPosition(value: Partial<ToolbarPositionState> | null | undefined): ToolbarPositionState {
  const dock = DOCKS.includes(value?.dock as ToolbarDock) ? value!.dock as ToolbarDock : 'top';
  const x = Number.isFinite(value?.x) ? clamp(Number(value!.x), 0, 100_000) : DEFAULT_X;
  const y = Number.isFinite(value?.y) ? clamp(Number(value!.y), 0, 100_000) : DEFAULT_Y;
  // Older saved states did not have `positioned`. Recover custom coordinates
  // from those states, while keeping the original centered first-run layout.
  const positioned = typeof value?.positioned === 'boolean'
    ? value.positioned
    : dock === 'float' || x !== DEFAULT_X || y !== DEFAULT_Y;
  return { dock, x, y, positioned };
}

export function resolveToolbarDragDrop(input: ToolbarDragDropInput): ToolbarPositionState {
  const {
    pointerX, pointerY, offsetX, offsetY, parentWidth, parentHeight, toolbarWidth, toolbarHeight,
  } = input;
  const x = clamp(pointerX - offsetX, 0, parentWidth - toolbarWidth);
  const y = clamp(pointerY - offsetY, 0, parentHeight - toolbarHeight);
  const snap = input.snapDistance ?? 64;
  let dock: ToolbarDock = 'float';
  if (pointerY < snap) dock = 'top';
  else if (pointerY > parentHeight - snap) dock = 'bottom';
  else if (pointerX < snap) dock = 'left';
  else if (pointerX > parentWidth - snap) dock = 'right';
  return { dock, x, y, positioned: true };
}

export function toolbarPositionStyle(
  state: ToolbarPositionState,
  fullscreen: boolean,
  drag: { x: number; y: number } | null = null,
) {
  if (drag) return { left: drag.x, top: drag.y };
  const custom = state.positioned || state.dock === 'float';
  if (state.dock === 'top') {
    return custom
      ? { top: fullscreen ? 48 : 12, left: `min(${state.x}px, calc(100% - 64px))` }
      : { top: fullscreen ? 48 : 12, left: '50%', transform: 'translateX(-50%)' };
  }
  if (state.dock === 'bottom') {
    return custom
      ? { bottom: 16, left: `min(${state.x}px, calc(100% - 64px))` }
      : { bottom: 16, left: '50%', transform: 'translateX(-50%)' };
  }
  if (state.dock === 'left') {
    return custom
      ? { left: 12, top: `min(${state.y}px, calc(100% - 52px))` }
      : { left: 12, top: '50%', transform: 'translateY(-50%)' };
  }
  if (state.dock === 'right') {
    return custom
      ? { right: 16, top: `min(${state.y}px, calc(100% - 52px))` }
      : { right: 16, top: '50%', transform: 'translateY(-50%)' };
  }
  return {
    left: `min(${state.x}px, calc(100% - 64px))`,
    top: `min(${state.y}px, calc(100% - 52px))`,
  };
}

export interface ToolbarScreenRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Returns a temporary upward offset for a bottom-docked toolbar when its
 * unshifted screen rectangle intersects a fixed bottom control. The caller
 * retains its saved dock coordinates and applies this offset only to layout.
 */
export function toolbarBottomObstructionOffset(input: {
  toolbar: ToolbarScreenRect;
  obstruction: ToolbarScreenRect | null;
  currentOffset?: number;
  gap?: number;
  safeTop?: number;
}): number {
  const { toolbar, obstruction } = input;
  if (!obstruction) return 0;

  const horizontalOverlap = toolbar.left < obstruction.right && toolbar.right > obstruction.left;
  if (!horizontalOverlap) return 0;

  const currentOffset = Math.max(0, Number.isFinite(input.currentOffset) ? input.currentOffset! : 0);
  const baseTop = toolbar.top + currentOffset;
  const baseBottom = toolbar.bottom + currentOffset;
  if (baseBottom <= obstruction.top || baseTop >= obstruction.bottom) return 0;

  const gap = Math.max(0, Number.isFinite(input.gap) ? input.gap! : 12);
  const safeTop = Math.max(0, Number.isFinite(input.safeTop) ? input.safeTop! : 8);
  const requiredOffset = baseBottom - obstruction.top + gap;
  const availableOffset = Math.max(0, baseTop - safeTop);
  return Math.min(requiredOffset, availableOffset);
}
