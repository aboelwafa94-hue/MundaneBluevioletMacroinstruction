export const WORKSPACE_TAB_DOUBLE_TAP_WINDOW_MS = 800;
export const WORKSPACE_TAB_TAP_MAX_DURATION_MS = 500;
export const WORKSPACE_TAB_TAP_MOVE_THRESHOLD_PX = 12;

export function isWorkspaceTabTapContact(input: {
  pointerType: string;
  button: number;
  buttons?: number;
  isPrimary: boolean;
}): boolean {
  if (!input.isPrimary && input.pointerType === 'touch') return false;
  if (input.button === 0) return true;
  return input.pointerType === 'pen'
    && input.button === -1
    && ((input.buttons ?? 0) & 1) === 1;
}

export function isWorkspaceTabTap(input: {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  elapsedMs: number;
}): boolean {
  return input.elapsedMs >= 0
    && input.elapsedMs <= WORKSPACE_TAB_TAP_MAX_DURATION_MS
    && Math.hypot(input.endX - input.startX, input.endY - input.startY) <= WORKSPACE_TAB_TAP_MOVE_THRESHOLD_PX;
}

export function isSecondWorkspaceTabTap(input: {
  docId: string;
  selectedDocId: string;
  previousDocId: string | null;
  elapsedMs: number;
}): boolean {
  return input.docId === input.selectedDocId
    && input.docId === input.previousDocId
    && input.elapsedMs >= 0
    && input.elapsedMs <= WORKSPACE_TAB_DOUBLE_TAP_WINDOW_MS;
}
