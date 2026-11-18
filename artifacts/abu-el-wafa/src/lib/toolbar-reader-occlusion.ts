export interface ToolbarReaderInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface ToolbarReaderRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export const NO_TOOLBAR_READER_INSETS: ToolbarReaderInsets = {
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
};

export function shouldReserveToolbarReaderSpace(layer: string, documentKind?: string): boolean {
  return layer === 'board' || (layer === 'page' && documentKind === 'pdf');
}

const POSITION_TRANSITION_PROPERTIES = new Set(['top', 'right', 'bottom', 'left']);

export function observeToolbarPositionTransitions(
  toolbar: EventTarget,
  measure: () => void,
): () => void {
  const onTransitionSettled = (event: Event) => {
    if (event.target !== toolbar) return;
    const propertyName = (event as TransitionEvent).propertyName;
    if (POSITION_TRANSITION_PROPERTIES.has(propertyName)) measure();
  };
  toolbar.addEventListener('transitionend', onTransitionSettled);
  toolbar.addEventListener('transitioncancel', onTransitionSettled);
  return () => {
    toolbar.removeEventListener('transitionend', onTransitionSettled);
    toolbar.removeEventListener('transitioncancel', onTransitionSettled);
  };
}

export function restoreUninsetReaderRect(
  reader: ToolbarReaderRect,
  insets: ToolbarReaderInsets,
): ToolbarReaderRect {
  return {
    left: reader.left - insets.left,
    top: reader.top - insets.top,
    right: reader.right + insets.right,
    bottom: reader.bottom + insets.bottom,
  };
}

function overlapLength(startA: number, endA: number, startB: number, endB: number) {
  return Math.max(0, Math.min(endA, endB) - Math.max(startA, startB));
}

function boundedInset(value: number, size: number) {
  return Math.ceil(Math.max(0, Math.min(value, size)));
}

/**
 * Reserves only the part of a docked Floating Bar that actually covers the
 * reader's corresponding edge. Floating or actively dragged bars stay overlays.
 */
export function computeToolbarReaderInsets(input: {
  dock: string | undefined;
  toolbar: ToolbarReaderRect | null;
  reader: ToolbarReaderRect;
  dragging?: boolean;
}): ToolbarReaderInsets {
  const { dock, toolbar, reader, dragging = false } = input;
  if (!toolbar || dragging || !['top', 'right', 'bottom', 'left'].includes(dock ?? '')) {
    return NO_TOOLBAR_READER_INSETS;
  }

  const width = Math.max(0, reader.right - reader.left);
  const height = Math.max(0, reader.bottom - reader.top);
  if (dock === 'top' && overlapLength(toolbar.left, toolbar.right, reader.left, reader.right) > 0) {
    return { ...NO_TOOLBAR_READER_INSETS, top: boundedInset(toolbar.bottom - reader.top, height) };
  }
  if (dock === 'right' && overlapLength(toolbar.top, toolbar.bottom, reader.top, reader.bottom) > 0) {
    return { ...NO_TOOLBAR_READER_INSETS, right: boundedInset(reader.right - toolbar.left, width) };
  }
  if (dock === 'bottom' && overlapLength(toolbar.left, toolbar.right, reader.left, reader.right) > 0) {
    return { ...NO_TOOLBAR_READER_INSETS, bottom: boundedInset(reader.bottom - toolbar.top, height) };
  }
  if (dock === 'left' && overlapLength(toolbar.top, toolbar.bottom, reader.top, reader.bottom) > 0) {
    return { ...NO_TOOLBAR_READER_INSETS, left: boundedInset(toolbar.right - reader.left, width) };
  }
  return NO_TOOLBAR_READER_INSETS;
}

/**
 * Reserves the reader area behind the bottom controls, including the space
 * between the controls and the safe-area edge. The caller must pass the
 * controls' measured, visible viewport bounds.
 */
export function computeBottomDockReaderInset(input: {
  controls: ToolbarReaderRect | null;
  reader: ToolbarReaderRect;
  visible?: boolean;
}): number {
  const { controls, reader, visible = true } = input;
  if (!visible || !controls) return 0;
  return computeToolbarReaderInsets({
    dock: 'bottom',
    toolbar: controls,
    reader,
  }).bottom;
}
