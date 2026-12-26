import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from 'react';
import { readJSON, writeJSON } from '@/lib/settings';
import { isAndroidPdfMotionFrameTraceCaptureArmed, recordAndroidPdfFrameWork } from '@/lib/pdf-runtime-diagnostics';
import {
  DEFAULT_SCROLL_SETTINGS, carryGestureBurst, gestureBoost, gestureBurst, scrollGain, type ScrollSettings,
} from '@/lib/scroll-settings';
import {
  accumulatePointerPanDelta, applyPointerPan, canStartPointerPan, clampFlingPosition, dampPointerPanVelocity, drainPointerPanDelta, flingAxisVelocity, pointerFlingStep,
  didAndroidTwoFingerPanCrossSlop, pointerFlingVelocityAfterRelease,
  pointerPanGain, shouldStartPointerFling, POINTER_FLING_MIN_FRAME_MS, POINTER_FLING_DECAY_MS, POINTER_FLING_MAX_MS, POINTER_FLING_STOP_SPEED, MAX_POINTER_FLING_CARRY_SPEED, MAX_POINTER_FLING_SPEED,
  ANDROID_TOUCH_FLING_DECAY_MS, ANDROID_TOUCH_FLING_MAX_MS, ANDROID_TOUCH_FLING_MAX_MOVEMENT_MS, ANDROID_TOUCH_FLING_STOP_SPEED,
  shouldStartAndroidTwoFingerReleaseFling, shouldUseAndroidTwoFingerPanMomentum, shouldUsePointerMomentum, updatePointerPanVelocity, pushPointerPanSample, pointerPanVelocityFromSamples,
  isPointerFlingActive, type PointerPanSample, type PointerPanDeltaAccumulator,
} from '@/lib/pointer-pan';
import {
  resolvePointerInteractionMode, shouldAllowPointerPanning, shouldBlockTouchDuringStylusContact,
  shouldMoveSelectedAnnotationInScrollMode,
} from '@/lib/input-adapters';
import {
  ANDROID_INPUT_PREFERENCES_EVENT, DEFAULT_ANDROID_INPUT_PREFERENCES,
  ANDROID_STYLUS_CAPTURE_RECOVERY_MS,
  DEFAULT_WINDOWS_SCREEN_TOUCH_GESTURES, WINDOWS_SCREEN_TOUCH_GESTURES_EVENT,
  WINDOWS_SCREEN_TOUCH_GESTURES_KEY,
  androidInputModeFromPreferences, nextAndroidInputMode, normalizeAndroidInputPreferences, normalizeWindowsScreenTouchGestures,
  readAndroidInputPreferences, readWindowsScreenTouchGestures,
  shouldAllowAndroidSingleFingerShortcut, shouldRecognizeAndroidPenDoubleTap, PEN_TAP_MAX_DISTANCE_PX, PEN_TAP_MAX_DURATION_MS,
  shouldRecognizeAndroidFingerLongPress, replayBufferedAndroidPenMoves,
  shouldDeferAndroidStylusGuardRelease, shouldStartAndroidPenStroke, writeAndroidInputPreferences,
  writeWindowsScreenTouchGestures,
  ANDROID_MULTI_TOUCH_TAP_MOVE_TOLERANCE_PX,
  advanceAndroidMultiTouchTapSequence as advanceScreenTouchTapSequence,
  settleAndroidMultiTouchTapSequence as settleScreenTouchTapSequence,
  type AndroidInputMode, type AndroidInputPreferences, type AndroidMultiTouchTapSample,
  type AndroidMultiTouchTapSequence, type AndroidPenTapSample,
  type ScreenTouchGestureSettings,
} from '@/lib/android-input-preferences';
import {
  canStartTactGesture,
  DEFAULT_TACT_INPUT_SHORTCUTS,
  isEligibleTactPointerContact,
  isTactGestureExcludedTarget,
  isTemporaryTactToolAction,
  shouldRecognizeDoubleClick,
  shouldRecognizeLongPress,
  TACT_GESTURE_MOVE_TOLERANCE_PX,
  type GestureTap,
  type TactGestureAction,
  type TactInputShortcutSettings,
} from '@/lib/tact-input-shortcuts';

export type InputMode = 'scroll' | 'write';
const KEY = 'aew:input-mode';
const AXIS_KEY = 'aew:scroll-axis';
export type ScrollAxis = 'vertical' | 'horizontal';
type TouchPoint = { x: number; y: number; target: EventTarget | null };
type ScreenTouchContact = { startX: number; startY: number; x: number; y: number; startedAt: number; endedAt: number | null };
type ScreenTouchCandidate = {
  contacts: Map<number, ScreenTouchContact>;
  fingerCount: number;
  firstStartedAt: number;
  latestStartedAt: number;
  moved: boolean;
  invalid: boolean;
};
type AndroidPenPointerCandidate = {
  pointerId: number;
  target: EventTarget;
  down: PointerEventInit;
  bufferedMoves: PointerEventInit[];
  startedAt: number;
  matchesPrevious: boolean;
  forwarding: boolean;
};
type AndroidPendingPenTap = {
  target: EventTarget;
  down: PointerEventInit;
  up: PointerEventInit;
  sample: AndroidPenTapSample;
  timer: number | null;
};
type TactGestureReplayMode = 'original' | 'temporary';
type TactGestureCandidate = {
  id: number;
  replayPointerId: number;
  pointerType: 'mouse' | 'pen' | 'touch';
  target: EventTarget;
  down: PointerEventInit;
  lastEvent: PointerEventInit;
  x: number;
  y: number;
  lastX: number;
  lastY: number;
  startedAt: number;
  timer: number | null;
  frame: number | null;
  fired: boolean;
  writeBuffer: boolean;
  replayStarted: boolean;
  replayMode: TactGestureReplayMode | null;
  bufferedMoves: PointerEventInit[][];
  restoreTemporaryTool: (() => void) | null;
};
type TactGestureActionHandler = (
  action: TactGestureAction,
  temporary?: boolean,
  source?: 'stylus' | 'finger',
) => void | (() => void);
type ActivePointerPan = {
  id: number;
  pointerType: string;
  exactTouchScroll: boolean;
  lastX: number;
  lastY: number;
  lastAt: number;
  burst: number;
  velocityX: number;
  velocityY: number;
  snapType: string | null;
  samples: PointerPanSample[];
  motionHeld: boolean;
  pending: PointerPanDeltaAccumulator;
  frame: number;
};
type AndroidTwoFingerPan = {
  ids: [number, number];
  surface: HTMLDivElement;
  startCenter: { x: number; y: number };
  panStarted: boolean;
  samples: PointerPanSample[];
  snapType: string | null;
};

function flushPendingTouchPan(
  active: ActivePointerPan,
  surface: HTMLDivElement,
  bounds: { maxX: number; maxY: number } | null,
  lockHorizontal: boolean,
  at = performance.now(),
): void {
  if (active.frame) {
    cancelAnimationFrame(active.frame);
    active.frame = 0;
  }
  const { x, y } = drainPointerPanDelta(active.pending);
  if (x === 0 && y === 0) return;
  const traceStartedAt = isAndroidPdfMotionFrameTraceCaptureArmed() ? performance.now() : 0;
  applyPointerPan(surface, x, y, 1, lockHorizontal, bounds);
  const elapsed = at - active.lastAt;
  const velocity = updatePointerPanVelocity(
    active.velocityX, active.velocityY, lockHorizontal ? 0 : x, y, elapsed, 1,
  );
  active.velocityX = velocity.velocityX;
  active.velocityY = velocity.velocityY;
  active.samples = pushPointerPanSample(active.samples, at, lockHorizontal ? 0 : x, y);
  active.lastAt = at;
  if (traceStartedAt) recordAndroidPdfFrameWork('touch-pan', performance.now() - traceStartedAt);
}

let axisSnapshot: ScrollAxis | null = null;
const axisSubscribers = new Set<() => void>();
const replayedAndroidPenEvents = new WeakSet<Event>();
const replayedTactGestureEvents = new WeakSet<Event>();
let nextTactReplayPointerId = 1_000_000_000;

function pointerSnapshot(event: PointerEvent): PointerEventInit {
  return {
    pointerId: event.pointerId,
    pointerType: event.pointerType,
    isPrimary: event.isPrimary,
    width: event.width,
    height: event.height,
    pressure: event.pressure,
    tangentialPressure: event.tangentialPressure,
    tiltX: event.tiltX,
    tiltY: event.tiltY,
    twist: event.twist,
    button: event.button,
    buttons: event.buttons,
    clientX: event.clientX,
    clientY: event.clientY,
    screenX: event.screenX,
    screenY: event.screenY,
    altKey: event.altKey,
    ctrlKey: event.ctrlKey,
    shiftKey: event.shiftKey,
    metaKey: event.metaKey,
    view: event.view,
  };
}

function isMiniWhiteboardInkTarget(target: EventTarget | null): boolean {
  return typeof Element !== 'undefined'
    && target instanceof Element
    && target.closest('[data-testid^="mini-whiteboard-ink-surface-"]') !== null;
}

// Replayed strokes must keep the hardware's full sample density: a synthetic
// PointerEvent reports no coalesced events, so one synthetic move per native
// move collapses the stroke to one point and one pressure per frame.
function pointerMoveSnapshots(event: PointerEvent): PointerEventInit[] {
  const coalesced = event.getCoalescedEvents?.() ?? [];
  if (coalesced.length > 0) return coalesced.map((sample) => pointerSnapshot(sample));
  return [pointerSnapshot(event)];
}

function dispatchAndroidPenReplay(
  target: EventTarget,
  type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel',
  init: PointerEventInit,
): boolean {
  if (typeof PointerEvent !== 'function') return false;
  try {
    const event = new PointerEvent(type, { ...init, bubbles: true, cancelable: true, composed: true });
    replayedAndroidPenEvents.add(event);
    target.dispatchEvent(event);
    return true;
  } catch {
    return false;
  }
}

function dispatchTactGestureReplay(
  candidate: TactGestureCandidate,
  type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel',
  init: PointerEventInit,
): boolean {
  if (typeof PointerEvent !== 'function') return false;
  try {
    const event = new PointerEvent(type, {
      ...init,
      pointerId: candidate.replayPointerId,
      bubbles: true,
      cancelable: true,
      composed: true,
    });
    replayedTactGestureEvents.add(event);
    candidate.target.dispatchEvent(event);
    return true;
  } catch {
    return false;
  }
}

function dispatchTactGestureMoveReplay(candidate: TactGestureCandidate, samples: PointerEventInit[]): boolean {
  if (samples.length === 0) return true;
  if (candidate.target instanceof Element && !candidate.target.isConnected) return false;
  if (typeof PointerEvent !== 'function') return false;
  const pointerId = candidate.replayPointerId;
  const coalesced = samples.map((sample) => new PointerEvent('pointermove', {
    ...sample,
    pointerId,
    bubbles: true,
    cancelable: true,
    composed: true,
  }));
  const lastSample = samples[samples.length - 1]!;
  try {
    const event = new PointerEvent('pointermove', {
      ...lastSample,
      pointerId,
      bubbles: true,
      cancelable: true,
      composed: true,
    });
    Object.defineProperty(event, 'getCoalescedEvents', {
      configurable: true,
      value: () => coalesced,
    });
    replayedTactGestureEvents.add(event);
    candidate.target.dispatchEvent(event);
    return true;
  } catch {
    // Older WebViews may not allow overriding getCoalescedEvents; preserve the
    // stroke rather than dropping it, even if that fallback is less efficient.
    for (const sample of samples) {
      if (!dispatchTactGestureReplay(candidate, 'pointermove', sample)) return false;
    }
    return true;
  }
}

