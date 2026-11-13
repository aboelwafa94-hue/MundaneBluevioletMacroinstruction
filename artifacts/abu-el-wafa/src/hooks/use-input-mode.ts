import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from 'react';
import { readJSON, writeJSON } from '@/lib/settings';
import { DEFAULT_SCROLL_SETTINGS, gestureBoost, gestureBurst, scrollGain, type ScrollSettings } from '@/lib/scroll-settings';
import {
  resolvePointerInteractionMode, shouldAllowPointerPanning, shouldBlockTouchDuringStylusContact,
} from '@/lib/input-adapters';
import {
  ANDROID_INPUT_PREFERENCES_EVENT, DEFAULT_ANDROID_INPUT_PREFERENCES,
  normalizeAndroidInputPreferences, readAndroidInputPreferences, shouldRecognizeAndroidPenDoubleTap,
  replayBufferedAndroidPenMoves, shouldStartAndroidPenStroke, writeAndroidInputPreferences,
  ANDROID_MULTI_TOUCH_TAP_MOVE_TOLERANCE_PX,
  getAndroidMultiTouchGestureAction, shouldJoinAndroidTwoFingerTapSequence,
  shouldRecognizeAndroidMultiTouchTap,
  type AndroidInputPreferences, type AndroidMultiTouchTapSample,
  type AndroidPenTapSample, type AndroidTwoFingerTapSequence,
} from '@/lib/android-input-preferences';
import {
  canStartTactGesture,
  DEFAULT_TACT_INPUT_SHORTCUTS,
  shouldRecognizeDoubleClick,
  shouldRecognizeLongPress,
  type GestureTap,
  type TactGestureAction,
  type TactInputShortcutSettings,
} from '@/lib/tact-input-shortcuts';

