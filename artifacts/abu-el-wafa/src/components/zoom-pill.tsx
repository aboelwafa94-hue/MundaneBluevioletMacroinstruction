import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { Lock, Unlock } from 'lucide-react';

export const ZOOM_PILL_HIDE_MS = 1000;
// Kept for the session only (not saved to storage): where the user last dropped the pill.
let sessionPillPosition: { x: number; y: number } | null = null;

type Props = {
  label: string;
  locked: boolean;
  onToggleLock: () => void;
  /** Changes whenever the zoom level changes (pinch, double tap, zoom tool, buttons). */
  changeKey: number;
  /** Bumped when a zoom change was attempted while locked, so the pill returns and the lock can be released. */
  pingKey: number;
  lockLabel: string;
  unlockLabel: string;
};

export function ZoomPill({ label, locked, onToggleLock, changeKey, pingKey, lockLabel, unlockLabel }: Props) {
  const [visible, setVisible] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(sessionPillPosition);
  const timer = useRef<number | null>(null);
  const holding = useRef(false);
  const mounted = useRef(false);
  const lastPing = useRef(pingKey);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const arm = useCallback(() => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      if (holding.current) return;
      setVisible(false);
    }, ZOOM_PILL_HIDE_MS);
  }, []);
  const show = useCallback(() => { setVisible(true); arm(); }, [arm]);

  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return; }
    show();
  }, [changeKey, show]);
  useEffect(() => {
    if (pingKey === lastPing.current) return;
    lastPing.current = pingKey;
    show();
  }, [pingKey, show]);
  useEffect(() => () => { if (timer.current !== null) window.clearTimeout(timer.current); }, []);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button > 0) return;
    if ((event.target as Element).closest('button')) return;
    const root = rootRef.current;
    if (!root) return;
    const rect = root.getBoundingClientRect();
    const offX = event.clientX - rect.left;
    const offY = event.clientY - rect.top;
    const startX = event.clientX;
    const startY = event.clientY;
    let moved = false;
    holding.current = true;
    const move = (e: PointerEvent) => {
      if (!moved && Math.hypot(e.clientX - startX, e.clientY - startY) < 4) return;
      moved = true;
      const next = {
        x: Math.max(0, Math.min(window.innerWidth - rect.width, e.clientX - offX)),
        y: Math.max(0, Math.min(window.innerHeight - rect.height, e.clientY - offY)),
      };
      sessionPillPosition = next;
      setPos(next);
    };
    const end = () => {
      holding.current = false;
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', end, true);
      window.removeEventListener('pointercancel', end, true);
      arm();
    };
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', end, true);
    window.addEventListener('pointercancel', end, true);
  };

  if (!visible) return null;
  return (
    <div
      ref={rootRef}
      data-testid="zoom-pill"
      onPointerDown={onPointerDown}
      className="fixed z-[90] flex touch-none select-none items-center gap-1.5 rounded-full bg-black/70 px-3 py-1.5 text-sm text-white shadow-lg backdrop-blur"
      style={pos ? { left: pos.x, top: pos.y } : { left: '50%', top: '50%', transform: 'translate(-50%, -50%)' }}
    >
      <button
        type="button"
        data-testid="zoom-pill-lock"
        aria-pressed={locked}
        aria-label={locked ? unlockLabel : lockLabel}
        title={locked ? unlockLabel : lockLabel}
        onClick={() => { onToggleLock(); show(); }}
        className="grid size-6 place-items-center rounded-full"
      >
        {locked ? <Lock className="size-4" /> : <Unlock className="size-4" />}
      </button>
      <span data-testid="zoom-pill-label" className="font-mono-num tabular-nums">{label}</span>
    </div>
  );
}
