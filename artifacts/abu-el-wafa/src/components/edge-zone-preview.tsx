import { useEffect, useRef, useState } from 'react';
import {
  EDGE_ZONE_SIDE_INSET_PX, resolveEdgeZoneFrame, resolveEdgeZonePreviewBox,
  type EdgeZoneFrameRect, type EdgeZoneSettings,
} from '@/lib/edge-zone-settings';

export const EDGE_ZONE_PREVIEW_HIDE_MS = 1600;

/**
 * Live preview of the configured edge-swipe zone. Shows only after settings change,
 * and disappears shortly after the last change. Fixed, pointer-events: none: it never
 * touches the real gesture or the settings controls under it.
 */
export function EdgeZonePreview({ settings, leftActive = true, rightActive = true, sideInsetPx = EDGE_ZONE_SIDE_INSET_PX }: {
  settings: EdgeZoneSettings; leftActive?: boolean; rightActive?: boolean; sideInsetPx?: number;
}) {
  const [visible, setVisible] = useState(false);
  const first = useRef(true);
  const timer = useRef<number | null>(null);
  const key = `${settings.widthPx}|${settings.lengthPct}|${settings.position}|${settings.offsetPct}`;

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setVisible(true);
    if (timer.current != null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setVisible(false), EDGE_ZONE_PREVIEW_HIDE_MS);
  }, [key]);
  useEffect(() => () => { if (timer.current != null) window.clearTimeout(timer.current); }, []);

  if (!visible) return null;
  const box = resolveEdgeZonePreviewBox(settings);
  const strip = (side: 'left' | 'right') => (
    <div key={side} data-testid={`edge-zone-preview-${side}`}
      className={`absolute rounded-sm border-2 border-white bg-[hsl(43_96%_56%/.55)] shadow-[0_0_0_1px_rgba(0,0,0,.55)] ${(side === 'left' ? leftActive : rightActive) ? '' : 'border-dashed opacity-30'}`}
      style={{ [side]: sideInsetPx, width: box.widthPx, height: `${box.heightPct}%`, top: `${box.topPct}%`, transform: 'translateY(-50%)' }} />
  );
  return (
    <div aria-hidden="true" data-testid="edge-zone-preview" className="pointer-events-none fixed inset-0 z-[200]">
      {strip('left')}
      {strip('right')}
      <div className="absolute left-1/2 top-3 -translate-x-1/2 rounded-full bg-black/70 px-3 py-1 font-mono-num text-xs text-white">
        {settings.widthPx}px · {settings.lengthPct}%
      </div>
    </div>
  );
}

const FRAME_MAX_W = 240;
const FRAME_MAX_H = 150;

/**
 * Always-visible framed mini-preview inside the edge-zone card: the real screen's aspect ratio,
 * both swipe strips at their true relative size and position, normal/fullscreen switch.
 * Strips whose drawer action is "none" (or when the drawer is not in edge mode) are dimmed.
 */
export function EdgeZoneMiniPreview({ settings, leftActive, rightActive, sideInsetPx = EDGE_ZONE_SIDE_INSET_PX }: {
  settings: EdgeZoneSettings; leftActive: boolean; rightActive: boolean; sideInsetPx?: number;
}) {
  const [fullscreen, setFullscreen] = useState(false);
  const [screen, setScreen] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useEffect(() => {
    const onResize = () => setScreen({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const ratio = screen.w / Math.max(1, screen.h);
  let frameW = FRAME_MAX_W;
  let frameH = frameW / ratio;
  if (frameH > FRAME_MAX_H) { frameH = FRAME_MAX_H; frameW = frameH * ratio; }
  const geo = resolveEdgeZoneFrame(screen.w, screen.h, fullscreen, settings, sideInsetPx);
  const pct = (value: number) => `${value * 100}%`;
  const strip = (side: 'left' | 'right', rect: EdgeZoneFrameRect, active: boolean) => (
    <div key={side} data-testid={`edge-zone-mini-${side}`} data-active={active ? 'true' : 'false'}
      className={`absolute rounded-[1px] border border-white ${active ? 'bg-[hsl(43_96%_56%/.9)]' : 'border-dashed bg-[hsl(43_96%_56%/.2)] opacity-60'}`}
      style={{ left: pct(rect.x), top: pct(rect.y), width: `max(2px, ${pct(rect.w)})`, height: pct(rect.h) }} />
  );
  return (
    <div data-testid="edge-zone-mini-preview" className="space-y-2 rounded-lg border border-border/70 bg-secondary/30 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold">معاينة منطقة السحب على شاشتك</p>
        <div role="group" className="flex overflow-hidden rounded-md border border-border text-[11px]">
          {([['normal', 'عادي'], ['fullscreen', 'ملء الشاشة']] as const).map(([id, label]) => (
            <button key={id} type="button" data-testid={`edge-zone-mini-mode-${id}`} aria-pressed={(id === 'fullscreen') === fullscreen}
              onClick={() => setFullscreen(id === 'fullscreen')}
              className={`px-2.5 py-1.5 ${(id === 'fullscreen') === fullscreen ? 'bg-[hsl(var(--petrol))] text-white' : 'hover:bg-secondary'}`}>{label}</button>
          ))}
        </div>
      </div>
      <div className="flex justify-center">
        <div dir="ltr" data-testid="edge-zone-mini-frame" className="relative overflow-hidden rounded-md border-2 border-foreground/50 bg-background"
          style={{ width: frameW, height: frameH }}>
          {geo.header > 0 && <div className="absolute inset-x-0 top-0 bg-foreground/15" style={{ height: pct(geo.header) }} />}
          {strip('left', geo.left, leftActive)}
          {strip('right', geo.right, rightActive)}
        </div>
      </div>
      <p className="text-[11px] text-muted-foreground">الشريط الذهبي هو منطقة السحب. المنقّط الباهت يعني أن الحافة معطلة (الإجراء "بدون" أو وضع السحب غير مفعّل).</p>
    </div>
  );
}
