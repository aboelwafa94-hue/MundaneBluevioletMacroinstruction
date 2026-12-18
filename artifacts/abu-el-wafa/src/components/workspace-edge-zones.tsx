import { memo, type PointerEvent as ReactPointerEvent } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  EDGE_ZONE_DESKTOP_SIDE_INSET_PX, EDGE_ZONE_SIDE_INSET_PX, EDGE_ZONE_UP_BIAS_PCT,
  resolveEdgeHandleHeight, resolveEdgeZoneCenterPct, resolveEdgeZonePreviewBox,
  type EdgeZoneSettings,
} from '@/lib/edge-zone-settings';
import type { WorkspaceFileDrawerAction, WorkspaceFileDrawerEdge, WorkspaceFileDrawerMode } from '@/lib/workspace-file-drawer';
import { cn } from '@/lib/utils';

type EdgePointerEvent = ReactPointerEvent<HTMLElement>;

type WorkspaceEdgeZonesProps = {
  enabled: boolean;
  mode: WorkspaceFileDrawerMode;
  leftAction: WorkspaceFileDrawerAction;
  rightAction: WorkspaceFileDrawerAction;
  leftLabel: string;
  rightLabel: string;
  handleLengthPercent: number;
  settings: EdgeZoneSettings;
  android: boolean;
  onBegin: (edge: WorkspaceFileDrawerEdge, event: EdgePointerEvent, handle: boolean) => void;
  onMove: (event: EdgePointerEvent) => void;
  onEnd: (event: EdgePointerEvent) => void;
  onHandleClick: (edge: WorkspaceFileDrawerEdge) => void;
};

/**
 * Keep edge hit targets mounted and isolated from reader-page updates.
 * Only drawer settings or drawer state changes should reconcile this layer.
 */
export const WorkspaceEdgeZones = memo(function WorkspaceEdgeZones({
  enabled,
  mode,
  leftAction,
  rightAction,
  leftLabel,
  rightLabel,
  handleLengthPercent,
  settings,
  android,
  onBegin,
  onMove,
  onEnd,
  onHandleClick,
}: WorkspaceEdgeZonesProps) {
  if (!enabled) return null;

  const edges: Array<{ edge: WorkspaceFileDrawerEdge; action: WorkspaceFileDrawerAction; label: string }> = [
    { edge: 'left', action: leftAction, label: leftLabel },
    { edge: 'right', action: rightAction, label: rightLabel },
  ];
  const zoneBox = resolveEdgeZonePreviewBox(settings);
  const sideInsetPx = android ? EDGE_ZONE_SIDE_INSET_PX : EDGE_ZONE_DESKTOP_SIDE_INSET_PX;
  const handleTop = Math.max(0, Math.min(
    100,
    resolveEdgeZoneCenterPct(settings.lengthPct, settings.position, settings.offsetPct, 0) - EDGE_ZONE_UP_BIAS_PCT,
  ));

  return (
    <>
      {edges.map(({ edge, action, label }) => {
        if (action === 'none') return null;
        const isLeft = edge === 'left';
        const edgeInsetStyle = isLeft ? { left: sideInsetPx } : { right: sideInsetPx };

        if (mode === 'edge') {
          return (
            <div
              key={edge}
              data-testid={`workspace-edge-swipe-${edge}`}
              aria-hidden="true"
              onPointerDown={(event) => onBegin(edge, event, false)}
              onPointerMove={onMove}
              onPointerUp={onEnd}
              onPointerCancel={onEnd}
              onLostPointerCapture={onEnd}
              style={{
                ...edgeInsetStyle,
                width: settings.widthPx,
                height: `${settings.lengthPct}%`,
                top: `${zoneBox.topPct}%`,
                transform: 'translateY(-50%)',
              }}
              className="pointer-events-auto absolute z-[50] touch-pan-y bg-transparent"
            />
          );
        }

        return (
          <button
            key={edge}
            type="button"
            data-testid={`workspace-edge-handle-${edge}`}
            aria-label={label}
            title={label}
            onPointerDown={(event) => onBegin(edge, event, true)}
            onPointerMove={onMove}
            onPointerUp={onEnd}
            onPointerCancel={onEnd}
            onLostPointerCapture={onEnd}
            onClick={() => onHandleClick(edge)}
            style={{
              ...edgeInsetStyle,
              width: Math.max(44, settings.widthPx),
              height: 48,
              top: `${handleTop}%`,
              transform: 'translateY(-50%)',
            }}
            className={cn('pointer-events-auto absolute z-[50] touch-none border-0 bg-transparent p-0 shadow-none',
              isLeft ? 'left-0' : 'right-0')}
          >
            <span
              aria-hidden="true"
              style={{
                width: Math.max(16, settings.widthPx),
                height: resolveEdgeHandleHeight(handleLengthPercent),
              }}
              className={cn(
                'absolute top-1/2 grid -translate-y-1/2 place-items-center border border-border/70 bg-card text-[hsl(var(--petrol))] shadow-md',
                isLeft ? 'left-0 rounded-e-lg' : 'right-0 rounded-s-lg',
              )}
            >
              {isLeft ? <ChevronRight className="size-3.5" /> : <ChevronLeft className="size-3.5" />}
            </span>
          </button>
        );
      })}
    </>
  );
});
