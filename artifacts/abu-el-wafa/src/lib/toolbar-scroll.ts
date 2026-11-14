export function shouldStartToolbarPan(input: {
  pointerType: string;
  button: number;
  isPrimary: boolean;
  isInteractiveTarget: boolean;
  allowInteractiveTargets?: boolean;
  allowTouch?: boolean;
}): boolean {
  const supportedPointer = input.pointerType === 'mouse' || input.pointerType === 'pen'
    || (input.allowTouch === true && input.pointerType === 'touch');
  return supportedPointer
    && input.button === 0
    && input.isPrimary
    && (input.allowInteractiveTargets === true || !input.isInteractiveTarget);
}

export function shouldStartRadialSwipe(input: {
  pointerType: string;
  button: number;
  isPrimary: boolean;
  isIgnoredTarget: boolean;
}): boolean {
  const supportedPointer = input.pointerType === 'mouse' || input.pointerType === 'pen'
    || input.pointerType === 'touch';
  return supportedPointer && input.button === 0 && input.isPrimary && !input.isIgnoredTarget;
}

export function toolbarWheelDelta(input: {
  deltaX: number;
  deltaY: number;
  shiftKey: boolean;
  ctrlKey: boolean;
}): number | null {
  if (input.ctrlKey) return null;
  const x = Number.isFinite(input.deltaX) ? input.deltaX : 0;
  const y = Number.isFinite(input.deltaY) ? input.deltaY : 0;
  if (input.shiftKey && y !== 0) return y;
  if (x === 0 && y === 0) return null;
  return Math.abs(x) >= Math.abs(y) ? x : y;
}

export function radialToolScrollDelta(input: {
  deltaX: number;
  itemExtent?: number;
}): number | null {
  const deltaX = Number.isFinite(input.deltaX) ? input.deltaX : 0;
  const itemExtent = Math.max(1, input.itemExtent ?? 36);
  if (deltaX === 0) return null;
  return -deltaX / itemExtent;
}

/** Radial icons should follow the pointer on vertical drags, not scroll like a list. */
export function radialToolDragDelta(input: {
  delta: number;
  axis: 'horizontal' | 'vertical';
  itemExtent?: number;
}): number | null {
  const delta = Number.isFinite(input.delta) ? input.delta : 0;
  const itemExtent = Math.max(1, input.itemExtent ?? 36);
  if (delta === 0) return null;
  return (input.axis === 'vertical' ? delta : -delta) / itemExtent;
}

export function toolbarPanPosition(input: {
  startX: number;
  currentX: number;
  startScrollLeft: number;
  direction?: 'ltr' | 'rtl';
  threshold: number;
  alreadyDragging: boolean;
}): { dragging: boolean; scrollLeft: number } {
  const delta = input.currentX - input.startX;
  const dragging = input.alreadyDragging || Math.abs(delta) >= input.threshold;
  // Keep the content under the pointer in both writing directions. RTL
  // scrollLeft values are negative in Chromium/WebView, so only the boundary
  // changes; the pointer delta itself must not reverse.
  const proposed = input.startScrollLeft - delta;
  return {
    dragging,
    scrollLeft: dragging
      ? input.direction === 'rtl' ? Math.min(0, proposed) : Math.max(0, proposed)
      : input.startScrollLeft,
  };
}

export type ToolbarPopoverRect = { top: number; left: number; right: number; bottom: number };
export type ToolbarPopoverSide = 'top' | 'bottom' | 'left' | 'right';

export function toolbarPopoverPosition(input: {
  anchor: ToolbarPopoverRect;
  panelWidth: number;
  panelHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  preferredSide: ToolbarPopoverSide;
  gap?: number;
  margin?: number;
}): { top: number; left: number; side: ToolbarPopoverSide } {
  const gap = Math.max(0, input.gap ?? 8);
  const margin = Math.max(0, input.margin ?? 8);
  const width = Math.max(1, Math.min(input.panelWidth, input.viewportWidth - margin * 2));
  const height = Math.max(1, Math.min(input.panelHeight, input.viewportHeight - margin * 2));
  let side = input.preferredSide;

  if (side === 'bottom' && input.anchor.bottom + gap + height > input.viewportHeight - margin) {
    side = 'top';
  } else if (side === 'top' && input.anchor.top - gap - height < margin) {
    side = 'bottom';
  } else if (side === 'right' && input.anchor.right + gap + width > input.viewportWidth - margin) {
    side = 'left';
  } else if (side === 'left' && input.anchor.left - gap - width < margin) {
    side = 'right';
  }

  let left = input.anchor.left;
  let top = input.anchor.bottom + gap;
  if (side === 'top') top = input.anchor.top - height - gap;
  if (side === 'left') {
    left = input.anchor.left - width - gap;
    top = input.anchor.top;
  }
  if (side === 'right') {
    left = input.anchor.right + gap;
    top = input.anchor.top;
  }

  return {
    left: Math.max(margin, Math.min(input.viewportWidth - width - margin, left)),
    top: Math.max(margin, Math.min(input.viewportHeight - height - margin, top)),
    side,
  };
}
