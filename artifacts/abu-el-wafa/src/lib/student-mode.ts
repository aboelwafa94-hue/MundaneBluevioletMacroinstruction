/**
 * Student mode hides every teaching control so the screen only shows the page
 * (and the ink on it). Two things deliberately survive: the hand/pen toggle,
 * because on the tablet the screen takes a pen only and that toggle is what
 * switches between scrolling and writing, and the page arrows, which stay
 * invisible until the screen is touched and then fade back out.
 */
export const STUDENT_MODE_KEY = 'aew:student-mode';

/** Surfaces hidden while student mode is on, by their data-testid. */
export const STUDENT_MODE_HIDDEN_TESTIDS = [
  'main-document-toolbar',
  'floating-toolbar',
  'fullscreen-reader-controls',
  'fullscreen-page-counter',
  'pdf-page-scrubber',
  'fullscreen-top-utility-controls',
  'fullscreen-right-utility-controls',
  'workspace-open-documents-drawer',
  'quick-control-center',
  'button-workspace-fullscreen-toggle',
  'button-add-whiteboard-page-gesture',
  'inspiration-floating-button',
  'button-pptx-actions',
  'startup-advice-notice',
  'dialog-advice-presentation',
] as const;

/** Controls that stay on screen in student mode. */
export const STUDENT_MODE_KEPT_TESTIDS = [
  'button-pen-scroll-write-toggle',
  'pptx-edge-navigation',
  'button-exit-student-mode',
] as const;

/** Page arrows fade back out this long after the last screen touch. */
export const STUDENT_MODE_ARROW_VISIBLE_MS = 2200;

export type StudentModeArrowState = { visible: boolean; opacity: number };

/**
 * Page arrows in student mode: invisible at rest, faintly visible for a short
 * while after a touch. Never fully opaque, and they take no extra space.
 */
export function studentModeArrowState(input: {
  studentMode: boolean;
  lastTouchAt: number | null;
  now: number;
  visibleMs?: number;
}): StudentModeArrowState {
  const { studentMode, lastTouchAt, now, visibleMs = STUDENT_MODE_ARROW_VISIBLE_MS } = input;
  if (!studentMode) return { visible: true, opacity: 1 };
  if (lastTouchAt === null || !Number.isFinite(lastTouchAt) || !Number.isFinite(now)) return { visible: false, opacity: 0 };
  const age = Math.max(0, now - lastTouchAt);
  if (age >= Math.max(0, visibleMs)) return { visible: false, opacity: 0 };
  return { visible: true, opacity: 0.38 };
}

/** The corner exit chip fades to this opacity once the reader stops touching. */
export const STUDENT_MODE_EXIT_REST_OPACITY = 0.28;

export function studentModeExitOpacity(input: { studentMode: boolean; lastTouchAt: number | null; now: number; visibleMs?: number }): number {
  const state = studentModeArrowState(input);
  return state.visible ? 0.9 : STUDENT_MODE_EXIT_REST_OPACITY;
}
