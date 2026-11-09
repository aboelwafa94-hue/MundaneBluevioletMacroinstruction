import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from 'react';
import { readJSON, writeJSON } from '@/lib/settings';
import { DEFAULT_SCROLL_SETTINGS, gestureBoost, gestureBurst, scrollGain, type ScrollSettings } from '@/lib/scroll-settings';
import { resolvePointerInteractionMode, shouldBlockTouchDuringStylusContact } from '@/lib/input-adapters';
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

let axisSnapshot: ScrollAxis | null = null;
const axisSubscribers = new Set<() => void>();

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
) {
  const [mode, setMode] = useState<InputMode>(() => readJSON(KEY, { mode: 'scroll' }).mode === 'write' ? 'write' : 'scroll');
  const modeRef = useRef<InputMode>(mode);
  modeRef.current = mode;
  const storedScrollAxis = useSyncExternalStore(subscribeScrollAxis, getScrollAxisSnapshot, () => 'vertical');
  const scrollAxis = scrollAxisOverride ?? storedScrollAxis;
  const pan = useRef<{ id: number; lastX: number; lastY: number; lastAt: number; burst: number } | null>(null);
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
  const pinchIds = useRef<[number, number] | null>(null);
  const pinchDistance = useRef(0);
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
  const queuePinchZoom = useCallback((factor: number) => {
    if (!Number.isFinite(factor) || factor <= 0) return;
    pendingZoom.current *= factor;
    if (zoomTimer.current != null) return;
    const delay = Math.max(0, 34 - (performance.now() - lastZoomAt.current));
    zoomTimer.current = window.setTimeout(flushPinchZoom, delay);
  }, [flushPinchZoom]);
  useEffect(() => () => {
    if (zoomTimer.current != null) window.clearTimeout(zoomTimer.current);
    clearGestureState();
  }, [clearGestureState]);
  useEffect(() => {
    clearGestureState();
  }, [mode, tactGestureSettings, tactGesturesAvailable, clearGestureState]);

  useEffect(() => { writeJSON(KEY, { mode }); }, [mode]);
  const setScrollAxis = useCallback((next: ScrollAxis) => {
    pan.current = null;
    const normalized = normalizeAxis(next);
    if (scrollAxisOverride !== undefined) {
      if (normalized !== scrollAxisOverride) onScrollAxisOverrideChange?.(normalized);
      return;
    }
    if (normalized === getScrollAxisSnapshot()) return;
    axisSnapshot = normalized;
    writeJSON(AXIS_KEY, { axis: normalized });
    axisSubscribers.forEach((subscriber) => subscriber());
  }, [scrollAxisOverride, onScrollAxisOverrideChange]);
  useEffect(() => { pan.current = null; }, [scrollAxis]);
  const changeMode = useCallback((next: InputMode) => {
    clearGestureState();
    pan.current = null;
    if (!androidAutoRouting) {
      pen.current = null;
      touches.current.clear();
      blockedTouches.current.clear();
      pinchIds.current = null;
      pinchDistance.current = 0;
    }
    flushPinchZoom();
    setMode(next);
  }, [androidAutoRouting, clearGestureState, flushPinchZoom]);
  const onPointerDownCapture = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest?.('input,textarea,button,select,[contenteditable="true"]')) return;
    if (gestureCandidate.current && gestureCandidate.current.id !== e.pointerId) clearGestureState();
    const pointerMode = resolvePointerInteractionMode(modeRef.current, e.pointerType, androidAutoRouting);
    if (e.pointerType === 'touch') {
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY, target: e.target });
      if (blockedTouches.current.size || shouldBlockTouchDuringStylusContact(e.pointerType, pen.current !== null, androidAutoRouting)) {
        blockedTouches.current.add(e.pointerId);
        pan.current = null;
        e.preventDefault();
        e.stopPropagation();
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Synthetic or already-captured pointer. */ }
        return;
      }
      if (touches.current.size >= 2) {
        const pair = [...touches.current.entries()].slice(-2);
        const [firstId, first] = pair[0];
        const [secondId, second] = pair[1];
        pinchIds.current = [firstId, secondId];
        blockedTouches.current.add(firstId);
        blockedTouches.current.add(secondId);
        pinchDistance.current = Math.max(1, Math.hypot(second.x - first.x, second.y - first.y));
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
          for (const touchId of touches.current.keys()) blockedTouches.current.add(touchId);
          pan.current = null;
          pinchIds.current = null;
          pinchDistance.current = 0;
          flushPinchZoom();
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
    if (!freeMovingRef.current) {
      if (supportsGesture) {
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Some synthetic input cannot be captured. */ }
      }
      return;
    }
    e.stopPropagation();
    e.preventDefault();
    if (e.button !== 0 || pan.current || (e.pointerType === 'touch' && !e.isPrimary)) return;
    pan.current = { id: e.pointerId, lastX: e.clientX, lastY: e.clientY, lastAt: performance.now(), burst: 0 };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Synthetic or already-captured pointer. */ }
  };
  const onPointerMoveCapture = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') {
      const point = touches.current.get(e.pointerId);
      if (point) { point.x = e.clientX; point.y = e.clientY; }
      if (blockedTouches.current.has(e.pointerId)) {
        e.preventDefault();
        e.stopPropagation();
        const ids = pinchIds.current;
        if (ids) {
          const a = touches.current.get(ids[0]), b = touches.current.get(ids[1]);
          if (a && b) {
            const distance = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
            if (pinchDistance.current > 0) queuePinchZoom(distance / pinchDistance.current);
            pinchDistance.current = distance;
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
    const pointerMode = resolvePointerInteractionMode(modeRef.current, e.pointerType, androidAutoRouting);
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
        flushPinchZoom();
      }
    }
    if (pen.current === e.pointerId) pen.current = null;
    if (pan.current?.id !== e.pointerId) return;
    pan.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    } catch { /* Pointer capture may already have been released by the browser. */ }
  };
  return { mode, changeMode, scrollAxis, setScrollAxis, pointerHandlers: {
    onPointerDownCapture, onPointerMoveCapture,
    onPointerUpCapture: finishPointer, onPointerCancelCapture: finishPointer,
    onLostPointerCapture: finishPointer,
  } };
}