function startTactGestureReplay(candidate: TactGestureCandidate, mode: TactGestureReplayMode): boolean {
  if (candidate.target instanceof Element && !candidate.target.isConnected) return false;
  if (!dispatchTactGestureReplay(candidate, 'pointerdown', candidate.down)) return false;
  candidate.replayStarted = true;
  candidate.replayMode = mode;
  for (const moves of candidate.bufferedMoves) {
    if (!dispatchTactGestureMoveReplay(candidate, moves)) {
      dispatchTactGestureReplay(candidate, 'pointercancel', candidate.lastEvent);
      candidate.replayStarted = false;
      candidate.replayMode = null;
      return false;
    }
  }
  candidate.bufferedMoves = [];
  return true;
}

function normalizeAxis(axis: unknown): ScrollAxis {
  return axis === 'horizontal' ? 'horizontal' : 'vertical';
}

function getScrollAxisSnapshot(): ScrollAxis {
  if (axisSnapshot === null) {
    axisSnapshot = normalizeAxis(readJSON<{ axis?: unknown }>(AXIS_KEY, { axis: 'vertical' }).axis);
  }
  return axisSnapshot;
}

function subscribeScrollAxis(subscriber: () => void) {
  if (axisSubscribers.size === 0 && typeof window !== 'undefined') {
    window.addEventListener('storage', onScrollAxisStorage);
  }
  axisSubscribers.add(subscriber);
  return () => {
    axisSubscribers.delete(subscriber);
    if (axisSubscribers.size === 0 && typeof window !== 'undefined') {
      window.removeEventListener('storage', onScrollAxisStorage);
    }
  };
}

function onScrollAxisStorage(event: StorageEvent) {
  if (event.key !== AXIS_KEY) return;
  axisSnapshot = normalizeAxis(readJSON<{ axis?: unknown }>(AXIS_KEY, { axis: 'vertical' }).axis);
  axisSubscribers.forEach((subscriber) => subscriber());
}

