import { useEffect, useRef, type RefObject } from 'react';
import type { PresenterCfg } from '@/lib/remote';

/**
 * Presenter pointer overlay. Position is driven entirely by refs + requestAnimationFrame
 * (no React render per movement). Fixed viewport coordinates, so scroll/resize/fullscreen
 * cannot misalign it. pointer-events: none; it never touches the document or annotations.
 * Shown only while the real pointer is over `surfaceRef` (pages/board), never over controls.
 */
export function PresenterPointer({ surfaceRef, cfg, active }: { surfaceRef: RefObject<HTMLElement | null>; cfg: PresenterCfg; active: boolean }) {
  const elRef = useRef<HTMLDivElement>(null);
  const show = active && cfg.visible;

  useEffect(() => {
    const el = elRef.current;
    if (!show || !el) return;
    let tx = -999, ty = -999, x = -999, y = -999, inside = false, raf = 0, first = true;
    const tick = () => {
      raf = 0;
      if (first) { x = tx; y = ty; first = false; }
      x += (tx - x) * 0.55; y += (ty - y) * 0.55;
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      if (Math.abs(tx - x) > 0.3 || Math.abs(ty - y) > 0.3) raf = requestAnimationFrame(tick);
    };
    const setInside = (v: boolean) => {
      if (v === inside) return;
      inside = v;
      el.style.opacity = v ? '1' : '0';
      if (!v) first = true;
    };
    const onMove = (e: PointerEvent) => {
      const s = surfaceRef.current;
      const t = e.target as Node | null;
      const over = !!s && !!t && s.contains(t);
      setInside(over);
      if (!over) return;
      tx = e.clientX; ty = e.clientY;
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const onLeave = () => setInside(false);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    window.addEventListener('blur', onLeave);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('blur', onLeave);
      el.style.opacity = '0';
    };
  }, [show, surfaceRef]);

  if (!show) return null;
  const s = cfg.size;
  let dot: React.ReactNode;
  if (cfg.style === 'laser') {
    dot = <div style={{ width: s, height: s, marginLeft: -s / 2, marginTop: -s / 2, borderRadius: '50%', background: 'radial-gradient(circle, #fff6f2 0 18%, #ff2a2a 34%, rgba(255,30,30,.55) 58%, rgba(255,30,30,0) 72%)' }} />;
  } else if (cfg.style === 'dot') {
    dot = <div style={{ width: s, height: s, marginLeft: -s / 2, marginTop: -s / 2, borderRadius: '50%', background: cfg.color, boxShadow: '0 0 0 2px rgba(10,16,30,.55)' }} />;
  } else if (cfg.style === 'ring') {
    const r = s * 2;
    dot = <div style={{ width: r, height: r, marginLeft: -r / 2, marginTop: -r / 2, borderRadius: '50%', border: `${Math.max(2, s / 6)}px solid ${cfg.color}`, boxShadow: '0 0 0 1px rgba(10,16,30,.5), inset 0 0 0 1px rgba(10,16,30,.5)' }} />;
  } else {
    const r = s * 7;
    dot = <div style={{ width: r, height: r, marginLeft: -r / 2, marginTop: -r / 2, borderRadius: '50%', boxShadow: `0 0 0 200vmax rgba(8,14,28,.55), inset 0 0 0 2px ${cfg.color}` }} />;
  }
  return (
    <div aria-hidden data-testid="presenter-pointer" data-style={cfg.style} className="fixed inset-0 z-[25] pointer-events-none overflow-hidden">
      <div ref={elRef} className="absolute top-0 left-0 will-change-transform" style={{ opacity: 0, transform: 'translate3d(-999px,-999px,0)' }}>{dot}</div>
    </div>
  );
}
