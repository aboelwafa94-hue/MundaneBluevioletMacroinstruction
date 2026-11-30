import { useEffect, useRef, useState } from 'react';
import { resolveEdgeZonePreviewBox, type EdgeZoneSettings } from '@/lib/edge-zone-settings';

export const EDGE_ZONE_PREVIEW_HIDE_MS = 1600;
// The workspace draws the strip 1.75rem (28px) in from each side edge.
const EDGE_INSET_PX = 28;

/**
 * Live preview of the Android edge-swipe zone. Shows only after the zone settings change,
 * and disappears shortly after the last change. Fixed, pointer-events: none: it never
 * touches the real gesture or the settings controls under it.
 */
export function EdgeZonePreview({ settings }: { settings: EdgeZoneSettings }) {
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
      className="absolute rounded-sm border-2 border-white bg-[hsl(43_96%_56%/.55)] shadow-[0_0_0_1px_rgba(0,0,0,.55)]"
      style={{ [side]: EDGE_INSET_PX, width: box.widthPx, height: `${box.heightPct}%`, top: `${box.topPct}%`, transform: 'translateY(-50%)' }} />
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
