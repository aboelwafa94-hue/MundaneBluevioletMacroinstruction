export function shouldStartPointerDrag(input: {
  pointerType: string;
  button: number;
  buttons?: number;
  isPrimary: boolean;
  allowNonPrimaryPen?: boolean;
}): boolean {
  const penTipContact = input.pointerType === 'pen'
    && (input.button === 0 || ((input.buttons ?? 0) & 1) === 1);
  return (input.button === 0 || penTipContact)
    && (input.isPrimary || (input.allowNonPrimaryPen === true && penTipContact));
}

export function shouldStartToolbarPan(input: {
  pointerType: string;
  button: number;
  buttons?: number;
  isPrimary: boolean;
  isInteractiveTarget: boolean;
  allowInteractiveTargets?: boolean;
  allowTouch?: boolean;
  allowNonPrimaryPen?: boolean;
}): boolean {
  const supportedPointer = input.pointerType === 'mouse' || input.pointerType === 'pen'
    || (input.allowTouch === true && input.pointerType === 'touch');
  return supportedPointer
    && shouldStartPointerDrag(input)
    && (input.allowInteractiveTargets === true || !input.isInteractiveTarget);
}

export function shouldStartRadialSwipe(input: {
  pointerType: string;
  button: number;
  buttons?: number;
  isPrimary: boolean;
  isIgnoredTarget: boolean;
  isInteractiveTarget?: boolean;
  allowNonPrimaryPen?: boolean;
}): boolean {
  const supportedPointer = input.pointerType === 'mouse' || input.pointerType === 'pen'
    || input.pointerType === 'touch';
  return supportedPointer && shouldStartPointerDrag(input)
    && !input.isIgnoredTarget && input.isInteractiveTarget !== true;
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
  verticalDirection?: 1 | -1;
}): number | null {
  const delta = Number.isFinite(input.delta) ? input.delta : 0;
  const itemExtent = Math.max(1, input.itemExtent ?? 36);
  if (delta === 0) return null;
  const direction = input.axis === 'vertical' ? (input.verticalDirection ?? -1) : -1;
  return direction * delta / itemExtent;
}

/** Give touch taps on radial buttons a little more room before claiming a swipe. */
export function radialSwipeStartThreshold(input: {
  pointerType: string;
  startsOnButton: boolean;
  fallbackThreshold?: number;
  androidTouch?: boolean;
}): number {
  if (input.androidTouch && input.startsOnButton) {
    if (input.pointerType === 'touch') return 34;
    if (input.pointerType === 'pen') return 24;
  }
  return input.pointerType === 'touch' && input.startsOnButton
    ? 22
    : Math.max(0, input.fallbackThreshold ?? 14);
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
  // Keep the visible icons under the pointer physically. In RTL, scrollLeft
  // moves in the opposite numeric direction (negative values from the right edge).
  // scrollLeft moves the viewport by the same amount in both directions (RTL just counts from 0 downwards), so the
  // content follows the finger with the same sign: finger right => scrollLeft decreases.
  const proposed = input.startScrollLeft - delta;
  return {
    dragging,
    scrollLeft: dragging
      ? input.direction === 'rtl' ? Math.min(0, proposed) : Math.max(0, proposed)
      : input.startScrollLeft,
  };
}

export function toolbarPanMomentumStep(input: {
  velocityPxPerMs: number;
  elapsedMs: number;
  decayMs?: number;
}): { deltaPx: number; velocityPxPerMs: number } {
  const velocity = Number.isFinite(input.velocityPxPerMs) ? input.velocityPxPerMs : 0;
  const elapsed = Number.isFinite(input.elapsedMs) ? Math.max(0, Math.min(32, input.elapsedMs)) : 0;
  const decayMs = Number.isFinite(input.decayMs) ? Math.max(1, input.decayMs!) : 180;
  const decay = Math.exp(-elapsed / decayMs);
  return {
    deltaPx: velocity * decayMs * (1 - decay),
    velocityPxPerMs: velocity * decay,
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

export type RadialToolSettingsRect = { top: number; left: number; right: number; bottom: number };

/** Keep the tall tool-settings panel beside the radial and inside the viewport. */
export function radialToolSettingsPosition(input: {
  radial: RadialToolSettingsRect;
  panelWidth: number;
  panelHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  gap?: number;
  margin?: number;
}): { top: number; left: number; side: 'left' | 'right' } {
  const gap = Math.max(0, input.gap ?? 12);
  const margin = Math.max(0, input.margin ?? 8);
  const width = Math.max(1, Math.min(input.panelWidth, input.viewportWidth - margin * 2));
  const height = Math.max(1, Math.min(input.panelHeight, input.viewportHeight - margin * 2));
  const roomLeft = Math.max(0, input.radial.left - margin);
  const roomRight = Math.max(0, input.viewportWidth - input.radial.right - margin);
  const preferredSide: 'left' | 'right' =
    (input.radial.left + input.radial.right) / 2 < input.viewportWidth / 2 ? 'right' : 'left';
  const alternateSide = preferredSide === 'right' ? 'left' : 'right';
  const roomFor = (side: 'left' | 'right') => side === 'right' ? roomRight : roomLeft;
  const side = roomFor(preferredSide) >= width + gap
    ? preferredSide
    : roomFor(alternateSide) >= width + gap
      ? alternateSide
      : roomFor(preferredSide) >= roomFor(alternateSide) ? preferredSide : alternateSide;
  const proposedLeft = side === 'right'
    ? input.radial.right + gap
    : input.radial.left - width - gap;
  const proposedTop = (input.radial.top + input.radial.bottom - height) / 2;

  return {
    left: Math.max(margin, Math.min(input.viewportWidth - width - margin, proposedLeft)),
    top: Math.max(margin, Math.min(input.viewportHeight - height - margin, proposedTop)),
    side,
  };
}
