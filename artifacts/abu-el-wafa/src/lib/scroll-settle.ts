/**
 * Page raster scheduling for the reader.
 *
 * A page that is already on screen must raster immediately. A page that only
 * entered the render window because the reader is moving (a page turn, a fling,
 * a wheel burst) can wait for the movement to stop: rasterising it mid-turn
 * competes with the visible page and stretches the frame that the user feels.
 */
export const SCROLL_SETTLE_IDLE_MS = 140;
export const SCROLL_SETTLE_MAX_WAIT_MS = 520;
/** Android resumes full-quality PDF work after the same settled interval as other platforms. */
export const ANDROID_FULL_RENDER_RESUME_IDLE_MS = SCROLL_SETTLE_IDLE_MS;

export type ReaderMotionState = 'drag' | 'fling' | 'scroll' | null;

/** Keep raster work held through a reported fling; scroll events cannot end it. */
export function nextFlingRenderActive(active: boolean, state: ReaderMotionState) {
  if (state === 'fling') return true;
  if (state === 'drag' || state === null) return false;
  return active;
}

/** Keep Android raster work held while a finger remains in an active drag. */
export function nextAndroidDragRenderActive(active: boolean, state: ReaderMotionState) {
  if (state === 'drag') return true;
  if (state === 'fling' || state === null) return false;
  return active;
}

/** A full raster already in cache is reused at every scroll speed. */
export function shouldUseRenderedPageCache() {
  return true;
}

/** Let the cheap placeholder cover a newly visible page before its full raster competes with an active scroll. */
export function shouldDeferVisiblePageRaster(priority: number, pageChanged: boolean, idleForMs: number) {
  return priority === 0 && pageChanged && idleForMs < SCROLL_SETTLE_IDLE_MS;
}

let lastScrollAt = 0;
let listening = false;

/** Records that the reader surface moved. Cheap: called from the scroll listener. */
export function noteScrollActivity(now: number) {
  lastScrollAt = now;
}

/** How long the reader has been still, in ms. */
export function scrollIdleFor(now: number) {
  return lastScrollAt === 0 ? Number.POSITIVE_INFINITY : now - lastScrollAt;
}

/** Avoid polling page geometry while motion is active or has not settled yet. */
export function shouldWaitForPageLayoutAfterMotion(scrollHeld: boolean, idleForMs: number) {
  return scrollHeld || idleForMs < SCROLL_SETTLE_IDLE_MS;
}

/**
 * Delay before rasterising a page that is not the visible one: the base delay,
 * extended until the surface has been still for SCROLL_SETTLE_IDLE_MS, capped so
 * a page never waits longer than SCROLL_SETTLE_MAX_WAIT_MS.
 */
export function deferredRenderDelay(now: number, baseDelay: number) {
  const idle = scrollIdleFor(now);
  if (idle >= SCROLL_SETTLE_IDLE_MS) return Math.max(0, baseDelay);
  return Math.min(SCROLL_SETTLE_MAX_WAIT_MS, baseDelay + (SCROLL_SETTLE_IDLE_MS - idle));
}

/** Watch every scrolling surface in the app. Scroll events do not bubble, so capture. */
export function installScrollActivityListener(target: Window | null = typeof window === 'undefined' ? null : window) {
  if (!target || listening) return;
  listening = true;
  target.addEventListener('scroll', () => noteScrollActivity(performance.now()), { capture: true, passive: true });
}
