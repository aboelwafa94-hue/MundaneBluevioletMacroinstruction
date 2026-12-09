import { useEffect, useRef } from 'react';
import { canvasSourceRect, lensCenter, useMagnifier } from '@/lib/magnifier';

/** Display-only magnifier lens (v1). Follows the pointer; pointer-events none; draws page canvases at zoom. */
export function MagnifierLens() {
  const [settings] = useMagnifier();
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!settings.enabled) return;
    const host = hostRef.current;
    const lens = canvasRef.current;
    if (!host || !lens) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    lens.width = Math.round(settings.size * dpr);
    lens.height = Math.round(settings.size * dpr);
    const ctx = lens.getContext('2d');
    if (!ctx) return;
    let frame = 0;
    let hideTimer = 0;
    let last: { x: number; y: number } | null = null;
    const draw = () => {
      frame = 0;
      if (!last) return;
      const center = lensCenter(last, settings.size, { width: window.innerWidth, height: window.innerHeight });
      host.style.transform = `translate(${center.x - settings.size / 2}px, ${center.y - settings.size / 2}px)`;
      host.style.opacity = '1';
      const srcSize = settings.size / settings.zoom;
      const source = { left: last.x - srcSize / 2, top: last.y - srcSize / 2, size: srcSize };
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, lens.width, lens.height);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, lens.width, lens.height);
      const k = lens.width / srcSize;
      document.querySelectorAll<HTMLCanvasElement>('[data-testid^="page-slot-"] canvas, [data-testid^="canvas-pdf-page-"]').forEach((canvas) => {
        if (canvas === lens || canvas.width === 0 || canvas.height === 0) return;
        const rect = canvas.getBoundingClientRect();
        const part = canvasSourceRect(rect, canvas, source);
        if (!part) return;
        try { ctx.drawImage(canvas, part.sx, part.sy, part.sw, part.sh, part.dx * k, part.dy * k, part.dw * k, part.dh * k); } catch { /* tainted or detached canvas: skip */ }
      });
    };
    const onMove = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest('[data-magnifier-ignore]')) return;
      last = { x: event.clientX, y: event.clientY };
      if (!frame) frame = requestAnimationFrame(draw);
      window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(() => { host.style.opacity = '0'; }, 1800);
    };
    document.addEventListener('pointermove', onMove, { capture: true, passive: true });
    document.addEventListener('pointerdown', onMove, { capture: true, passive: true });
    return () => {
      document.removeEventListener('pointermove', onMove, { capture: true });
      document.removeEventListener('pointerdown', onMove, { capture: true });
      if (frame) cancelAnimationFrame(frame);
      window.clearTimeout(hideTimer);
    };
  }, [settings.enabled, settings.size, settings.zoom]);

  if (!settings.enabled) return null;
  return (
    <div ref={hostRef} data-testid="magnifier-lens" data-magnifier-ignore aria-hidden="true"
      className="pointer-events-none fixed left-0 top-0 z-[80] overflow-hidden rounded-full border-2 border-white shadow-xl ring-1 ring-black/40 transition-opacity duration-150"
      style={{ width: settings.size, height: settings.size, opacity: 0, willChange: 'transform' }}>
      <canvas ref={canvasRef} style={{ width: '100%', height: '100%' }} />
    </div>
  );
}
