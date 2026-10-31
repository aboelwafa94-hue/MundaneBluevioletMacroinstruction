import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { readJSON, writeJSON } from '@/lib/settings';

export type InputMode = 'scroll' | 'write';
const KEY = 'aew:input-mode';

/** Manual pointer panning also works when a capacitive stylus identifies as a mouse. */
export function useInputMode() {
  const [mode, setMode] = useState<InputMode>(() => readJSON(KEY, { mode: 'scroll' }).mode === 'write' ? 'write' : 'scroll');
  const pan = useRef<{ id: number; y: number; top: number } | null>(null);
  const pen = useRef<number | null>(null);
  useEffect(() => { writeJSON(KEY, { mode }); }, [mode]);
  const changeMode = useCallback((next: InputMode) => {
    pan.current = null;
    pen.current = null;
    setMode(next);
  }, []);
  const onPointerDownCapture = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest?.('input,textarea,button,select,[contenteditable="true"]')) return;
    if (mode === 'write') {
      // Suppress concurrent fallback contacts only while a real pen is down.
      // This is not hardware palm rejection; fallback touch remains usable alone.
      if (pen.current !== null && e.pointerType !== 'pen') {
        e.preventDefault(); e.stopPropagation(); return;
      }
      if (e.pointerType === 'pen') pen.current = e.pointerId;
      return;
    }
    e.stopPropagation();
    e.preventDefault();
    if (e.button !== 0 || pan.current || (e.pointerType === 'touch' && !e.isPrimary)) return;
    pan.current = { id: e.pointerId, y: e.clientY, top: e.currentTarget.scrollTop };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMoveCapture = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (mode === 'write') {
      if (pen.current !== null && e.pointerType !== 'pen') { e.preventDefault(); e.stopPropagation(); }
      return;
    }
    e.stopPropagation();
    const drag = pan.current;
    if (!drag || drag.id !== e.pointerId) return;
    e.preventDefault();
    e.currentTarget.scrollTop = drag.top + drag.y - e.clientY;
  };
  const finishPointer = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (pen.current === e.pointerId) pen.current = null;
    if (pan.current?.id !== e.pointerId) return;
    pan.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };
  return { mode, changeMode, pointerHandlers: {
    onPointerDownCapture, onPointerMoveCapture,
    onPointerUpCapture: finishPointer, onPointerCancelCapture: finishPointer,
    onLostPointerCapture: finishPointer,
  } };
}
