const activeInteractions = new Set<string>();
const scrollMotionSources = new Map<string, boolean>();
const listeners = new Set<() => void>();
let scrollMotionActive = false;
let fastScrollActive = false;
let pinchZoomActive = false;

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

/** Tracks active scrolling and whether the current motion is fast. */
export function setAppScrollRenderHold(active: boolean, fast?: boolean): void {
  setAppScrollRenderHoldForSource('default', active, fast);
}

/** Keeps a reader's motion hold independent from other open PDF panes. */
export function setAppScrollRenderHoldForSource(sourceId: string, active: boolean, fast?: boolean): void {
  if (!sourceId) return;
  if (active) {
    const currentFast = scrollMotionSources.get(sourceId) ?? false;
    scrollMotionSources.set(sourceId, fast ?? currentFast);
  } else {
    scrollMotionSources.delete(sourceId);
  }
  const nextScrollMotionActive = scrollMotionSources.size > 0;
  const nextFastScrollActive = [...scrollMotionSources.values()].some(Boolean);
  if (scrollMotionActive === nextScrollMotionActive && fastScrollActive === nextFastScrollActive) return;
  scrollMotionActive = nextScrollMotionActive;
  fastScrollActive = nextFastScrollActive;
  notify();
}

export function isAppScrollRenderHeld(): boolean {
  return scrollMotionActive;
}

export function isAppFastScrollActive(): boolean {
  return scrollMotionActive && fastScrollActive;
}

/** Prevent Android PDF raster work from competing with an active pinch gesture. */
export function setAppPinchZoomHold(active: boolean): void {
  if (pinchZoomActive === active) return;
  pinchZoomActive = active;
  notify();
}

export function isAppPinchZoomActive(): boolean {
  return pinchZoomActive;
}

export function isAppInteractionRenderHeld(interactionKey?: string): boolean {
  return interactionKey === undefined
    ? activeInteractions.size > 0
    : activeInteractions.has(interactionKey);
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
