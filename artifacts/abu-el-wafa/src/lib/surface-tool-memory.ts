/**
 * Tool state belongs to the surface being drawn on, not to the app.
 *
 * The whiteboard keeps its own pen and colour, and each document keeps its own, so moving
 * from the board (where black or white is normal) onto a PDF no longer carries a white pen
 * onto white paper. Storage stays additive: the surface key is read first, then the older
 * document key, then the app-wide key, so nothing already stored is lost.
 */
export type ToolSurfaceLayer = 'page' | 'board';

/** Prefix that keeps a board's key from colliding with a document id. */
export const TOOL_SURFACE_BOARD_PREFIX = 'board-';

/**
 * A stable identity for one drawing surface: the document itself on the page layer, the
 * whiteboard scope on the board layer.
 */
export function toolSurfaceId(
  layer: ToolSurfaceLayer,
  docId: string,
  whiteboardScopeId?: string | null,
  viewScope?: string | null,
): string {
  const document = (docId ?? '').trim();
  if (layer !== 'board') {
    const floatingScope = viewScope?.startsWith('floating:') ? viewScope.trim() : '';
    return floatingScope ? `${document}:${floatingScope}` : document;
  }
  const scope = (whiteboardScopeId ?? '').trim() || document;
  const floatingScope = viewScope?.startsWith('floating:') ? `:${viewScope.trim()}` : '';
  return `${TOOL_SURFACE_BOARD_PREFIX}${scope}${floatingScope}`;
}

/** The storage key for one surface. With no identity it falls back to the plain base key. */
export function toolSurfaceStorageKey(baseKey: string, surfaceId: string): string {
  return surfaceId ? `${baseKey}:${surfaceId}` : baseKey;
}

/**
 * The first stored state that exists wins. Callers pass the surface, then the older
 * document key, then the app-wide key, so an older install keeps what it had until the
 * surface is used and stores its own state.
 */
export function firstStoredToolState<T>(...candidates: (T | null | undefined)[]): T | null {
  for (const candidate of candidates) {
    if (candidate != null) return candidate;
  }
  return null;
}
