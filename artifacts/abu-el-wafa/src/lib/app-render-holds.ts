const activeInteractions = new Set<string>();
const listeners = new Set<() => void>();
let scrollMotionActive = false;

function notify() {
  for (const listener of listeners) listener();
}

/** Keeps background page/slide work from competing with active writing or erasing. */
export function setAppInteractionRenderHold(interactionKey: string, active: boolean): void {
  const changed = active ? !activeInteractions.has(interactionKey) : activeInteractions.has(interactionKey);
  if (!changed) return;
  if (active) activeInteractions.add(interactionKey);
  else activeInteractions.delete(interactionKey);
  notify();
}

/** During scrolling, defer PDF.js rasters until cached content can stay on screen. */
export function setAppScrollRenderHold(active: boolean): void {
  if (scrollMotionActive === active) return;
  scrollMotionActive = active;
  notify();
}

export function isAppScrollRenderHeld(): boolean {
  return scrollMotionActive;
}

export function shouldPauseBackgroundRender(priority: number): boolean {
  if (!Number.isFinite(priority)) return scrollMotionActive || activeInteractions.size > 0;
  // Priority 0/1 belongs to the active or otherwise visible page. Never start
  // offscreen rasters or previews during motion; writing still protects page 0.
  return (scrollMotionActive && priority !== 0 && priority !== 1)
    || (activeInteractions.size > 0 && priority !== 0);
}

export function subscribeAppRenderHolds(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