/** Manual pointer panning also works when a capacitive stylus identifies as a mouse. */
export function useInputMode(
  onPinchZoom?: (factor: number, point?: { clientX: number; clientY: number }) => void,
  scrollSettings: ScrollSettings = DEFAULT_SCROLL_SETTINGS,
  dragResistance = 0,
  freeMoving = true,
  tactGestureSettings: TactInputShortcutSettings = DEFAULT_TACT_INPUT_SHORTCUTS,
  onTactGestureAction?: TactGestureActionHandler,
  tactGesturesAvailable = true,
  scrollAxisOverride?: ScrollAxis,
  onScrollAxisOverrideChange?: (axis: ScrollAxis) => void,
  androidAutoRouting = false,
  windowsDesktopInput = false,
  isSelectedAnnotationTarget?: (target: EventTarget | null) => boolean,
  touchNavigationOnly = false,
  horizontalPanLockedRef?: { current: boolean },
  onScrollMotionStateChange?: (state: 'drag' | 'fling' | null) => void,
  onPinchZoomStateChange?: (active: boolean) => void,
  onAndroidFlingFrame?: () => void,
) {
  const [mode, setMode] = useState<InputMode>(() => readJSON(KEY, { mode: 'scroll' }).mode === 'write' ? 'write' : 'scroll');
  const [androidInputPreferences, setAndroidInputPreferences] = useState<AndroidInputPreferences>(() => {
    try { return readAndroidInputPreferences(typeof window === 'undefined' ? null : window.localStorage); }
    catch { return DEFAULT_ANDROID_INPUT_PREFERENCES; }
  });
  const [windowsTouchGestures, setWindowsTouchGestures] = useState<ScreenTouchGestureSettings>(() => {
    try { return readWindowsScreenTouchGestures(typeof window === 'undefined' ? null : window.localStorage); }
    catch { return DEFAULT_WINDOWS_SCREEN_TOUCH_GESTURES; }
  });
  const androidInputPreferencesRef = useRef(androidInputPreferences);
  androidInputPreferencesRef.current = androidInputPreferences;
  const screenTouchGesturesRef = useRef<ScreenTouchGestureSettings>(
    windowsDesktopInput ? windowsTouchGestures : androidInputPreferences.multiTouchGestures,
  );
  screenTouchGesturesRef.current = windowsDesktopInput
    ? windowsTouchGestures
    : androidInputPreferences.multiTouchGestures;
  const screenTouchGesturesAvailable = androidAutoRouting || windowsDesktopInput;
  const modeRef = useRef<InputMode>(mode);
  modeRef.current = mode;
  const touchNavigationOnlyRef = useRef(touchNavigationOnly);
  touchNavigationOnlyRef.current = touchNavigationOnly;
  const storedScrollAxis = useSyncExternalStore(subscribeScrollAxis, getScrollAxisSnapshot, () => 'vertical');
  const scrollAxis = scrollAxisOverride ?? storedScrollAxis;
  const pan = useRef<ActivePointerPan | null>(null);
  const panCaptureTarget = useRef<HTMLDivElement | null>(null);
  const panSurface = useRef<HTMLDivElement | null>(null);
  // Scroll limits read once when the drag starts, so a move never has to read the
  // surface back after writing it.
  const panBounds = useRef<{ maxX: number; maxY: number } | null>(null);
  const momentumPan = useRef<{
    frame: number; surface: HTMLDivElement; snapType: string | null; lastAt: number; startedAt: number;
    velocityX: number; velocityY: number; maxSpeed: number; decayMs: number; stopSpeed: number; maxDurationMs: number;
  } | null>(null);
  const lastFling = useRef<{ velocityX: number; velocityY: number; endedAt: number } | null>(null);
  const onScrollMotionStateChangeRef = useRef(onScrollMotionStateChange);
  onScrollMotionStateChangeRef.current = onScrollMotionStateChange;
  const onAndroidFlingFrameRef = useRef(onAndroidFlingFrame);
  onAndroidFlingFrameRef.current = onAndroidFlingFrame;
  const recentGestureBurst = useRef({ value: 0, at: 0 });
  const scrollSettingsRef = useRef<ScrollSettings>(scrollSettings);
  scrollSettingsRef.current = scrollSettings;
  const dragResistanceRef = useRef(dragResistance);
  dragResistanceRef.current = Math.max(0, Math.min(80, dragResistance));
  const freeMovingRef = useRef(freeMoving);
  freeMovingRef.current = freeMoving;
  const pen = useRef<number | null>(null);
  const stylusGuardRecoveryTimer = useRef<number | null>(null);
  const setActiveStylusPointer = (pointerId: number) => {
    if (stylusGuardRecoveryTimer.current != null) {
      window.clearTimeout(stylusGuardRecoveryTimer.current);
      stylusGuardRecoveryTimer.current = null;
    }
    pen.current = pointerId;
  };
  const finishStylusPointer = (pointerId: number, pointerType: string, eventType: string) => {
    if (pen.current !== pointerId) return;
    if (shouldDeferAndroidStylusGuardRelease(pointerType, eventType, androidAutoRouting)) {
      if (stylusGuardRecoveryTimer.current != null) window.clearTimeout(stylusGuardRecoveryTimer.current);
      stylusGuardRecoveryTimer.current = window.setTimeout(() => {
        if (pen.current === pointerId) pen.current = null;
        stylusGuardRecoveryTimer.current = null;
      }, ANDROID_STYLUS_CAPTURE_RECOVERY_MS);
      return;
    }
    if (stylusGuardRecoveryTimer.current != null) {
      window.clearTimeout(stylusGuardRecoveryTimer.current);
      stylusGuardRecoveryTimer.current = null;
    }
    pen.current = null;
  };
  const touches = useRef(new Map<number, TouchPoint>());
  const blockedTouches = useRef(new Set<number>());
  const screenTouchCandidate = useRef<ScreenTouchCandidate | null>(null);
  const screenTouchTapSequence = useRef<AndroidMultiTouchTapSequence | null>(null);
  const screenTouchTimer = useRef<number | null>(null);
  const androidPenTapCandidate = useRef<AndroidPenPointerCandidate | null>(null);
  const androidPenTapPassive = useRef<{ pointerId: number; x: number; y: number; startedAt: number; moved?: boolean } | null>(null);
  const androidLastPenTap = useRef<AndroidPenTapSample | null>(null);
  const androidPendingPenTap = useRef<AndroidPendingPenTap | null>(null);
  const pinchIds = useRef<[number, number] | null>(null);
  const pinchDistance = useRef(0);
  const pinchCenter = useRef<{ x: number; y: number; at: number } | null>(null);
  const androidTwoFingerPan = useRef<AndroidTwoFingerPan | null>(null);
  const preserveCancel = useRef<number | null>(null);
  const selectedAnnotationPointers = useRef(new Set<number>());
  const selectedAnnotationTargetRef = useRef(isSelectedAnnotationTarget);
  selectedAnnotationTargetRef.current = isSelectedAnnotationTarget;
  const zoomCallback = useRef(onPinchZoom);
  zoomCallback.current = onPinchZoom;
  const pinchZoomStateCallback = useRef(onPinchZoomStateChange);
  pinchZoomStateCallback.current = onPinchZoomStateChange;
  const pinchZoomActive = useRef(false);
  const setPinchZoomActive = useCallback((active: boolean) => {
    if (pinchZoomActive.current === active) return;
    pinchZoomActive.current = active;
    pinchZoomStateCallback.current?.(active);
  }, []);
  const clearAndroidTwoFingerPan = useCallback(() => {
    const active = androidTwoFingerPan.current;
    if (!active) return;
    if (active.snapType !== null) active.surface.style.scrollSnapType = active.snapType;
    androidTwoFingerPan.current = null;
  }, []);
  const pendingZoom = useRef(1);
  const pendingZoomPoint = useRef<{ clientX: number; clientY: number } | null>(null);
  const zoomTimer = useRef<number | null>(null);
  const lastZoomAt = useRef(0);
  const gestureCandidate = useRef<TactGestureCandidate | null>(null);
  const previousTap = useRef<GestureTap | null>(null);
  const gestureSettingsRef = useRef(tactGestureSettings);
  gestureSettingsRef.current = tactGestureSettings;
  const passiveWriteHold = useRef<TactGestureCandidate | null>(null);
  const gestureActionRef = useRef(onTactGestureAction);
  gestureActionRef.current = onTactGestureAction;
  const gestureAvailableRef = useRef(tactGesturesAvailable);
  gestureAvailableRef.current = tactGesturesAvailable;

  const clearGestureState = useCallback((clearPreviousTap = true) => {
    const candidate = gestureCandidate.current;
    if (candidate?.timer != null) window.clearTimeout(candidate.timer);
    if (candidate?.frame != null) cancelAnimationFrame(candidate.frame);
    if (candidate?.replayStarted) {
      dispatchTactGestureReplay(candidate, 'pointercancel', candidate.lastEvent);
    }
    candidate?.restoreTemporaryTool?.();
    gestureCandidate.current = null;
    if (clearPreviousTap) previousTap.current = null;
  }, []);
  const cancelMomentumPan = useCallback(() => {
    const active = momentumPan.current;
    if (!active) return;
    cancelAnimationFrame(active.frame);
    if (active.snapType !== null) active.surface.style.scrollSnapType = active.snapType;
    momentumPan.current = null;
    onScrollMotionStateChangeRef.current?.(null);
  }, []);
  const clearActivePan = useCallback(() => {
    const active = pan.current;
    const surface = panSurface.current;
    if (active?.exactTouchScroll && surface) {
      flushPendingTouchPan(active, surface, panBounds.current, horizontalPanLockedRef?.current === true);
    } else if (active?.frame) {
      cancelAnimationFrame(active.frame);
      active.frame = 0;
    }
    if (active && active.snapType !== null && surface) surface.style.scrollSnapType = active.snapType;
    pan.current = null;
    panSurface.current = null;
    panBounds.current = null;
    if (active?.motionHeld) onScrollMotionStateChangeRef.current?.(null);
  }, [horizontalPanLockedRef]);
  const startMomentumPan = useCallback((
    surface: HTMLDivElement,
    velocityX: number,
    velocityY: number,
    snapType: string | null,
    androidTouchGlide = false,
  ) => {
    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
    const restoreScrollSnap = () => {
      if (snapType !== null) surface.style.scrollSnapType = snapType;
    };
    if (!shouldStartPointerFling(velocityX, velocityY)
      || !scrollSettingsRef.current.smooth || prefersReducedMotion) {
      restoreScrollSnap();
      return false;
    }
    const startedAt = performance.now();
    const previous = lastFling.current;
    const sincePreviousMs = previous ? startedAt - previous.endedAt : Number.POSITIVE_INFINITY;
    // Android touch release already has a fresh velocity measured from the
    // finger. Stacking a fixed share of the cancelled fling makes repeated
    // swipes restart the glide at visibly different speeds.
    const releasedVelocity = pointerFlingVelocityAfterRelease(
      velocityX,
      velocityY,
      previous?.velocityX ?? 0,
      previous?.velocityY ?? 0,
      sincePreviousMs,
      !androidTouchGlide,
    );
    const carriedX = releasedVelocity.velocityX;
    const carriedY = releasedVelocity.velocityY;
    const carriedFaster = Math.hypot(carriedX, carriedY) > Math.hypot(velocityX, velocityY) + 0.01;
    const horizontalLocked = horizontalPanLockedRef?.current === true;
    const active = {
      frame: 0, surface, snapType, lastAt: startedAt, startedAt,
      velocityX: carriedX, velocityY: carriedY,
      maxSpeed: carriedFaster ? MAX_POINTER_FLING_CARRY_SPEED : MAX_POINTER_FLING_SPEED,
      decayMs: androidTouchGlide ? ANDROID_TOUCH_FLING_DECAY_MS : POINTER_FLING_DECAY_MS,
      stopSpeed: androidTouchGlide ? ANDROID_TOUCH_FLING_STOP_SPEED : POINTER_FLING_STOP_SPEED,
      maxDurationMs: androidTouchGlide ? ANDROID_TOUCH_FLING_MAX_MS : POINTER_FLING_MAX_MS,
      // The fling carries its own float position and touches the surface once per frame.
      // Reading the surface back after a write forces a layout in the middle of the glide,
      // which is what made fast flings step. The limits are read once, here.
      positionX: surface.scrollLeft,
      positionY: surface.scrollTop,
      maxX: horizontalLocked ? 0 : Math.max(0, surface.scrollWidth - surface.clientWidth),
      maxY: Math.max(0, surface.scrollHeight - surface.clientHeight),
    };
    momentumPan.current = active;
    onScrollMotionStateChangeRef.current?.('fling');
    const tick = (now: number) => {
      if (momentumPan.current !== active) return;
      const elapsed = now - active.lastAt;
      // A frame that advanced almost no time would move nothing and must not consume the fling.
      if (elapsed < POINTER_FLING_MIN_FRAME_MS) {
        active.frame = requestAnimationFrame(tick);
        return;
      }
      const step = pointerFlingStep(
        active.velocityX,
        active.velocityY,
        elapsed,
        active.maxSpeed,
        active.decayMs,
        {
          decayFromFullElapsed: androidTouchGlide,
          maxMovementMs: androidTouchGlide ? ANDROID_TOUCH_FLING_MAX_MOVEMENT_MS : undefined,
        },
      );
      const nextX = clampFlingPosition(active.positionX + step.deltaX, active.maxX);
      const nextY = clampFlingPosition(active.positionY + step.deltaY, active.maxY);
      const movedX = Math.abs(nextX - active.positionX) > 0.0001;
      const movedY = Math.abs(nextY - active.positionY) > 0.0001;
      active.positionX = nextX;
      active.positionY = nextY;
      // Sub-pixel offsets are written as they are: rounding to whole pixels would make slow
      // flings move in visible steps.
      if (movedX) surface.scrollLeft = nextX;
      if (movedY) surface.scrollTop = nextY;
      if (androidTouchGlide && (movedX || movedY)) onAndroidFlingFrameRef.current?.();
      active.velocityX = flingAxisVelocity(step.velocityX, step.deltaX, movedX, nextX, active.maxX);
      active.velocityY = flingAxisVelocity(step.velocityY, step.deltaY, movedY, nextY, active.maxY);
      active.lastAt = now;
      lastFling.current = { velocityX: active.velocityX, velocityY: active.velocityY, endedAt: now };
      if (!surface.isConnected || now - active.startedAt >= active.maxDurationMs
        || !isPointerFlingActive(active.velocityX, active.velocityY, active.stopSpeed)) {
        restoreScrollSnap();
        momentumPan.current = null;
        onScrollMotionStateChangeRef.current?.(null);
        return;
      }
      active.frame = requestAnimationFrame(tick);
    };
    active.frame = requestAnimationFrame(tick);
    return true;
  }, []);
  const finishAndroidTwoFingerPan = useCallback((
    pointerId: number,
    eventType: string,
    clientX: number,
    clientY: number,
    at: number,
  ) => {
    const active = androidTwoFingerPan.current;
    if (!active || !active.ids.includes(pointerId)) return;
    const otherId = active.ids[0] === pointerId ? active.ids[1] : active.ids[0];
    const other = touches.current.get(otherId);
    if (other) {
      const center = { x: (clientX + other.x) / 2, y: (clientY + other.y) / 2 };
      const previousCenter = pinchCenter.current;
      if (previousCenter && active.panStarted) {
        const lockHorizontal = horizontalPanLockedRef?.current === true;
        const deltaX = lockHorizontal ? 0 : previousCenter.x - center.x;
        const deltaY = previousCenter.y - center.y;
        if (Math.abs(deltaX) > 0.01 || Math.abs(deltaY) > 0.01) {
          const surface = active.surface;
          const beforeX = surface.scrollLeft;
          const beforeY = surface.scrollTop;
          const bounds = {
            maxX: Math.max(0, surface.scrollWidth - surface.clientWidth),
            maxY: Math.max(0, surface.scrollHeight - surface.clientHeight),
          };
          const nextX = clampFlingPosition(beforeX + deltaX, bounds.maxX);
          const nextY = clampFlingPosition(beforeY + deltaY, bounds.maxY);
          applyPointerPan(surface, deltaX, deltaY, 1, lockHorizontal, bounds);
          active.samples = pushPointerPanSample(
            active.samples,
            at,
            nextX - beforeX,
            nextY - beforeY,
          );
        }
        pinchCenter.current = { ...center, at };
      }
    }
    androidTwoFingerPan.current = null;
    let flingStarted = false;
    const velocity = pointerPanVelocityFromSamples(active.samples, at);
    if (shouldStartAndroidTwoFingerReleaseFling({
      eventType,
      contactCount: touches.current.size,
      panStarted: active.panStarted,
      velocityX: velocity?.velocityX ?? 0,
      velocityY: velocity?.velocityY ?? 0,
    })) {
      if (velocity) {
        flingStarted = startMomentumPan(
          active.surface,
          velocity.velocityX,
          velocity.velocityY,
          active.snapType,
          true,
        );
      }
    }
    if (!flingStarted && active.snapType !== null) {
      active.surface.style.scrollSnapType = active.snapType;
    }
  }, [horizontalPanLockedRef, startMomentumPan]);
  const releasePanCapture = useCallback(() => {
    const activePan = pan.current;
    const target = panCaptureTarget.current;
    cancelMomentumPan();
    clearActivePan();
    panCaptureTarget.current = null;
    if (!activePan || !target) return;
    try {
      if (target.hasPointerCapture(activePan.id)) target.releasePointerCapture(activePan.id);
    } catch { /* The browser may already have released the capture. */ }
  }, [cancelMomentumPan, clearActivePan]);
  const flushPendingAndroidPenTap = useCallback(() => {
    const pending = androidPendingPenTap.current;
    if (!pending) return;
    if (pending.timer != null) window.clearTimeout(pending.timer);
    androidPendingPenTap.current = null;
    dispatchAndroidPenReplay(pending.target, 'pointerdown', pending.down);
    dispatchAndroidPenReplay(pending.target, 'pointerup', pending.up);
  }, []);
  // Pen BODY double-tap, sent by the Android layer as a window event (debounced natively).
  useEffect(() => {
    const onBodyDoubleTap = () => {
      const preferences = androidInputPreferencesRef.current.penBodyDoubleTap;
      if (!preferences?.enabled || androidInputPreferencesRef.current.fingerOnlyEnabled) return;
      gestureActionRef.current?.(preferences.action, false, 'stylus');
    };
    window.addEventListener('aew:pen-body-double-tap', onBodyDoubleTap);
    return () => window.removeEventListener('aew:pen-body-double-tap', onBodyDoubleTap);
  }, []);

  useEffect(() => {
    const refreshAndroid = () => {
      try {
        setAndroidInputPreferences(readAndroidInputPreferences(window.localStorage));
      } catch {
        setAndroidInputPreferences(DEFAULT_ANDROID_INPUT_PREFERENCES);
      }
    };
    const refreshWindows = () => {
      try {
        setWindowsTouchGestures(readWindowsScreenTouchGestures(window.localStorage));
      } catch {
        setWindowsTouchGestures(DEFAULT_WINDOWS_SCREEN_TOUCH_GESTURES);
      }
    };
    const onAndroidStorage = (event: StorageEvent) => {
      if (event.key === 'aew:android-input-preferences:v1') refreshAndroid();
    };
    const onWindowsStorage = (event: StorageEvent) => {
      if (event.key === WINDOWS_SCREEN_TOUCH_GESTURES_KEY) refreshWindows();
    };
    const onVisible = () => { if (document.visibilityState !== 'hidden') { refreshAndroid(); refreshWindows(); } };
    window.addEventListener('focus', onVisible);
    window.addEventListener('pageshow', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener(ANDROID_INPUT_PREFERENCES_EVENT, refreshAndroid);
    window.addEventListener(WINDOWS_SCREEN_TOUCH_GESTURES_EVENT, refreshWindows);
    window.addEventListener('storage', onAndroidStorage);
    window.addEventListener('storage', onWindowsStorage);
    return () => {
      window.removeEventListener('focus', onVisible);
      window.removeEventListener('pageshow', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener(ANDROID_INPUT_PREFERENCES_EVENT, refreshAndroid);
      window.removeEventListener(WINDOWS_SCREEN_TOUCH_GESTURES_EVENT, refreshWindows);
      window.removeEventListener('storage', onAndroidStorage);
      window.removeEventListener('storage', onWindowsStorage);
    };
  }, []);

  const flushPinchZoom = useCallback(() => {
    if (zoomTimer.current != null) window.clearTimeout(zoomTimer.current);
    zoomTimer.current = null;
    const factor = pendingZoom.current;
    const point = pendingZoomPoint.current ?? undefined;
    pendingZoom.current = 1;
    pendingZoomPoint.current = null;
    if (factor !== 1) {
      lastZoomAt.current = performance.now();
      zoomCallback.current?.(factor, point);
    }
  }, []);
  const resetWindowsInput = useCallback(() => {
    releasePanCapture();
    clearGestureState();
    clearAndroidTwoFingerPan();
    screenTouchCandidate.current = null;
    screenTouchTapSequence.current = null;
    if (screenTouchTimer.current != null) window.clearTimeout(screenTouchTimer.current);
    screenTouchTimer.current = null;
    if (stylusGuardRecoveryTimer.current != null) window.clearTimeout(stylusGuardRecoveryTimer.current);
    stylusGuardRecoveryTimer.current = null;
    pen.current = null;
    touches.current.clear();
    blockedTouches.current.clear();
    pinchIds.current = null;
    pinchDistance.current = 0;
    pinchCenter.current = null;
    setPinchZoomActive(false);
    flushPinchZoom();
    window.dispatchEvent(new Event('aew:windows-input-reset'));
  }, [clearAndroidTwoFingerPan, clearGestureState, flushPinchZoom, releasePanCapture, setPinchZoomActive]);
  const queuePinchZoom = useCallback((factor: number, point: { clientX: number; clientY: number }) => {
    if (!Number.isFinite(factor) || factor <= 0) return;
    pendingZoom.current *= factor;
    pendingZoomPoint.current = point;
    if (zoomTimer.current != null) return;
    const intervalMs = androidAutoRouting ? 16 : 34;
    const delay = Math.max(0, intervalMs - (performance.now() - lastZoomAt.current));
    zoomTimer.current = window.setTimeout(flushPinchZoom, delay);
  }, [androidAutoRouting, flushPinchZoom]);
  useEffect(() => () => {
    if (zoomTimer.current != null) window.clearTimeout(zoomTimer.current);
    if (screenTouchTimer.current != null) window.clearTimeout(screenTouchTimer.current);
    if (stylusGuardRecoveryTimer.current != null) window.clearTimeout(stylusGuardRecoveryTimer.current);
    clearAndroidTwoFingerPan();
    setPinchZoomActive(false);
    stylusGuardRecoveryTimer.current = null;
    screenTouchTimer.current = null;
    clearGestureState();
    flushPendingAndroidPenTap();
    const activePenTap = androidPenTapCandidate.current;
    if (activePenTap?.forwarding) {
      dispatchAndroidPenReplay(activePenTap.target, 'pointercancel', activePenTap.down);
    }
    androidPenTapCandidate.current = null;
  }, [clearAndroidTwoFingerPan, clearGestureState, flushPendingAndroidPenTap, setPinchZoomActive]);
  useEffect(() => {
    clearGestureState();
  }, [mode, tactGestureSettings, tactGesturesAvailable, clearGestureState]);

  useEffect(() => {
    if (!windowsDesktopInput) return;
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') resetWindowsInput();
    };
    window.addEventListener('blur', resetWindowsInput);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('blur', resetWindowsInput);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [resetWindowsInput, windowsDesktopInput]);

  useEffect(() => { writeJSON(KEY, { mode }); }, [mode]);
  const setAndroidFingerWritingEnabled = useCallback((enabled: boolean) => {
    if (!androidAutoRouting) return;
    if (androidInputPreferencesRef.current.fingerWritingEnabled === enabled
      && !androidInputPreferencesRef.current.fingerOnlyEnabled) return;
    const next = normalizeAndroidInputPreferences({
      ...androidInputPreferencesRef.current,
      fingerWritingEnabled: enabled,
      fingerOnlyEnabled: false,
    });
    androidInputPreferencesRef.current = next;
    setAndroidInputPreferences(next);
    writeAndroidInputPreferences(window.localStorage, next);
    window.dispatchEvent(new Event(ANDROID_INPUT_PREFERENCES_EVENT));
  }, [androidAutoRouting]);
  const toggleAndroidFingerWriting = useCallback(
    () => setAndroidFingerWritingEnabled(!androidInputPreferencesRef.current.fingerWritingEnabled),
    [setAndroidFingerWritingEnabled],
  );
  const setAndroidInputMode = useCallback((mode: AndroidInputMode) => {
    if (!androidAutoRouting) return;
    const next = normalizeAndroidInputPreferences({
      ...androidInputPreferencesRef.current,
      fingerWritingEnabled: mode !== 'pen-only',
      fingerOnlyEnabled: mode === 'finger-only',
    });
    if (androidInputModeFromPreferences(next) === androidInputModeFromPreferences(androidInputPreferencesRef.current)) return;
    androidInputPreferencesRef.current = next;
    setAndroidInputPreferences(next);
    writeAndroidInputPreferences(window.localStorage, next);
    window.dispatchEvent(new Event(ANDROID_INPUT_PREFERENCES_EVENT));
  }, [androidAutoRouting]);
  const cycleAndroidInputMode = useCallback(() => {
    setAndroidInputMode(nextAndroidInputMode(androidInputModeFromPreferences(androidInputPreferencesRef.current)));
  }, [setAndroidInputMode]);
  const setScrollAxis = useCallback((next: ScrollAxis) => {
    const normalized = normalizeAxis(next);
    if (scrollAxisOverride !== undefined) {
      if (normalized !== scrollAxisOverride) onScrollAxisOverrideChange?.(normalized);
      return;
    }
    // No-op re-assertions of the current axis must not cancel an active pan:
    // the workspace axis-sync effect re-runs on layout updates and used to
    // clear every real-device drag before its first move event.
    if (normalized === getScrollAxisSnapshot()) return;
    cancelMomentumPan();
    clearAndroidTwoFingerPan();
    if (windowsDesktopInput) releasePanCapture();
    else clearActivePan();
    axisSnapshot = normalized;
    writeJSON(AXIS_KEY, { axis: normalized });
    axisSubscribers.forEach((subscriber) => subscriber());
  }, [cancelMomentumPan, clearActivePan, clearAndroidTwoFingerPan, onScrollAxisOverrideChange, releasePanCapture, scrollAxisOverride, windowsDesktopInput]);
  useEffect(() => {
    if (windowsDesktopInput) releasePanCapture();
    else clearActivePan();
  }, [clearActivePan, releasePanCapture, windowsDesktopInput]);
  const changeMode = useCallback((next: InputMode) => {
    clearGestureState();
    cancelMomentumPan();
    clearAndroidTwoFingerPan();
    screenTouchCandidate.current = null;
    screenTouchTapSequence.current = null;
    if (screenTouchTimer.current != null) window.clearTimeout(screenTouchTimer.current);
    screenTouchTimer.current = null;
    if (windowsDesktopInput) releasePanCapture();
    else clearActivePan();
    if (!androidAutoRouting) {
      if (stylusGuardRecoveryTimer.current != null) window.clearTimeout(stylusGuardRecoveryTimer.current);
      stylusGuardRecoveryTimer.current = null;
      pen.current = null;
      touches.current.clear();
      blockedTouches.current.clear();
      pinchIds.current = null;
      pinchDistance.current = 0;
      pinchCenter.current = null;
      setPinchZoomActive(false);
    }
    flushPinchZoom();
    setMode(next);
  }, [androidAutoRouting, cancelMomentumPan, clearActivePan, clearAndroidTwoFingerPan, clearGestureState, flushPinchZoom, releasePanCapture, setPinchZoomActive, windowsDesktopInput]);
  const clearTouchGestureTimer = useCallback(() => {
    if (screenTouchTimer.current != null) window.clearTimeout(screenTouchTimer.current);
    screenTouchTimer.current = null;
  }, []);
  const clearTouchGestureSequence = useCallback(() => {
    clearTouchGestureTimer();
    screenTouchTapSequence.current = null;
  }, [clearTouchGestureTimer]);
  const settlePendingScreenTouchSequence = useCallback(() => {
    const sequence = screenTouchTapSequence.current;
    clearTouchGestureSequence();
    if (!sequence) return;
    const actions = settleScreenTouchTapSequence(
      screenTouchGesturesRef.current, sequence,
    );
    for (const action of actions) gestureActionRef.current?.(action);
  }, [clearTouchGestureSequence]);
  const scheduleScreenTouchSequenceExpiry = useCallback((sequence: AndroidMultiTouchTapSequence) => {
    clearTouchGestureTimer();
    const windowMs = screenTouchGesturesRef.current.tapIntervalMs;
    const wait = Math.max(0, sequence.endedAt + windowMs - performance.now());
    screenTouchTimer.current = window.setTimeout(() => {
      if (screenTouchTapSequence.current !== sequence) return;
      settlePendingScreenTouchSequence();
    }, wait);
  }, [clearTouchGestureTimer, settlePendingScreenTouchSequence]);
  const beginScreenTouchContact = useCallback((
    pointerId: number,
    x: number,
    y: number,
    activeTouchCount: number,
  ) => {
    if (!screenTouchGesturesAvailable) return;
    const startedAt = performance.now();
    let candidate = screenTouchCandidate.current;
    if (!candidate) {
      const sequence = screenTouchTapSequence.current;
      if (sequence) {
        const elapsed = startedAt - sequence.endedAt;
        const interval = screenTouchGesturesRef.current.tapIntervalMs;
        if (elapsed > interval) {
          settlePendingScreenTouchSequence();
        } else {
          // Keep the timer paused while a possible next tap is in progress.
          clearTouchGestureTimer();
        }
      }
      candidate = {
        contacts: new Map(),
        fingerCount: 0,
        firstStartedAt: startedAt,
        latestStartedAt: startedAt,
        moved: false,
        invalid: false,
      };
      screenTouchCandidate.current = candidate;
    }
    const contact: ScreenTouchContact = {
      startX: x, startY: y, x, y, startedAt, endedAt: null,
    };
    candidate.contacts.set(pointerId, contact);
    candidate.fingerCount = Math.max(candidate.fingerCount, candidate.contacts.size);
    candidate.latestStartedAt = startedAt;
    if (candidate.fingerCount > 3
      || startedAt - candidate.firstStartedAt > 120
      || activeTouchCount !== candidate.contacts.size) {
      candidate.invalid = true;
    }
  }, [screenTouchGesturesAvailable, clearTouchGestureTimer, settlePendingScreenTouchSequence]);
  const updateScreenTouchContact = useCallback((pointerId: number, x: number, y: number, endedAt?: number) => {
    const candidate = screenTouchCandidate.current;
    const contact = candidate?.contacts.get(pointerId);
    if (!candidate || !contact) return;
    contact.x = x;
    contact.y = y;
    if (endedAt !== undefined) contact.endedAt = endedAt;
    if (Math.hypot(x - contact.startX, y - contact.startY) > ANDROID_MULTI_TOUCH_TAP_MOVE_TOLERANCE_PX) candidate.moved = true;
  }, []);
  const finishScreenTouchCandidate = useCallback(() => {
    const candidate = screenTouchCandidate.current;
    screenTouchCandidate.current = null;
    if (!candidate) return;
    const endedAt = Math.max(
      candidate.firstStartedAt,
      ...[...candidate.contacts.values()].map((contact) => contact.endedAt ?? performance.now()),
    );
    const points = [...candidate.contacts.values()];
    const sample: AndroidMultiTouchTapSample = {
      fingerCount: candidate.fingerCount,
      x: points.reduce((sum, point) => sum + point.startX, 0) / Math.max(1, points.length),
      y: points.reduce((sum, point) => sum + point.startY, 0) / Math.max(1, points.length),
      startedAt: candidate.firstStartedAt,
      endedAt,
      moved: candidate.moved || candidate.invalid
        || candidate.latestStartedAt - candidate.firstStartedAt > 120,
    };
    const settings = screenTouchGesturesRef.current;
    const oneFingerWrites = sample.fingerCount === 1 && (
      androidAutoRouting
        ? !shouldAllowAndroidSingleFingerShortcut(
          androidInputPreferencesRef.current.fingerWritingEnabled,
        )
        : windowsDesktopInput && modeRef.current === 'write'
    );
    const result = advanceScreenTouchTapSequence(
      settings,
      screenTouchTapSequence.current,
      oneFingerWrites ? { ...sample, moved: true } : sample,
      settings.tapIntervalMs,
    );
    clearTouchGestureTimer();
    screenTouchTapSequence.current = result.sequence;
    for (const action of result.actions) gestureActionRef.current?.(action);
    if (result.sequence) scheduleScreenTouchSequenceExpiry(result.sequence);
  }, [
    androidAutoRouting, windowsDesktopInput, clearTouchGestureTimer, scheduleScreenTouchSequenceExpiry,
  ]);
  const resetScreenTouchGestures = useCallback(() => {
    screenTouchCandidate.current = null;
    clearTouchGestureSequence();
  }, [clearTouchGestureSequence]);
  const cancelConcurrentTouches = () => {
    resetScreenTouchGestures();
    clearAndroidTwoFingerPan();
    for (const [touchId, point] of [...touches.current.entries()]) {
      blockedTouches.current.add(touchId);
      if (point.target && typeof PointerEvent === 'function') {
        try {
          point.target.dispatchEvent(new PointerEvent('pointercancel', {
            bubbles: true,
            cancelable: true,
            pointerId: touchId,
            pointerType: 'touch',
            isPrimary: true,
          }));
        } catch {
          touches.current.delete(touchId);
          blockedTouches.current.delete(touchId);
        }
      } else {
        touches.current.delete(touchId);
        blockedTouches.current.delete(touchId);
      }
    }
    clearActivePan();
    pinchIds.current = null;
    pinchDistance.current = 0;
    pinchCenter.current = null;
    setPinchZoomActive(false);
    flushPinchZoom();
  };
  const beginAndroidPenTap = (e: ReactPointerEvent<HTMLDivElement>) => {
    const preferences = androidInputPreferencesRef.current;
    if (!androidAutoRouting || e.pointerType !== 'pen' || e.button !== 0
      || preferences.fingerOnlyEnabled
      || !preferences.penDoubleTap.enabled || !gestureAvailableRef.current
      || typeof PointerEvent !== 'function') return false;
    // Passive tracking only: the pen event is never intercepted, held or replayed,
    // so ink starts on pen-down and keeps every native (coalesced) sample.
    androidPenTapPassive.current = {
      pointerId: e.pointerId, x: e.clientX, y: e.clientY, startedAt: performance.now(),
    };
    return false;
  };
  const beginTactGestureCandidate = (
    e: ReactPointerEvent<HTMLDivElement>,
    writeBuffer: boolean,
  ): TactGestureCandidate => {
    clearGestureState(false);
    const sample = pointerSnapshot(e.nativeEvent);
    const candidate: TactGestureCandidate = {
      id: e.pointerId,
      replayPointerId: nextTactReplayPointerId--,
      pointerType: e.pointerType as 'mouse' | 'pen' | 'touch',
      target: e.target,
      down: sample,
      lastEvent: sample,
      x: e.clientX,
      y: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      startedAt: performance.now(),
      timer: null,
      frame: null,
      fired: false,
      writeBuffer,
      replayStarted: false,
      replayMode: null,
      bufferedMoves: [],
      restoreTemporaryTool: null,
    };
    gestureCandidate.current = candidate;
    const settings = gestureSettingsRef.current;
    if (settings.longPress.enabled) {
      candidate.timer = window.setTimeout(() => {
        const active = gestureCandidate.current;
        if (!active || active.id !== e.pointerId || active.fired) return;
        const distance = Math.hypot(active.lastX - active.x, active.lastY - active.y);
        if (!shouldRecognizeLongPress(
          gestureSettingsRef.current,
          modeRef.current,
          active.pointerType,
          performance.now() - active.startedAt,
          distance,
        )) return;
        active.fired = true;
        active.timer = null;
        previousTap.current = null;
        if (pan.current?.id === active.id) clearActivePan();
        if (active.writeBuffer) {
          const restore = gestureActionRef.current?.(
            gestureSettingsRef.current.longPress.action,
            true,
            androidAutoRouting && active.pointerType === 'pen' ? 'stylus' : undefined,
          );
          active.restoreTemporaryTool = typeof restore === 'function' ? restore : null;
          active.frame = requestAnimationFrame(() => {
            active.frame = null;
            if (gestureCandidate.current !== active || !active.fired) return;
            const replayMode: TactGestureReplayMode = active.restoreTemporaryTool ? 'temporary' : 'original';
            if (!startTactGestureReplay(active, replayMode) && replayMode === 'temporary') {
              active.restoreTemporaryTool?.();
              active.restoreTemporaryTool = null;
              startTactGestureReplay(active, 'original');
            }
          });
        } else {
          const action = gestureSettingsRef.current.longPress.action;
          if (isTemporaryTactToolAction(action)) {
            const restore = gestureActionRef.current?.(
              action,
              true,
              androidAutoRouting && active.pointerType === 'pen' ? 'stylus' : undefined,
            );
            active.restoreTemporaryTool = typeof restore === 'function' ? restore : null;
          } else {
            gestureActionRef.current?.(
              action,
              false,
              androidAutoRouting && active.pointerType === 'pen' ? 'stylus' : undefined,
            );
          }
        }
      }, settings.longPressMs);
    }
    return candidate;
  };
  const clearPassiveWriteHold = () => {
    const hold = passiveWriteHold.current;
    if (!hold) return;
    if (hold.timer != null) window.clearTimeout(hold.timer);
    if (hold.frame != null) cancelAnimationFrame(hold.frame);
    if (hold.replayStarted) dispatchTactGestureReplay(hold, 'pointercancel', hold.lastEvent);
    hold.restoreTemporaryTool?.();
    passiveWriteHold.current = null;
  };
  const cancelFingerHoldForStylus = () => {
    const hold = passiveWriteHold.current;
    if (!androidAutoRouting || hold?.pointerType !== 'touch') return;
    if (typeof PointerEvent === 'function') {
      try {
        hold.target.dispatchEvent(new PointerEvent('pointercancel', {
          ...hold.down,
          pointerId: hold.id,
          pointerType: 'touch',
          bubbles: true,
          cancelable: true,
          composed: true,
        }));
        return;
      } catch { /* Fall through to cancel any synthetic replay and restore. */ }
    }
    clearPassiveWriteHold();
  };
  // Keep normal pen/mouse writing native and immediate. Only after a still hold
  // fires do we cancel the original stroke and replay the same contact with the
  // temporary tool. Buffering Windows pen input here delays every ordinary stroke.
  const beginPassiveWriteHold = (e: ReactPointerEvent<HTMLDivElement>) => {
    clearPassiveWriteHold();
    const settings = gestureSettingsRef.current;
    const sample = pointerSnapshot(e.nativeEvent);
    const hold: TactGestureCandidate = {
      id: e.pointerId, replayPointerId: nextTactReplayPointerId--, pointerType: e.pointerType as 'mouse' | 'pen' | 'touch',
      target: e.target, down: sample, lastEvent: sample,
      x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY,
      startedAt: performance.now(), timer: null, frame: null, fired: false,
      writeBuffer: true, replayStarted: false, replayMode: null, bufferedMoves: [], restoreTemporaryTool: null,
    };
    passiveWriteHold.current = hold;
    hold.timer = window.setTimeout(() => {
      if (passiveWriteHold.current !== hold || hold.fired) return;
      hold.timer = null;
      const distance = Math.hypot(hold.lastX - hold.x, hold.lastY - hold.y);
      const elapsed = performance.now() - hold.startedAt;
      const isFingerHold = hold.pointerType === 'touch';
      const fingerPreferences = androidInputPreferencesRef.current;
      const recognized = isFingerHold
        ? androidAutoRouting && shouldRecognizeAndroidFingerLongPress({
          enabled: fingerPreferences.fingerLongPress.enabled,
          fingerWritingEnabled: fingerPreferences.fingerWritingEnabled,
          fingerOnlyEnabled: fingerPreferences.fingerOnlyEnabled,
          mode: modeRef.current,
          pointerType: hold.pointerType,
          isPrimary: hold.down.isPrimary === true,
          stylusContactActive: pen.current !== null,
          contactCount: touches.current.size,
          rejectedByInputGuard: blockedTouches.current.has(hold.id),
          elapsedMs: elapsed,
          durationMs: settings.longPressMs,
          movementPx: distance,
        })
        : shouldRecognizeLongPress(
          gestureSettingsRef.current,
          modeRef.current,
          hold.pointerType,
          elapsed,
          distance,
        );
      if (!recognized) return;
      hold.fired = true;
      androidPenTapPassive.current = null;
      androidLastPenTap.current = null;
      if (isFingerHold) {
        if (screenTouchTimer.current != null) window.clearTimeout(screenTouchTimer.current);
        screenTouchTimer.current = null;
        if (screenTouchCandidate.current) screenTouchCandidate.current.invalid = true;
        screenTouchTapSequence.current = null;
      }
      try {
        const cancel = new PointerEvent('pointercancel', { ...hold.down, bubbles: true, cancelable: true, composed: true });
        replayedTactGestureEvents.add(cancel);
        hold.target.dispatchEvent(cancel);
      } catch { /* Native stroke stays if the cancel cannot be dispatched. */ }
      const action = isFingerHold
        ? fingerPreferences.fingerLongPress.action
        : gestureSettingsRef.current.longPress.action;
      const source = isFingerHold ? 'finger' : androidAutoRouting ? 'stylus' : undefined;
      const restore = gestureActionRef.current?.(action, true, source);
      hold.restoreTemporaryTool = typeof restore === 'function' ? restore : null;
      hold.frame = requestAnimationFrame(() => {
        hold.frame = null;
        if (passiveWriteHold.current !== hold) return;
        if (!startTactGestureReplay(hold, hold.restoreTemporaryTool ? 'temporary' : 'original')) {
          hold.restoreTemporaryTool?.();
          hold.restoreTemporaryTool = null;
        }
      });
    }, settings.longPressMs);
  };
  const onPointerDownCapture = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (replayedAndroidPenEvents.has(e.nativeEvent)) return;
    if (replayedTactGestureEvents.has(e.nativeEvent) || isTactGestureExcludedTarget(e.target)) return;
    const miniWhiteboardInkTarget = isMiniWhiteboardInkTarget(e.target);
    if (miniWhiteboardInkTarget && e.pointerType === 'touch') resetScreenTouchGestures();
    cancelMomentumPan();
    if (androidAutoRouting && e.pointerType === 'pen') cancelFingerHoldForStylus();
    const pendingWritePen = gestureCandidate.current;
    if (pendingWritePen && pendingWritePen.id !== e.pointerId) {
      const keepPenContact = pendingWritePen.writeBuffer
        && pendingWritePen.pointerType === 'pen'
        && pen.current === pendingWritePen.id
        && e.pointerType !== 'pen';
      if (!keepPenContact) clearGestureState();
    }
    const pointerMode = resolvePointerInteractionMode(
      modeRef.current, e.pointerType, androidAutoRouting, androidInputPreferencesRef.current.fingerWritingEnabled,
      androidInputPreferencesRef.current.fingerOnlyEnabled,
    );
    if (androidAutoRouting && e.pointerType === 'pen' && androidInputPreferencesRef.current.fingerOnlyEnabled) {
      setActiveStylusPointer(e.pointerId);
    }
    const selectedAnnotationPointer = shouldMoveSelectedAnnotationInScrollMode(
      pointerMode,
      e.pointerType,
      selectedAnnotationTargetRef.current?.(e.target) === true,
    ) && !(e.pointerType === 'touch' && blockedTouches.current.size > 0);
    if (selectedAnnotationPointer) selectedAnnotationPointers.current.add(e.pointerId);
    if (e.pointerType === 'touch') {
      if (androidAutoRouting) flushPendingAndroidPenTap();
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY, target: e.target });
      if (shouldBlockTouchDuringStylusContact(e.pointerType, pen.current !== null, androidAutoRouting)) {
        if (screenTouchGesturesAvailable) resetScreenTouchGestures();
        blockedTouches.current.add(e.pointerId);
        cancelMomentumPan();
        clearActivePan();
        e.preventDefault();
        e.stopPropagation();
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Synthetic or already-captured pointer. */ }
        return;
      }
      if (!selectedAnnotationPointer && !miniWhiteboardInkTarget) {
        beginScreenTouchContact(e.pointerId, e.clientX, e.clientY, touches.current.size);
      }
      if (blockedTouches.current.size) {
        // Track later contacts so a three-finger tap can complete after the
        // existing pinch path captures the first two.
        selectedAnnotationPointers.current.delete(e.pointerId);
        blockedTouches.current.add(e.pointerId);
        e.preventDefault();
        e.stopPropagation();
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Synthetic or already-captured pointer. */ }
        return;
      }
      if (touches.current.size >= 2) {
        const pair = [...touches.current.entries()].slice(-2);
        const [firstId, first] = pair[0];
        const [secondId, second] = pair[1];
        const startedAt = performance.now();
        const startDistance = Math.max(1, Math.hypot(second.x - first.x, second.y - first.y));
        const startCenter = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
        pinchIds.current = [firstId, secondId];
        blockedTouches.current.add(firstId);
        blockedTouches.current.add(secondId);
        setPinchZoomActive(true);
        pinchDistance.current = startDistance;
        pinchCenter.current = { ...startCenter, at: startedAt };
        clearAndroidTwoFingerPan();
        if (shouldUseAndroidTwoFingerPanMomentum({
          androidAutoRouting,
          pointerMode,
          fingerWritingEnabled: androidInputPreferencesRef.current.fingerWritingEnabled,
          fingerOnlyEnabled: androidInputPreferencesRef.current.fingerOnlyEnabled,
          contactCount: pair.length,
        })) {
          const snapType = e.currentTarget.style.scrollSnapType;
          e.currentTarget.style.scrollSnapType = 'none';
          androidTwoFingerPan.current = {
            ids: [firstId, secondId],
            surface: e.currentTarget,
            startCenter,
            panStarted: false,
            samples: [{ at: startedAt, x: 0, y: 0 }],
            snapType,
          };
        }
        cancelMomentumPan();
        clearActivePan();
        e.preventDefault();
        e.stopPropagation();
        const pointersToCancel = new Set<number>();
        if (pointerMode === 'write') pointersToCancel.add(firstId);
        for (const id of [firstId, secondId]) {
          if (selectedAnnotationPointers.current.has(id)) pointersToCancel.add(id);
        }
        for (const id of pointersToCancel) {
          const contact = touches.current.get(id);
          if (contact?.target instanceof Element) {
            preserveCancel.current = id;
            try {
              contact.target.dispatchEvent(new PointerEvent('pointercancel', {
                bubbles: true, pointerId: id, pointerType: 'touch', isPrimary: id === firstId,
              }));
            } finally {
              preserveCancel.current = null;
            }
          }
        }
        selectedAnnotationPointers.current.delete(firstId);
        selectedAnnotationPointers.current.delete(secondId);
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Synthetic or already-captured pointer. */ }
        return;
      }
    }
    if (selectedAnnotationPointer) return;
    if (beginAndroidPenTap(e)) return;
    const primaryContact = isEligibleTactPointerContact({
      pointerType: e.pointerType,
      button: e.button,
      buttons: e.buttons,
      isPrimary: e.isPrimary,
      windowsDesktopInput,
    });
    const fingerHoldContact = androidAutoRouting
      && e.pointerType === 'touch'
      && e.button === 0
      && (e.buttons & 1) === 1
      && e.isPrimary
      && !miniWhiteboardInkTarget
      && (androidInputPreferencesRef.current.fingerWritingEnabled || androidInputPreferencesRef.current.fingerOnlyEnabled);
    const supportsGesture = gestureAvailableRef.current
      && !pan.current
      && !miniWhiteboardInkTarget
      && canStartTactGesture(pointerMode, e.pointerType, primaryContact, gestureSettingsRef.current)
      && (pointerMode !== 'write' || windowsDesktopInput);
    const passiveWriteShortcut = pointerMode === 'write'
      && (androidAutoRouting || windowsDesktopInput)
      && gestureAvailableRef.current
      && (
        (e.pointerType === 'pen'
          && primaryContact
          && (!androidAutoRouting || !androidInputPreferencesRef.current.fingerOnlyEnabled)
          && gestureSettingsRef.current.longPress.enabled
          && isTemporaryTactToolAction(gestureSettingsRef.current.longPress.action))
        || (windowsDesktopInput && e.pointerType === 'mouse'
          && primaryContact
          && gestureSettingsRef.current.longPress.enabled
          && isTemporaryTactToolAction(gestureSettingsRef.current.longPress.action))
        || (fingerHoldContact
          && androidInputPreferencesRef.current.fingerLongPress.enabled
          && isTemporaryTactToolAction(androidInputPreferencesRef.current.fingerLongPress.action))
      )
      && typeof PointerEvent === 'function';
    if (passiveWriteShortcut) {
      beginPassiveWriteHold(e);
    }
    if (pointerMode === 'write') {
      // Suppress concurrent fallback contacts only while a real pen is down.
      // This is not hardware palm rejection; fallback touch remains usable alone.
      if (pen.current !== null && e.pointerType !== 'pen') {
        e.preventDefault(); e.stopPropagation(); return;
      }
      if (supportsGesture
        && gestureSettingsRef.current.longPress.enabled
        && isTemporaryTactToolAction(gestureSettingsRef.current.longPress.action)
        && typeof PointerEvent === 'function'
        && passiveWriteHold.current?.id !== e.pointerId) {
        const candidate = beginTactGestureCandidate(e, true);
        if (e.pointerType === 'pen') setActiveStylusPointer(e.pointerId);
        e.preventDefault();
        e.stopPropagation();
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Synthetic devices may not support capture. */ }
        if (!candidate.timer) {
          candidate.replayMode = 'original';
          startTactGestureReplay(candidate, 'original');
        }
        return;
      }
      clearGestureState();
      if (e.pointerType === 'pen') {
        setActiveStylusPointer(e.pointerId);
        if (androidAutoRouting) {
          cancelConcurrentTouches();
        }
      }
      return;
    }
    if (touchNavigationOnlyRef.current && e.pointerType === 'touch' && pointerMode === 'scroll') {
      // Single-slide PPTX swipes are resolved on pointerup. Keep the touch in
      // the gesture stream so a second contact can still start pinch zoom, but
      // don't let a lone contact pan the slide underneath the swipe.
      e.preventDefault();
      e.stopPropagation();
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Synthetic input may not support pointer capture. */ }
      return;
    }
    if (supportsGesture) {
      beginTactGestureCandidate(e, false);
    } else if (pointerMode === 'scroll') {
      previousTap.current = null;
    }
    if (!shouldAllowPointerPanning(
      e.pointerType,
      freeMovingRef.current,
      androidAutoRouting,
      androidInputPreferencesRef.current.fingerWritingEnabled,
    )) {
      if (supportsGesture) {
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Some synthetic input cannot be captured. */ }
      }
      return;
    }
    e.stopPropagation();
    e.preventDefault();
    if (!canStartPointerPan({
      pointerType: e.pointerType,
      button: e.button,
      buttons: e.buttons,
      isPrimary: e.isPrimary,
      windowsDesktopInput,
    }) || pan.current) return;
    const snapType = androidAutoRouting && e.pointerType === 'touch'
      ? e.currentTarget.style.scrollSnapType
      : null;
    if (snapType !== null) e.currentTarget.style.scrollSnapType = 'none';
    const startedAt = performance.now();
    const burst = carryGestureBurst(
      recentGestureBurst.current.value,
      startedAt - recentGestureBurst.current.at,
    );
    if (burst === 0) recentGestureBurst.current = { value: 0, at: startedAt };
    panSurface.current = e.currentTarget;
    panBounds.current = {
      maxX: Math.max(0, e.currentTarget.scrollWidth - e.currentTarget.clientWidth),
      maxY: Math.max(0, e.currentTarget.scrollHeight - e.currentTarget.clientHeight),
    };
    const exactTouchScroll = androidAutoRouting && e.pointerType === 'touch' && pointerMode === 'scroll';
    pan.current = {
      id: e.pointerId, pointerType: e.pointerType,
      exactTouchScroll,
      lastX: e.clientX, lastY: e.clientY, lastAt: startedAt, burst,
      velocityX: 0, velocityY: 0, snapType, samples: [], motionHeld: false,
      pending: { x: 0, y: 0 }, frame: 0,
    };
    if (windowsDesktopInput) panCaptureTarget.current = e.currentTarget;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Synthetic or already-captured pointer. */ }
  };
  const onPointerMoveCapture = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (replayedAndroidPenEvents.has(e.nativeEvent) || replayedTactGestureEvents.has(e.nativeEvent)) return;
    const penHold = passiveWriteHold.current;
    if (penHold?.id === e.pointerId) {
      penHold.lastX = e.clientX;
      penHold.lastY = e.clientY;
      const sample = pointerSnapshot(e.nativeEvent);
      penHold.lastEvent = sample;
      if (penHold.fired) {
        e.preventDefault();
        e.stopPropagation();
        const moves = pointerMoveSnapshots(e.nativeEvent);
        if (penHold.replayStarted) dispatchTactGestureMoveReplay(penHold, moves);
        else penHold.bufferedMoves.push(moves);
        return;
      }
      if (Math.hypot(e.clientX - penHold.x, e.clientY - penHold.y) > TACT_GESTURE_MOVE_TOLERANCE_PX) {
        if (penHold.timer != null) window.clearTimeout(penHold.timer);
        passiveWriteHold.current = null;
      }
    }
    const passiveTap = androidPenTapPassive.current;
    if (passiveTap?.pointerId === e.pointerId && Math.hypot(e.clientX - passiveTap.x, e.clientY - passiveTap.y) > PEN_TAP_MAX_DISTANCE_PX) passiveTap.moved = true;
    const androidPenTap = androidPenTapCandidate.current;
    if (androidPenTap?.pointerId === e.pointerId) {
      e.preventDefault();
      e.stopPropagation();
      const wasForwarding = androidPenTap.forwarding;
      if (!wasForwarding) {
        // Keep every native sample gathered before the stroke threshold. The
        // old path replayed only the final move, which dropped the beginning
        // of fine strokes and made handwriting look interrupted.
        androidPenTap.bufferedMoves.push(pointerSnapshot(e.nativeEvent));
      }
      const shouldStartStroke = !wasForwarding && (
        shouldStartAndroidPenStroke(
          { x: androidPenTap.down.clientX ?? e.clientX, y: androidPenTap.down.clientY ?? e.clientY },
          { x: e.clientX, y: e.clientY },
          androidPenTap.bufferedMoves.length,
        )
      );
      if (shouldStartStroke) {
        if (androidPenTap.matchesPrevious) flushPendingAndroidPenTap();
        androidPenTap.forwarding = dispatchAndroidPenReplay(androidPenTap.target, 'pointerdown', androidPenTap.down);
        if (androidPenTap.forwarding) {
          replayBufferedAndroidPenMoves(androidPenTap.bufferedMoves, (move) => {
            dispatchAndroidPenReplay(androidPenTap.target, 'pointermove', move);
          });
          androidPenTap.bufferedMoves = [];
        }
      }
      if (wasForwarding) {
        dispatchAndroidPenReplay(androidPenTap.target, 'pointermove', pointerSnapshot(e.nativeEvent));
      }
      return;
    }
    const tactWrite = gestureCandidate.current;
    if (tactWrite?.id === e.pointerId && tactWrite.writeBuffer) {
      const sample = pointerSnapshot(e.nativeEvent);
      tactWrite.lastX = e.clientX;
      tactWrite.lastY = e.clientY;
      tactWrite.lastEvent = sample;
      if (tactWrite.replayStarted) {
        e.preventDefault();
        e.stopPropagation();
        dispatchTactGestureMoveReplay(tactWrite, pointerMoveSnapshots(e.nativeEvent));
        return;
      }
      tactWrite.bufferedMoves.push(pointerMoveSnapshots(e.nativeEvent));
      if (!tactWrite.fired
        && Math.hypot(e.clientX - tactWrite.x, e.clientY - tactWrite.y) > TACT_GESTURE_MOVE_TOLERANCE_PX) {
        if (tactWrite.timer != null) window.clearTimeout(tactWrite.timer);
        tactWrite.timer = null;
        startTactGestureReplay(tactWrite, 'original');
      }
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (selectedAnnotationPointers.current.has(e.pointerId) && !pinchIds.current?.includes(e.pointerId)) {
      if (e.pointerType === 'touch') {
        const point = touches.current.get(e.pointerId);
        if (point) {
          point.x = e.clientX;
          point.y = e.clientY;
        }
      }
      return;
    }
    if (e.pointerType === 'touch') {
      const point = touches.current.get(e.pointerId);
      if (point) {
        point.x = e.clientX;
        point.y = e.clientY;
        updateScreenTouchContact(e.pointerId, e.clientX, e.clientY);
      }
      if (blockedTouches.current.has(e.pointerId)) {
        e.preventDefault();
        e.stopPropagation();
        const candidate = screenTouchCandidate.current;
        if (candidate && candidate.fingerCount >= 2 && !candidate.moved) return;
        const ids = pinchIds.current;
        if (ids) {
          const a = touches.current.get(ids[0]), b = touches.current.get(ids[1]);
          if (a && b) {
            const distance = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
            const factor = pinchDistance.current > 0 ? distance / pinchDistance.current : null;
            pinchDistance.current = distance;
            const center = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
            const previousCenter = pinchCenter.current;
            const now = performance.now();
            if (androidAutoRouting && previousCenter) {
              const dx = previousCenter.x - center.x;
              const dy = previousCenter.y - center.y;
              const active = androidTwoFingerPan.current;
              const tracksThisPair = active !== null
                && ids.every((id) => active.ids.includes(id));
              if (tracksThisPair && active) {
                if (!active.panStarted && didAndroidTwoFingerPanCrossSlop(
                  active.startCenter.x, active.startCenter.y, center.x, center.y,
                )) {
                  active.panStarted = true;
                  active.samples = [{ at: now, x: 0, y: 0 }];
                }
                if (active.panStarted) {
                  const surface = active.surface;
                  const lockHorizontal = horizontalPanLockedRef?.current === true;
                  const beforeX = surface.scrollLeft;
                  const beforeY = surface.scrollTop;
                  const bounds = {
                    maxX: Math.max(0, surface.scrollWidth - surface.clientWidth),
                    maxY: Math.max(0, surface.scrollHeight - surface.clientHeight),
                  };
                  const nextX = clampFlingPosition(beforeX + (lockHorizontal ? 0 : dx), bounds.maxX);
                  const nextY = clampFlingPosition(beforeY + dy, bounds.maxY);
                  applyPointerPan(surface, dx, dy, 1, lockHorizontal, bounds);
                  active.samples = pushPointerPanSample(
                    active.samples,
                    now,
                    nextX - beforeX,
                    nextY - beforeY,
                  );
                }
              } else {
                const elapsed = now - previousCenter.at;
                const settings = scrollSettingsRef.current;
                const gain = scrollGain(settings) * (1 - dragResistanceRef.current / 100);
                const boost = gestureBoost(Math.hypot(dx, dy), elapsed, settings.acceleration, 0, 1.45);
                applyPointerPan(e.currentTarget, dx, dy, gain * boost, horizontalPanLockedRef?.current === true, panBounds.current);
              }
            }
            pinchCenter.current = { ...center, at: now };
            if (factor !== null) {
              queuePinchZoom(factor, { clientX: center.x, clientY: center.y });
            }
          }
        }
        return;
      }
      if (touchNavigationOnlyRef.current && resolvePointerInteractionMode(
        modeRef.current,
        e.pointerType,
        androidAutoRouting,
        androidInputPreferencesRef.current.fingerWritingEnabled,
        androidInputPreferencesRef.current.fingerOnlyEnabled,
      ) === 'scroll') {
        // A single-slide touch is handled by the PPTX swipe recognizer, while
        // the blocked two-finger path above remains available for pinch zoom.
        e.preventDefault();
        e.stopPropagation();
        return;
      }
    }
    const candidate = gestureCandidate.current;
    if (candidate?.id === e.pointerId) {
      candidate.lastX = e.clientX;
      candidate.lastY = e.clientY;
      if (!candidate.fired && Math.hypot(e.clientX - candidate.x, e.clientY - candidate.y) > 8) {
        clearGestureState();
      }
    }
    const pointerMode = resolvePointerInteractionMode(
      modeRef.current, e.pointerType, androidAutoRouting, androidInputPreferencesRef.current.fingerWritingEnabled,
      androidInputPreferencesRef.current.fingerOnlyEnabled,
    );
    if (pointerMode === 'write') {
      if (pen.current !== null && e.pointerType !== 'pen') { e.preventDefault(); e.stopPropagation(); }
      return;
    }
    e.stopPropagation();
    const drag = pan.current;
    if (!drag || drag.id !== e.pointerId) return;
    e.preventDefault();
    const now = performance.now();
    const dx = drag.lastX - e.clientX;
    const dy = drag.lastY - e.clientY;
    if (drag.exactTouchScroll && !drag.motionHeld && (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01)) {
      drag.motionHeld = true;
      onScrollMotionStateChangeRef.current?.('drag');
    }
    if (drag.exactTouchScroll) {
      if (dx === 0 && dy === 0) return;
      drag.lastX = e.clientX;
      drag.lastY = e.clientY;
      if (drag.frame) {
        // Multiple Android touch samples can arrive before a display frame.
        // Keep the first sample immediate, then combine the rest into one
        // frame-aligned scroll write without changing the total 1:1 distance.
        accumulatePointerPanDelta(drag.pending, dx, dy);
        return;
      }
      const traceStartedAt = isAndroidPdfMotionFrameTraceCaptureArmed() ? performance.now() : 0;
      applyPointerPan(
        e.currentTarget, dx, dy, 1, horizontalPanLockedRef?.current === true, panBounds.current,
      );
      const elapsed = now - drag.lastAt;
      const velocity = updatePointerPanVelocity(drag.velocityX, drag.velocityY, dx, dy, elapsed, 1);
      drag.velocityX = velocity.velocityX;
      drag.velocityY = velocity.velocityY;
      drag.samples = pushPointerPanSample(drag.samples, now, horizontalPanLockedRef?.current ? 0 : dx, dy);
      drag.lastAt = now;
      const surface = e.currentTarget;
      drag.frame = requestAnimationFrame((frameAt) => {
        drag.frame = 0;
        if (pan.current !== drag) return;
        flushPendingTouchPan(
          drag, surface, panBounds.current, horizontalPanLockedRef?.current === true, frameAt,
        );
      });
      if (traceStartedAt) recordAndroidPdfFrameWork('touch-pan', performance.now() - traceStartedAt);
      return;
    }
    const elapsed = now - drag.lastAt;
    const settings = scrollSettingsRef.current;
    const gain = scrollGain(settings);
    if (settings.acceleration) {
      drag.burst = gestureBurst(drag.burst, Math.hypot(dx, dy), elapsed);
      recentGestureBurst.current = { value: drag.burst, at: now };
    } else {
      drag.burst = 0;
      recentGestureBurst.current = { value: 0, at: now };
    }
    const boost = gestureBoost(Math.hypot(dx, dy), elapsed, settings.acceleration, drag.burst);
    const appliedGain = pointerPanGain(e.pointerType, drag.exactTouchScroll, gain, dragResistanceRef.current, boost);
    const panLocked = horizontalPanLockedRef?.current === true;
    applyPointerPan(e.currentTarget, dx, dy, appliedGain, panLocked, panBounds.current);
    const velocity = updatePointerPanVelocity(
      drag.velocityX, drag.velocityY, panLocked ? 0 : dx, dy, elapsed, appliedGain,
    );
    drag.velocityX = velocity.velocityX;
    drag.velocityY = velocity.velocityY;
    drag.samples = pushPointerPanSample(drag.samples, now, panLocked ? 0 : dx * appliedGain, dy * appliedGain);
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    drag.lastAt = now;
  };
  const finishPointer = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (replayedAndroidPenEvents.has(e.nativeEvent) || replayedTactGestureEvents.has(e.nativeEvent)) return;
    const penHold = passiveWriteHold.current;
    if (penHold?.id === e.pointerId) {
      if (!penHold.fired) {
        if (penHold.timer != null) window.clearTimeout(penHold.timer);
        passiveWriteHold.current = null;
      } else {
        if (penHold.frame != null) cancelAnimationFrame(penHold.frame);
        if (penHold.replayStarted) {
          dispatchTactGestureReplay(penHold, e.type === 'pointerup' ? 'pointerup' : 'pointercancel', pointerSnapshot(e.nativeEvent));
        }
        penHold.restoreTemporaryTool?.();
        passiveWriteHold.current = null;
        androidPenTapPassive.current = null;
        if (e.pointerType === 'touch' && !(e.type === 'pointercancel' && preserveCancel.current === e.pointerId)) {
          touches.current.delete(e.pointerId);
          blockedTouches.current.delete(e.pointerId);
        }
        finishStylusPointer(e.pointerId, e.pointerType, e.type);
        e.preventDefault();
        e.stopPropagation();
        return;
      }
    }
    const passiveTap = androidPenTapPassive.current;
    if (passiveTap?.pointerId === e.pointerId) {
      androidPenTapPassive.current = null;
      const preferences = androidInputPreferencesRef.current.penDoubleTap;
      const endedAt = performance.now();
      const duration = endedAt - passiveTap.startedAt;
      if (e.type === 'pointerup' && preferences.enabled && !passiveTap.moved && duration <= Math.min(PEN_TAP_MAX_DURATION_MS, preferences.windowMs)) {
        const currentTap: AndroidPenTapSample = { x: passiveTap.x, y: passiveTap.y, startedAt: passiveTap.startedAt, endedAt };
        if (!androidInputPreferencesRef.current.fingerOnlyEnabled
          && shouldRecognizeAndroidPenDoubleTap(true, preferences.windowMs, androidLastPenTap.current, currentTap)) {
          androidLastPenTap.current = null;
          gestureActionRef.current?.(preferences.action, false, 'stylus');
        } else {
          androidLastPenTap.current = currentTap;
        }
      } else {
        androidLastPenTap.current = null;
      }
    }
    const androidPenTap = androidPenTapCandidate.current;
    if (androidPenTap?.pointerId === e.pointerId) {
      e.preventDefault();
      e.stopPropagation();
      const eventSnapshot = pointerSnapshot(e.nativeEvent);
      if (androidPenTap.forwarding) {
        dispatchAndroidPenReplay(
          androidPenTap.target,
          e.type === 'pointercancel' ? 'pointercancel' : 'pointerup',
          eventSnapshot,
        );
      } else if (e.type === 'pointercancel' || e.type === 'lostpointercapture') {
        if (androidPenTap.matchesPrevious) flushPendingAndroidPenTap();
      } else {
        const endedAt = performance.now();
        const currentTap: AndroidPenTapSample = {
          x: androidPenTap.down.clientX ?? e.clientX,
          y: androidPenTap.down.clientY ?? e.clientY,
          startedAt: androidPenTap.startedAt,
          endedAt,
        };
        const previous = androidPendingPenTap.current;
        const preferences = androidInputPreferencesRef.current.penDoubleTap;
        if (!androidInputPreferencesRef.current.fingerOnlyEnabled
          && androidPenTap.matchesPrevious && previous && shouldRecognizeAndroidPenDoubleTap(
          preferences.enabled,
          preferences.windowMs,
          previous.sample,
          currentTap,
        )) {
          if (previous.timer != null) window.clearTimeout(previous.timer);
          androidPendingPenTap.current = null;
          gestureActionRef.current?.(preferences.action, false, 'stylus');
        } else {
          if (previous) flushPendingAndroidPenTap();
          const maxTapDuration = Math.min(250, preferences.windowMs);
          if (preferences.enabled && endedAt - androidPenTap.startedAt <= maxTapDuration) {
            const pending: AndroidPendingPenTap = {
              target: androidPenTap.target,
              down: androidPenTap.down,
              up: eventSnapshot,
              sample: { ...currentTap, x: e.clientX, y: e.clientY },
              timer: null,
            };
            pending.timer = window.setTimeout(() => {
              if (androidPendingPenTap.current === pending) flushPendingAndroidPenTap();
            }, preferences.windowMs);
            androidPendingPenTap.current = pending;
          } else {
            dispatchAndroidPenReplay(androidPenTap.target, 'pointerdown', androidPenTap.down);
            dispatchAndroidPenReplay(androidPenTap.target, 'pointerup', eventSnapshot);
          }
        }
      }
      androidPenTapCandidate.current = null;
      finishStylusPointer(e.pointerId, e.pointerType, e.type);
      return;
    }
    const tactWrite = gestureCandidate.current;
    if (tactWrite?.id === e.pointerId && tactWrite.writeBuffer) {
      if (tactWrite.timer != null) window.clearTimeout(tactWrite.timer);
      if (tactWrite.frame != null) cancelAnimationFrame(tactWrite.frame);
      const eventSnapshot = pointerSnapshot(e.nativeEvent);
      const cancelled = e.type !== 'pointerup';
      if (!cancelled && !tactWrite.replayStarted && !tactWrite.fired) {
        startTactGestureReplay(tactWrite, 'original');
      }
      if (tactWrite.replayStarted) {
        dispatchTactGestureReplay(
          tactWrite,
          cancelled ? 'pointercancel' : 'pointerup',
          eventSnapshot,
        );
      }
      tactWrite.restoreTemporaryTool?.();
      gestureCandidate.current = null;
      previousTap.current = null;
      finishStylusPointer(e.pointerId, e.pointerType, e.type);
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    const isSyntheticSelectedObjectCancel = e.type === 'pointercancel' && preserveCancel.current === e.pointerId;
    if (selectedAnnotationPointers.current.delete(e.pointerId)) {
      if (e.pointerType === 'touch' && !isSyntheticSelectedObjectCancel) {
        touches.current.delete(e.pointerId);
        blockedTouches.current.delete(e.pointerId);
      }
      finishStylusPointer(e.pointerId, e.pointerType, e.type);
      return;
    }
    const candidate = gestureCandidate.current;
    if (candidate?.id === e.pointerId) {
      if (candidate.timer != null) window.clearTimeout(candidate.timer);
      candidate.restoreTemporaryTool?.();
      candidate.restoreTemporaryTool = null;
      gestureCandidate.current = null;
      if (candidate.fired || e.type === 'pointercancel' || e.type === 'lostpointercapture') {
        previousTap.current = null;
      } else {
        const endedAt = performance.now();
        const currentTap: GestureTap = {
          pointerType: candidate.pointerType as GestureTap['pointerType'],
          x: e.clientX,
          y: e.clientY,
          startedAt: candidate.startedAt,
          endedAt,
        };
        const settings = gestureSettingsRef.current;
        if (shouldRecognizeDoubleClick(settings, modeRef.current, previousTap.current, currentTap)) {
          previousTap.current = null;
          gestureActionRef.current?.(
            settings.doubleClick.action,
            false,
            androidAutoRouting && candidate.pointerType === 'pen' ? 'stylus' : undefined,
          );
        } else if (settings.doubleClick.enabled && endedAt - candidate.startedAt < settings.longPressMs) {
          previousTap.current = currentTap;
        } else {
          previousTap.current = null;
        }
      }
    } else if (e.type === 'pointercancel' || e.type === 'lostpointercapture') {
      previousTap.current = null;
    }
    if (e.pointerType === 'touch') {
      const isSyntheticCancel = e.type === 'pointercancel' && preserveCancel.current === e.pointerId;
      if (!isSyntheticCancel) {
        finishAndroidTwoFingerPan(e.pointerId, e.type, e.clientX, e.clientY, performance.now());
      }
      if (!isSyntheticCancel) {
        const alreadyEnded = screenTouchCandidate.current?.contacts.get(e.pointerId)?.endedAt != null;
        updateScreenTouchContact(e.pointerId, e.clientX, e.clientY, performance.now());
        if (e.type === 'pointercancel' || (e.type === 'lostpointercapture' && !alreadyEnded)) {
          const candidate = screenTouchCandidate.current;
          if (candidate) candidate.invalid = true;
        }
        touches.current.delete(e.pointerId);
        blockedTouches.current.delete(e.pointerId);
      }
      if (blockedTouches.current.has(e.pointerId) && !isSyntheticCancel) {
        e.preventDefault();
        e.stopPropagation();
      }
      if (pinchIds.current && !pinchIds.current.every((id) => touches.current.has(id))) {
        pinchIds.current = null;
        pinchDistance.current = 0;
        pinchCenter.current = null;
        setPinchZoomActive(false);
        flushPinchZoom();
      }
      if (!isSyntheticCancel && screenTouchGesturesAvailable && touches.current.size === 0) {
        finishScreenTouchCandidate();
      }
    }
    finishStylusPointer(e.pointerId, e.pointerType, e.type);
    const activePan = pan.current;
    if (activePan?.id !== e.pointerId) return;
    const releaseNow = performance.now();
    if (activePan.exactTouchScroll) {
      if (e.type === 'pointerup') {
        // Pointerup can carry a newer position than the last pointermove.
        const dx = activePan.lastX - e.clientX;
        const dy = activePan.lastY - e.clientY;
        if (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01) {
          accumulatePointerPanDelta(activePan.pending, dx, dy);
          activePan.lastX = e.clientX;
          activePan.lastY = e.clientY;
        }
        if ((Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01) && !activePan.motionHeld) {
          activePan.motionHeld = true;
          onScrollMotionStateChangeRef.current?.('drag');
        }
      }
      // Flush the queued 1:1 movement before estimating release velocity.
      flushPendingTouchPan(
        activePan, e.currentTarget, panBounds.current, horizontalPanLockedRef?.current === true, releaseNow,
      );
    }
    pan.current = null;
    panSurface.current = null;
    const shouldFling = e.type === 'pointerup'
      && shouldUsePointerMomentum(activePan.pointerType, windowsDesktopInput);
    if (shouldFling) {
      const sampled = pointerPanVelocityFromSamples(activePan.samples, releaseNow);
      const releaseVelocity = dampPointerPanVelocity(
        sampled?.velocityX ?? activePan.velocityX,
        sampled?.velocityY ?? activePan.velocityY,
        releaseNow - activePan.lastAt,
        activePan.exactTouchScroll ? ANDROID_TOUCH_FLING_DECAY_MS : undefined,
      );
      const flingStarted = startMomentumPan(
        e.currentTarget, releaseVelocity.velocityX, releaseVelocity.velocityY, activePan.snapType,
        activePan.exactTouchScroll,
      );
      if (!flingStarted && activePan.motionHeld) {
        onScrollMotionStateChangeRef.current?.(null);
      }
    } else if (activePan.snapType !== null) {
      e.currentTarget.style.scrollSnapType = activePan.snapType;
    }
    if (!shouldFling && activePan.motionHeld) {
      onScrollMotionStateChangeRef.current?.(null);
    }
    panCaptureTarget.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    } catch { /* Pointer capture may already have been released by the browser. */ }
  };
  useEffect(() => () => {
    cancelMomentumPan();
    clearActivePan();
  }, [cancelMomentumPan, clearActivePan]);
  return {
    mode, changeMode, scrollAxis, setScrollAxis, resetWindowsInput,
    androidFingerWritingEnabled: androidAutoRouting && androidInputPreferences.fingerWritingEnabled,
    androidFingerOnlyEnabled: androidAutoRouting && androidInputPreferences.fingerOnlyEnabled,
    toggleAndroidFingerWriting, cycleAndroidInputMode,
    pointerHandlers: {
    onPointerDownCapture, onPointerMoveCapture,
    onPointerUpCapture: finishPointer, onPointerCancelCapture: finishPointer,
    onLostPointerCapture: finishPointer,
    },
  };
}
