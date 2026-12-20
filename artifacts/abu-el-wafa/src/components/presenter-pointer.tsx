import { useEffect, useRef, useState, type RefObject } from 'react';
import type { PresenterCfg } from '@/lib/remote';
import { shouldSnapPresenterPointer } from '@/lib/presenter-pointer-snap.mjs';
import { appendLaserTrailPoint, laserTrailDurationMs, laserTrailPath } from '@/lib/presenter-laser-trail.mjs';

interface LaserTrail { id: number; d: string; color: string; width: number; durationMs: number }

/**
 * Presenter pointer overlay. Position is driven entirely by refs + requestAnimationFrame
 * (no React render per movement). Fixed viewport coordinates, so scroll/resize/fullscreen
 * cannot misalign it. pointer-events: none; it never touches the document or annotations.
 * Shown only while the real pointer is over `surfaceRef` (pages/board), never over controls.
 */
export function PresenterPointer({
  surfaceRef, cfg, active, pointerTypeFilter,
}: {
  surfaceRef: RefObject<HTMLElement | null>;
  cfg: PresenterCfg;
  active: boolean;
  pointerTypeFilter?: 'pen' | 'touch' | 'none';
}) {
  const elRef = useRef<HTMLDivElement>(null);
  const activePathRef = useRef<SVGPathElement>(null);
  const cfgRef = useRef(cfg);
  const activePointerIdRef = useRef<number | null>(null);
  const pointsRef = useRef<Array<[number, number]>>([]);
  const nextTrailIdRef = useRef(1);
  const trailTimersRef = useRef(new Map<number, number>());
  const [trails, setTrails] = useState<LaserTrail[]>([]);
  const show = active && cfg.visible;
  cfgRef.current = cfg;

  const removeTrail = (id: number) => {
    const timer = trailTimersRef.current.get(id);
    if (timer !== undefined) window.clearTimeout(timer);
    trailTimersRef.current.delete(id);
    setTrails((current) => current.filter((trail) => trail.id !== id));
  };

  useEffect(() => {
    if (show && cfg.style === 'laser-line') return;
    activePointerIdRef.current = null;
    pointsRef.current = [];
    if (activePathRef.current) activePathRef.current.setAttribute('d', '');
    for (const timer of trailTimersRef.current.values()) window.clearTimeout(timer);
    trailTimersRef.current.clear();
    setTrails([]);
  }, [show, cfg.style]);

  useEffect(() => () => {
    for (const timer of trailTimersRef.current.values()) window.clearTimeout(timer);
    trailTimersRef.current.clear();
  }, []);

  useEffect(() => {
    const el = elRef.current;
    if (!show || !el) return;
    let tx = -999, ty = -999, x = -999, y = -999, inside = false, raf = 0, first = true, lastEventAt = 0;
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
    const isOverSurface = (target: EventTarget | null) => {
      const surface = surfaceRef.current;
      return !!surface && target instanceof Node && surface.contains(target);
    };
    const matchesPointerType = (event: PointerEvent) =>
      pointerTypeFilter !== 'none'
      && (!pointerTypeFilter || event.pointerType === pointerTypeFilter)
      && (pointerTypeFilter !== 'touch' || event.isPrimary);
    const updatePosition = (e: PointerEvent, overSurface: boolean) => {
      const isActiveStroke = activePointerIdRef.current === e.pointerId;
      setInside(overSurface || isActiveStroke);
      if (!overSurface && !isActiveStroke) return;
      tx = e.clientX;
      ty = e.clientY;
      // After a pen lift / out-of-range gap, jump straight to the pen tip instead of
      // gliding from the last contact point.
      if (shouldSnapPresenterPointer(lastEventAt, e.timeStamp, e.type)) first = true;
      lastEventAt = e.timeStamp;

      if (isActiveStroke && cfgRef.current.style === 'laser-line') {
        const nextPoints = appendLaserTrailPoint(pointsRef.current, e.clientX, e.clientY);
        if (nextPoints !== pointsRef.current) {
          pointsRef.current = nextPoints;
          activePathRef.current?.setAttribute('d', laserTrailPath(nextPoints));
        }
      }
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const finishStroke = (pointerId?: number) => {
      if (activePointerIdRef.current === null
        || (pointerId !== undefined && activePointerIdRef.current !== pointerId)) return;
      const finishedPointerId = activePointerIdRef.current;
      activePointerIdRef.current = null;
      const currentCfg = cfgRef.current;
      const points = pointsRef.current;
      if (currentCfg.style === 'laser-line' && points.length > 1) {
        const id = nextTrailIdRef.current++;
        const trail: LaserTrail = {
          id,
          d: laserTrailPath(points),
          color: currentCfg.color,
          width: Math.max(2, currentCfg.size / 6),
          durationMs: laserTrailDurationMs(currentCfg.trailDurationSeconds),
        };
        setTrails((current) => [...current.slice(-39), trail]);
        trailTimersRef.current.set(id, window.setTimeout(() => removeTrail(id), trail.durationMs));
      }
      pointsRef.current = [];
      if (activePathRef.current) activePathRef.current.setAttribute('d', '');
      if (finishedPointerId !== null) setInside(isOverSurface(document.elementFromPoint(tx, ty)));
    };
    const onDown = (e: PointerEvent) => {
      if (!matchesPointerType(e)) {
        finishStroke();
        setInside(false);
        return;
      }
      const overSurface = isOverSurface(e.target);
      if (!overSurface) return;
      if (cfgRef.current.style === 'laser-line' && e.button === 0 && e.isPrimary && activePointerIdRef.current === null) {
        activePointerIdRef.current = e.pointerId;
        pointsRef.current = appendLaserTrailPoint([], e.clientX, e.clientY);
        activePathRef.current?.setAttribute('d', laserTrailPath(pointsRef.current));
      }
      updatePosition(e, true);
    };
    const onMove = (e: PointerEvent) => {
      if (!matchesPointerType(e)) {
        setInside(false);
        return;
      }
      updatePosition(e, isOverSurface(e.target));
    };
    const onUp = (e: PointerEvent) => {
      if (matchesPointerType(e)) finishStroke(e.pointerId);
    };
    const onLeave = () => { finishStroke(); setInside(false); };
    window.addEventListener('pointermove', onMove, { passive: true, capture: true });
    window.addEventListener('pointerdown', onDown, { passive: true, capture: true });
    window.addEventListener('pointerup', onUp, { passive: true, capture: true });
    window.addEventListener('pointercancel', onUp, { passive: true, capture: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    window.addEventListener('blur', onLeave);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('pointercancel', onUp, true);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('blur', onLeave);
      el.style.opacity = '0';
    };
  }, [pointerTypeFilter, show, surfaceRef]);

  if (!show) return null;
  const s = cfg.size;
  let dot: React.ReactNode;
  if (cfg.style === 'laser') {
    dot = <div style={{ width: s, height: s, marginLeft: -s / 2, marginTop: -s / 2, borderRadius: '50%', background: cfg.laserDotColor ? `radial-gradient(circle, #fff6f2 0 18%, ${cfg.laserDotColor} 34%, color-mix(in srgb, ${cfg.laserDotColor} 55%, transparent) 58%, transparent 72%)` : 'radial-gradient(circle, #fff6f2 0 18%, #ff2a2a 34%, rgba(255,30,30,.55) 58%, rgba(255,30,30,0) 72%)' }} />;
  } else if (cfg.style === 'laser-line') {
    dot = <div style={{ width: s, height: s, marginLeft: -s / 2, marginTop: -s / 2, borderRadius: '50%', background: `radial-gradient(circle, #fff6f2 0 18%, ${cfg.color} 34%, color-mix(in srgb, ${cfg.color} 55%, transparent) 58%, transparent 72%)` }} />;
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
      {cfg.style === 'laser-line' && (
        <svg aria-hidden className="absolute inset-0 size-full overflow-hidden">
          {trails.map((trail) => (
            <path key={trail.id} data-testid="presenter-laser-trail" d={trail.d} fill="none" stroke={trail.color} strokeWidth={trail.width}
              strokeLinecap="round" strokeLinejoin="round" className="presenter-laser-trail"
              style={{ animationDuration: `${trail.durationMs}ms`, filter: `drop-shadow(0 0 4px ${trail.color})` }}
              onAnimationEnd={() => removeTrail(trail.id)} />
          ))}
          <path ref={activePathRef} d="" fill="none" stroke={cfg.color} strokeWidth={Math.max(2, cfg.size / 6)}
            strokeLinecap="round" strokeLinejoin="round" className="presenter-laser-trail-active" style={{ filter: `drop-shadow(0 0 4px ${cfg.color})` }} />
        </svg>
      )}
      <div ref={elRef} className="absolute top-0 left-0 will-change-transform" style={{ opacity: 0, transform: 'translate3d(-999px,-999px,0)' }}>{dot}</div>
    </div>
  );
}