export type InputMode = 'scroll' | 'write';
const KEY = 'aew:input-mode';
const AXIS_KEY = 'aew:scroll-axis';
export type ScrollAxis = 'vertical' | 'horizontal';
type TouchPoint = { x: number; y: number; target: EventTarget | null };
type AndroidMultiTouchContact = { startX: number; startY: number; x: number; y: number; startedAt: number; endedAt: number | null };
type AndroidMultiTouchCandidate = {
  contacts: Map<number, AndroidMultiTouchContact>;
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

let axisSnapshot: ScrollAxis | null = null;
const axisSubscribers = new Set<() => void>();
const replayedAndroidPenEvents = new WeakSet<Event>();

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
  onPinchZoom?: (factor: number) => void,
  scrollSettings: ScrollSettings = DEFAULT_SCROLL_SETTINGS,
  dragResistance = 0,
  freeMoving = true,
  tactGestureSettings: TactInputShortcutSettings = DEFAULT_TACT_INPUT_SHORTCUTS,
  onTactGestureAction?: (action: TactGestureAction) => void,
  tactGesturesAvailable = true,
  scrollAxisOverride?: ScrollAxis,
  onScrollAxisOverrideChange?: (axis: ScrollAxis) => void,
  androidAutoRouting = false,
  windowsDesktopInput = false,
) {
  const [mode, setMode] = useState<InputMode>(() => readJSON(KEY, { mode: 'scroll' }).mode === 'write' ? 'write' : 'scroll');
  const [androidInputPreferences, setAndroidInputPreferences] = useState<AndroidInputPreferences>(() => {
    try { return readAndroidInputPreferences(typeof window === 'undefined' ? null : window.localStorage); }
    catch { return DEFAULT_ANDROID_INPUT_PREFERENCES; }
  });
  const androidInputPreferencesRef = useRef(androidInputPreferences);
  androidInputPreferencesRef.current = androidInputPreferences;
  const modeRef = useRef<InputMode>(mode);
  modeRef.current = mode;
  const storedScrollAxis = useSyncExternalStore(subscribeScrollAxis, getScrollAxisSnapshot, () => 'vertical');
  const scrollAxis = scrollAxisOverride ?? storedScrollAxis;
  const pan = useRef<{ id: number; lastX: number; lastY: number; lastAt: number; burst: number } | null>(null);
  const panCaptureTarget = useRef<HTMLDivElement | null>(null);
  const scrollSettingsRef = useRef<ScrollSettings>(scrollSettings);
  scrollSettingsRef.current = scrollSettings;
  const dragResistanceRef = useRef(dragResistance);
  dragResistanceRef.current = Math.max(0, Math.min(80, dragResistance));
  const freeMovingRef = useRef(freeMoving);
  freeMovingRef.current = freeMoving;
  const scrollAxisRef = useRef(scrollAxis);
  scrollAxisRef.current = scrollAxis;
  const pen = useRef<number | null>(null);
  const touches = useRef(new Map<number, TouchPoint>());
  const blockedTouches = useRef(new Set<number>());
  const androidMultiTouchCandidate = useRef<AndroidMultiTouchCandidate | null>(null);
  const androidTwoFingerTapSequence = useRef<AndroidTwoFingerTapSequence | null>(null);
  const androidMultiTouchTimer = useRef<number | null>(null);
  const androidPenTapCandidate = useRef<AndroidPenPointerCandidate | null>(null);
  const androidPendingPenTap = useRef<AndroidPendingPenTap | null>(null);
  const pinchIds = useRef<[number, number] | null>(null);
  const pinchDistance = useRef(0);
  const pinchCenter = useRef<{ x: number; y: number; at: number } | null>(null);
  const preserveCancel = useRef<number | null>(null);
  const zoomCallback = useRef(onPinchZoom);
  zoomCallback.current = onPinchZoom;
  const pendingZoom = useRef(1);
  const zoomTimer = useRef<number | null>(null);
  const lastZoomAt = useRef(0);
  const gestureCandidate = useRef<{
    id: number;
    pointerType: 'mouse' | 'pen';
    x: number;
    y: number;
    lastX: number;
    lastY: number;
    startedAt: number;
    timer: number | null;
    fired: boolean;
  } | null>(null);
  const previousTap = useRef<GestureTap | null>(null);
  const gestureSettingsRef = useRef(tactGestureSettings);
  gestureSettingsRef.current = tactGestureSettings;
  const gestureActionRef = useRef(onTactGestureAction);
  gestureActionRef.current = onTactGestureAction;
  const gestureAvailableRef = useRef(tactGesturesAvailable);
  gestureAvailableRef.current = tactGesturesAvailable;

  const clearGestureState = useCallback((clearPreviousTap = true) => {
    const candidate = gestureCandidate.current;
    if (candidate?.timer != null) window.clearTimeout(candidate.timer);
    gestureCandidate.current = null;
    if (clearPreviousTap) previousTap.current = null;
  }, []);
  const releasePanCapture = useCallback(() => {
    const activePan = pan.current;
    const target = panCaptureTarget.current;
    pan.current = null;
    panCaptureTarget.current = null;
    if (!activePan || !target) return;
    try {
      if (target.hasPointerCapture(activePan.id)) target.releasePointerCapture(activePan.id);
    } catch { /* The browser may already have released the capture. */ }
  }, []);
  const flushPendingAndroidPenTap = useCallback(() => {
    const pending = androidPendingPenTap.current;
    if (!pending) return;
    if (pending.timer != null) window.clearTimeout(pending.timer);
    androidPendingPenTap.current = null;
    dispatchAndroidPenReplay(pending.target, 'pointerdown', pending.down);
    dispatchAndroidPenReplay(pending.target, 'pointerup', pending.up);
  }, []);
  useEffect(() => {
    const refresh = () => {
      try {
        setAndroidInputPreferences(readAndroidInputPreferences(window.localStorage));
      } catch {
        setAndroidInputPreferences(DEFAULT_ANDROID_INPUT_PREFERENCES);
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === 'aew:android-input-preferences:v1') refresh();
    };
    window.addEventListener(ANDROID_INPUT_PREFERENCES_EVENT, refresh);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(ANDROID_INPUT_PREFERENCES_EVENT, refresh);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const flushPinchZoom = useCallback(() => {
    if (zoomTimer.current != null) window.clearTimeout(zoomTimer.current);
    zoomTimer.current = null;
    const factor = pendingZoom.current;
    pendingZoom.current = 1;
    if (factor !== 1) {
      lastZoomAt.current = performance.now();
      zoomCallback.current?.(factor);
    }
  }, []);
  const resetWindowsInput = useCallback(() => {
    releasePanCapture();
    clearGestureState();
    pen.current = null;
    touches.current.clear();
    blockedTouches.current.clear();
    pinchIds.current = null;
    pinchDistance.current = 0;
    flushPinchZoom();
    window.dispatchEvent(new Event('aew:windows-input-reset'));
  }, [clearGestureState, flushPinchZoom, releasePanCapture]);
  const queuePinchZoom = useCallback((factor: number) => {
    if (!Number.isFinite(factor) || factor <= 0) return;
    pendingZoom.current *= factor;
    if (zoomTimer.current != null) return;
    const delay = Math.max(0, 34 - (performance.now() - lastZoomAt.current));
    zoomTimer.current = window.setTimeout(flushPinchZoom, delay);
  }, [flushPinchZoom]);
  useEffect(() => () => {
    if (zoomTimer.current != null) window.clearTimeout(zoomTimer.current);
    if (androidMultiTouchTimer.current != null) window.clearTimeout(androidMultiTouchTimer.current);
    androidMultiTouchTimer.current = null;
    clearGestureState();
    flushPendingAndroidPenTap();
    const activePenTap = androidPenTapCandidate.current;
    if (activePenTap?.forwarding) {
      dispatchAndroidPenReplay(activePenTap.target, 'pointercancel', activePenTap.down);
    }
    androidPenTapCandidate.current = null;
  }, [clearGestureState, flushPendingAndroidPenTap]);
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
    if (androidInputPreferencesRef.current.fingerWritingEnabled === enabled) return;
    const next = normalizeAndroidInputPreferences({
      ...androidInputPreferencesRef.current,
      fingerWritingEnabled: enabled,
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
  const setScrollAxis = useCallback((next: ScrollAxis) => {
    if (windowsDesktopInput) releasePanCapture();
    else pan.current = null;
    const normalized = normalizeAxis(next);
    if (scrollAxisOverride !== undefined) {
      if (normalized !== scrollAxisOverride) onScrollAxisOverrideChange?.(normalized);
      return;
    }
    if (normalized === getScrollAxisSnapshot()) return;
    axisSnapshot = normalized;
    writeJSON(AXIS_KEY, { axis: normalized });
    axisSubscribers.forEach((subscriber) => subscriber());
  }, [onScrollAxisOverrideChange, releasePanCapture, scrollAxisOverride, windowsDesktopInput]);
  useEffect(() => {
    if (windowsDesktopInput) releasePanCapture();
    else pan.current = null;
  }, [releasePanCapture, scrollAxis, windowsDesktopInput]);
  const changeMode = useCallback((next: InputMode) => {
    clearGestureState();
    if (windowsDesktopInput) releasePanCapture();
    else pan.current = null;
    if (!androidAutoRouting) {
      pen.current = null;
      touches.current.clear();
      blockedTouches.current.clear();
      pinchIds.current = null;
      pinchDistance.current = 0;
      pinchCenter.current = null;
    }
    flushPinchZoom();
    setMode(next);
  }, [androidAutoRouting, clearGestureState, flushPinchZoom, releasePanCapture, windowsDesktopInput]);
  const clearAndroidMultiTouchTimer = useCallback(() => {
    if (androidMultiTouchTimer.current != null) window.clearTimeout(androidMultiTouchTimer.current);
    androidMultiTouchTimer.current = null;
  }, []);
  const clearAndroidMultiTouchSequence = useCallback(() => {
    clearAndroidMultiTouchTimer();
    androidTwoFingerTapSequence.current = null;
  }, [clearAndroidMultiTouchTimer]);
  const firePendingAndroidDoubleTap = useCallback(() => {
    const sequence = androidTwoFingerTapSequence.current;
    clearAndroidMultiTouchSequence();
    if (sequence?.taps !== 2) return;
    const action = getAndroidMultiTouchGestureAction(
      androidInputPreferencesRef.current.multiTouchGestures,
      2,
      2,
    );
    if (action) gestureActionRef.current?.(action);
  }, [clearAndroidMultiTouchSequence]);
  const scheduleAndroidMultiTouchSequenceExpiry = useCallback((sequence: AndroidTwoFingerTapSequence) => {
    clearAndroidMultiTouchTimer();
    const windowMs = androidInputPreferencesRef.current.multiTouchGestures.tapIntervalMs;
    const wait = Math.max(0, sequence.endedAt + windowMs - performance.now());
    androidMultiTouchTimer.current = window.setTimeout(() => {
      if (androidTwoFingerTapSequence.current !== sequence) return;
      if (sequence.taps === 2) firePendingAndroidDoubleTap();
      else clearAndroidMultiTouchSequence();
    }, wait);
  }, [clearAndroidMultiTouchSequence, clearAndroidMultiTouchTimer, firePendingAndroidDoubleTap]);
  const beginAndroidMultiTouchContact = useCallback((
    pointerId: number,
    x: number,
    y: number,
    activeTouchCount: number,
  ) => {
    if (!androidAutoRouting) return;
    const startedAt = performance.now();
    let candidate = androidMultiTouchCandidate.current;
    if (!candidate) {
      const sequence = androidTwoFingerTapSequence.current;
      if (sequence) {
        const elapsed = startedAt - sequence.endedAt;
        const interval = androidInputPreferencesRef.current.multiTouchGestures.tapIntervalMs;
        if (elapsed > interval) {
          if (sequence.taps === 2) firePendingAndroidDoubleTap();
          else clearAndroidMultiTouchSequence();
        } else {
          // Give a possible third two-finger tap time to complete before
          // deciding whether the preceding pair was only a double tap.
          clearAndroidMultiTouchTimer();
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
      androidMultiTouchCandidate.current = candidate;
    }
    const contact: AndroidMultiTouchContact = {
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
  }, [androidAutoRouting, clearAndroidMultiTouchSequence, clearAndroidMultiTouchTimer, firePendingAndroidDoubleTap]);
  const updateAndroidMultiTouchContact = useCallback((pointerId: number, x: number, y: number, endedAt?: number) => {
    const candidate = androidMultiTouchCandidate.current;
    const contact = candidate?.contacts.get(pointerId);
    if (!candidate || !contact) return;
    contact.x = x;
    contact.y = y;
    if (endedAt !== undefined) contact.endedAt = endedAt;
    if (Math.hypot(x - contact.startX, y - contact.startY) > ANDROID_MULTI_TOUCH_TAP_MOVE_TOLERANCE_PX) candidate.moved = true;
  }, []);
  const finishAndroidMultiTouchCandidate = useCallback(() => {
    const candidate = androidMultiTouchCandidate.current;
    androidMultiTouchCandidate.current = null;
    if (!candidate) return;
    const priorSequence = androidTwoFingerTapSequence.current;
    const finishPendingDoubleIfNeeded = () => {
      if (priorSequence?.taps === 2 && androidTwoFingerTapSequence.current === priorSequence) {
        firePendingAndroidDoubleTap();
      } else {
        clearAndroidMultiTouchSequence();
      }
    };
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
    if (!shouldRecognizeAndroidMultiTouchTap(sample)) {
      finishPendingDoubleIfNeeded();
      return;
    }
    const settings = androidInputPreferencesRef.current.multiTouchGestures;
    if (sample.fingerCount === 3) {
      if (priorSequence?.taps === 2) firePendingAndroidDoubleTap();
      else clearAndroidMultiTouchSequence();
      const action = getAndroidMultiTouchGestureAction(settings, 3, 1);
      if (action) gestureActionRef.current?.(action);
      return;
    }
    const sequence = androidTwoFingerTapSequence.current;
    if (sequence && shouldJoinAndroidTwoFingerTapSequence(sequence, sample, settings.tapIntervalMs)) {
      clearAndroidMultiTouchTimer();
      if (sequence.taps === 1) {
        const next: AndroidTwoFingerTapSequence = {
          taps: 2, x: sample.x, y: sample.y, endedAt: sample.endedAt,
        };
        const tripleTapAction = getAndroidMultiTouchGestureAction(settings, 2, 3);
        if (!tripleTapAction) {
          const doubleTapAction = getAndroidMultiTouchGestureAction(settings, 2, 2);
          androidTwoFingerTapSequence.current = null;
          if (doubleTapAction) gestureActionRef.current?.(doubleTapAction);
        } else {
          androidTwoFingerTapSequence.current = next;
          scheduleAndroidMultiTouchSequenceExpiry(next);
        }
      } else {
        const action = getAndroidMultiTouchGestureAction(settings, 2, 3);
        clearAndroidMultiTouchSequence();
        if (action) gestureActionRef.current?.(action);
      }
      return;
    }
    if (sequence?.taps === 2) firePendingAndroidDoubleTap();
    else clearAndroidMultiTouchSequence();
    const firstTap: AndroidTwoFingerTapSequence = {
      taps: 1, x: sample.x, y: sample.y, endedAt: sample.endedAt,
    };
    if (getAndroidMultiTouchGestureAction(settings, 2, 2)
      || getAndroidMultiTouchGestureAction(settings, 2, 3)) {
      androidTwoFingerTapSequence.current = firstTap;
      scheduleAndroidMultiTouchSequenceExpiry(firstTap);
    }
  }, [
    clearAndroidMultiTouchSequence, clearAndroidMultiTouchTimer, firePendingAndroidDoubleTap,
    scheduleAndroidMultiTouchSequenceExpiry,
  ]);
  const resetAndroidMultiTouchGestures = useCallback(() => {
    androidMultiTouchCandidate.current = null;
    clearAndroidMultiTouchSequence();
  }, [clearAndroidMultiTouchSequence]);
  const cancelConcurrentTouches = () => {
    resetAndroidMultiTouchGestures();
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
    pan.current = null;
    pinchIds.current = null;
    pinchDistance.current = 0;
    pinchCenter.current = null;
    flushPinchZoom();
  };
  const beginAndroidPenTap = (e: ReactPointerEvent<HTMLDivElement>) => {
    const preferences = androidInputPreferencesRef.current;
    if (!androidAutoRouting || e.pointerType !== 'pen' || e.button !== 0
      || !preferences.penDoubleTap.enabled || !gestureAvailableRef.current
      || typeof PointerEvent !== 'function') return false;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      return false;
    }
    const startedAt = performance.now();
    const previous = androidPendingPenTap.current;
    let matchesPrevious = false;
    if (previous) {
      matchesPrevious = startedAt - previous.sample.endedAt <= preferences.penDoubleTap.windowMs
        && Math.hypot(e.clientX - previous.sample.x, e.clientY - previous.sample.y) <= 24;
      if (matchesPrevious) {
        if (previous.timer != null) window.clearTimeout(previous.timer);
        previous.timer = null;
      } else {
        flushPendingAndroidPenTap();
      }
    }
    clearGestureState();
    androidPenTapCandidate.current = {
      pointerId: e.pointerId,
      target: e.target,
      down: pointerSnapshot(e.nativeEvent),
      bufferedMoves: [],
      startedAt,
      matchesPrevious,
      forwarding: false,
    };
    pen.current = e.pointerId;
    cancelConcurrentTouches();
    e.preventDefault();
    e.stopPropagation();
    return true;
  };
  const onPointerDownCapture = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (replayedAndroidPenEvents.has(e.nativeEvent)) return;
    if ((e.target as HTMLElement).closest?.('input,textarea,button,select,[contenteditable="true"]')) return;
    if (gestureCandidate.current && gestureCandidate.current.id !== e.pointerId) clearGestureState();
    const pointerMode = resolvePointerInteractionMode(
      modeRef.current, e.pointerType, androidAutoRouting, androidInputPreferencesRef.current.fingerWritingEnabled,
    );
    if (e.pointerType === 'touch') {
      if (androidAutoRouting) flushPendingAndroidPenTap();
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY, target: e.target });
      if (blockedTouches.current.size || shouldBlockTouchDuringStylusContact(e.pointerType, pen.current !== null, androidAutoRouting)) {
        if (androidAutoRouting) resetAndroidMultiTouchGestures();
        blockedTouches.current.add(e.pointerId);
        pan.current = null;
        e.preventDefault();
        e.stopPropagation();
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Synthetic or already-captured pointer. */ }
        return;
      }
      beginAndroidMultiTouchContact(e.pointerId, e.clientX, e.clientY, touches.current.size);
      if (touches.current.size >= 2) {
        const pair = [...touches.current.entries()].slice(-2);
        const [firstId, first] = pair[0];
        const [secondId, second] = pair[1];
        pinchIds.current = [firstId, secondId];
        blockedTouches.current.add(firstId);
        blockedTouches.current.add(secondId);
        pinchDistance.current = Math.max(1, Math.hypot(second.x - first.x, second.y - first.y));
        pinchCenter.current = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2, at: performance.now() };
        pan.current = null;
        e.preventDefault();
        e.stopPropagation();
        if (pointerMode === 'write' && first.target instanceof Element) {
          preserveCancel.current = firstId;
          try {
            first.target.dispatchEvent(new PointerEvent('pointercancel', {
              bubbles: true, pointerId: firstId, pointerType: 'touch', isPrimary: true,
            }));
          } finally {
            preserveCancel.current = null;
          }
        }
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Synthetic or already-captured pointer. */ }
        return;
      }
    }
    if (beginAndroidPenTap(e)) return;
    if (pointerMode === 'write') {
      clearGestureState();
      // Suppress concurrent fallback contacts only while a real pen is down.
      // This is not hardware palm rejection; fallback touch remains usable alone.
      if (pen.current !== null && e.pointerType !== 'pen') {
        e.preventDefault(); e.stopPropagation(); return;
      }
      if (e.pointerType === 'pen') {
        pen.current = e.pointerId;
        if (androidAutoRouting) {
          cancelConcurrentTouches();
        }
      }
      return;
    }
    const primaryButton = e.button === 0 && e.isPrimary;
    const supportsGesture = gestureAvailableRef.current
      && !pan.current
      && canStartTactGesture(pointerMode, e.pointerType, primaryButton, gestureSettingsRef.current);
    if (supportsGesture && (e.pointerType === 'pen' || e.pointerType === 'mouse')) {
      clearGestureState(false);
      const startedAt = performance.now();
      const settings = gestureSettingsRef.current;
      const candidate = {
        id: e.pointerId,
        pointerType: e.pointerType,
        x: e.clientX,
        y: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        startedAt,
        timer: null as number | null,
        fired: false,
      };
      gestureCandidate.current = candidate;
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
          // Cancel panning before dispatching a hold action. Gestures are
          // intentionally disabled in WRITE mode so a stroke cannot switch tools.
          if (pan.current?.id === active.id) pan.current = null;
          gestureActionRef.current?.(gestureSettingsRef.current.longPress.action);
        }, settings.longPressMs);
      }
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
    if (e.button !== 0 || pan.current || (e.pointerType === 'touch' && !e.isPrimary)) return;
    pan.current = { id: e.pointerId, lastX: e.clientX, lastY: e.clientY, lastAt: performance.now(), burst: 0 };
    if (windowsDesktopInput) panCaptureTarget.current = e.currentTarget;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Synthetic or already-captured pointer. */ }
  };
  const onPointerMoveCapture = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (replayedAndroidPenEvents.has(e.nativeEvent)) return;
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
    if (e.pointerType === 'touch') {
      const point = touches.current.get(e.pointerId);
      if (point) {
        point.x = e.clientX;
        point.y = e.clientY;
        updateAndroidMultiTouchContact(e.pointerId, e.clientX, e.clientY);
      }
      if (blockedTouches.current.has(e.pointerId)) {
        e.preventDefault();
        e.stopPropagation();
        const candidate = androidMultiTouchCandidate.current;
        if (candidate && candidate.fingerCount >= 2 && !candidate.moved) return;
        const ids = pinchIds.current;
        if (ids) {
          const a = touches.current.get(ids[0]), b = touches.current.get(ids[1]);
          if (a && b) {
            const distance = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
            if (pinchDistance.current > 0) queuePinchZoom(distance / pinchDistance.current);
            pinchDistance.current = distance;
            const center = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
            const previousCenter = pinchCenter.current;
            const now = performance.now();
            if (androidAutoRouting && previousCenter) {
              const dx = previousCenter.x - center.x;
              const dy = previousCenter.y - center.y;
              const elapsed = now - previousCenter.at;
              const settings = scrollSettingsRef.current;
              const gain = scrollGain(settings) * (1 - dragResistanceRef.current / 100);
              if (scrollAxisRef.current === 'horizontal') {
                e.currentTarget.scrollLeft += dx * gain * gestureBoost(dx, elapsed, settings.acceleration);
              } else {
                e.currentTarget.scrollTop += dy * gain * gestureBoost(dy, elapsed, settings.acceleration);
              }
            }
            pinchCenter.current = { ...center, at: now };
          }
        }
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
    const elapsed = now - drag.lastAt;
    const settings = scrollSettingsRef.current;
    const gain = scrollGain(settings);
    drag.burst = gestureBurst(drag.burst, Math.hypot(dx, dy), elapsed);
    const resistanceGain = 1 - dragResistanceRef.current / 100;
    if (scrollAxisRef.current === 'horizontal') {
      e.currentTarget.scrollLeft += dx * gain * resistanceGain * gestureBoost(dx, elapsed, settings.acceleration, drag.burst);
    } else {
      e.currentTarget.scrollTop += dy * gain * resistanceGain * gestureBoost(dy, elapsed, settings.acceleration, drag.burst);
    }
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    drag.lastAt = now;
  };
  const finishPointer = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (replayedAndroidPenEvents.has(e.nativeEvent)) return;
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
        if (androidPenTap.matchesPrevious && previous && shouldRecognizeAndroidPenDoubleTap(
          preferences.enabled,
          preferences.windowMs,
          previous.sample,
          currentTap,
        )) {
          if (previous.timer != null) window.clearTimeout(previous.timer);
          androidPendingPenTap.current = null;
          gestureActionRef.current?.(preferences.action);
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
      if (pen.current === e.pointerId) pen.current = null;
      return;
    }
    const candidate = gestureCandidate.current;
    if (candidate?.id === e.pointerId) {
      if (candidate.timer != null) window.clearTimeout(candidate.timer);
      gestureCandidate.current = null;
      if (candidate.fired || e.type === 'pointercancel' || e.type === 'lostpointercapture') {
        previousTap.current = null;
      } else {
        const endedAt = performance.now();
        const currentTap: GestureTap = {
          pointerType: candidate.pointerType,
          x: e.clientX,
          y: e.clientY,
          startedAt: candidate.startedAt,
          endedAt,
        };
        const settings = gestureSettingsRef.current;
        if (shouldRecognizeDoubleClick(settings, modeRef.current, previousTap.current, currentTap)) {
          previousTap.current = null;
          gestureActionRef.current?.(settings.doubleClick.action);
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
        updateAndroidMultiTouchContact(e.pointerId, e.clientX, e.clientY, performance.now());
        if (e.type === 'pointercancel' || e.type === 'lostpointercapture') {
          const candidate = androidMultiTouchCandidate.current;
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
        flushPinchZoom();
      }
      if (!isSyntheticCancel && androidAutoRouting && touches.current.size === 0) {
        finishAndroidMultiTouchCandidate();
      }
    }
    if (pen.current === e.pointerId) pen.current = null;
    if (pan.current?.id !== e.pointerId) return;
    pan.current = null;
    panCaptureTarget.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    } catch { /* Pointer capture may already have been released by the browser. */ }
  };
  return {
    mode, changeMode, scrollAxis, setScrollAxis, resetWindowsInput,
    androidFingerWritingEnabled: androidAutoRouting && androidInputPreferences.fingerWritingEnabled,
    toggleAndroidFingerWriting,
    pointerHandlers: {
    onPointerDownCapture, onPointerMoveCapture,
    onPointerUpCapture: finishPointer, onPointerCancelCapture: finishPointer,
    onLostPointerCapture: finishPointer,
    },
  };
}
