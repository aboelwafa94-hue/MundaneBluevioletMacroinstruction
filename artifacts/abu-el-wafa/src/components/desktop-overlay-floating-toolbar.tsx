import { useEffect, useRef, useState } from 'react';
import { Eraser, GripHorizontal, Highlighter, MousePointer2, Pen, Pencil, Redo2, Undo2 } from 'lucide-react';
import type { Tool } from '@/lib/annotations';
import type { DesktopOverlayToolSettings } from '@/lib/desktop-drawing-overlay';
import {
  OVERLAY_TOOLBAR_FADE_OPACITY, OVERLAY_TOOLBAR_SIZE, defaultOverlayToolbarPosition, placeOverlayToolbar,
  systemBarAvoidRect, type OverlayFloatingToolbarSettings,
} from '@/lib/desktop-overlay-floating-toolbar';

/**
 * Compact floating toolbar drawn INSIDE the Windows overlay window (opt-in, Settings > System Control Bar).
 * UNTESTED ON WINDOWS. Only shown while the overlay is in drawing mode: in interaction mode the whole
 * overlay window is click-through, so a bar inside it could not be clicked. The System Bar switches modes.
 */
export function DesktopOverlayFloatingToolbar(props: {
  tool: DesktopOverlayToolSettings;
  screen: { width: number; height: number };
  settings: OverlayFloatingToolbarSettings;
  penDown: boolean;
  onTool: (tool: Tool) => void;
  onColor: (color: string) => void;
  onWidth: (width: number) => void;
  onUndo: () => void;
  onRedo: () => void;
  onInteract: () => void;
  onMoved: (position: { x: number; y: number }) => void;
}) {
  const { screen, settings } = props;
  const [pos, setPos] = useState(() => defaultOverlayToolbarPosition(screen));
  const dragRef = useRef<{ dx: number; dy: number } | null>(null);
  const [hover, setHover] = useState(false);

  useEffect(() => {
    const want = settings.x != null && settings.y != null ? { x: settings.x, y: settings.y } : defaultOverlayToolbarPosition(screen);
    setPos(placeOverlayToolbar(want, OVERLAY_TOOLBAR_SIZE, screen, systemBarAvoidRect(screen.width, screen.height)));
  }, [screen.width, screen.height, settings.x, settings.y]);

  const tools: Array<{ tool: Tool; label: string; Icon: typeof Pen }> = [
    { tool: 'pen', label: 'Pen', Icon: Pen },
    { tool: 'pencil', label: 'Pencil', Icon: Pencil },
    { tool: 'highlight', label: 'Highlighter', Icon: Highlighter },
    { tool: 'eraser', label: 'Eraser', Icon: Eraser },
    { tool: 'select', label: 'Select', Icon: MousePointer2 },
  ];
  const faded = props.penDown && !hover;
  return (
    <div data-testid="desktop-overlay-floating-toolbar"
      onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)}
      className="absolute z-50 flex items-center gap-1 rounded-xl border border-white/20 bg-slate-900/90 px-1.5 text-white shadow-lg transition-opacity duration-200"
      style={{ left: pos.x, top: pos.y, width: OVERLAY_TOOLBAR_SIZE.width, height: OVERLAY_TOOLBAR_SIZE.height, opacity: faded ? OVERLAY_TOOLBAR_FADE_OPACITY : 1 }}>
      <button type="button" aria-label="Move toolbar" title="Move" data-testid="overlay-toolbar-drag"
        className="grid h-9 w-6 cursor-grab place-items-center rounded text-white/60 hover:bg-white/10"
        style={{ touchAction: 'none' }}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          dragRef.current = { dx: event.clientX - pos.x, dy: event.clientY - pos.y };
        }}
        onPointerMove={(event) => {
          if (!dragRef.current) return;
          setPos(placeOverlayToolbar(
            { x: event.clientX - dragRef.current.dx, y: event.clientY - dragRef.current.dy },
            OVERLAY_TOOLBAR_SIZE, screen, systemBarAvoidRect(screen.width, screen.height),
          ));
        }}
        onPointerUp={(event) => {
          if (!dragRef.current) return;
          dragRef.current = null;
          event.currentTarget.releasePointerCapture(event.pointerId);
          props.onMoved(pos);
        }}>
        <GripHorizontal className="size-4" />
      </button>
      {tools.map(({ tool, label, Icon }) => (
        <button key={tool} type="button" aria-label={label} title={label} aria-pressed={props.tool.tool === tool}
          data-testid={`overlay-toolbar-tool-${tool}`} onClick={() => props.onTool(tool)}
          className={`grid size-9 place-items-center rounded-md hover:bg-white/10 ${props.tool.tool === tool ? 'bg-white/20 ring-1 ring-white/50' : ''}`}>
          <Icon className="size-4" />
        </button>
      ))}
      <input type="color" aria-label="Colour" data-testid="overlay-toolbar-color" value={props.tool.color}
        onChange={(event) => props.onColor(event.currentTarget.value)}
        className="h-7 w-8 cursor-pointer rounded border border-white/20 bg-transparent p-0.5" />
      <input type="range" aria-label="Size" data-testid="overlay-toolbar-width" min="0.5"
        max={props.tool.tool === 'highlight' ? 80 : props.tool.brush === 'marker' ? 48 : 24} step="0.5" value={props.tool.width}
        onChange={(event) => props.onWidth(Number(event.target.value))} className="w-14 accent-white" />
      <button type="button" aria-label="Undo" title="Undo" data-testid="overlay-toolbar-undo" onClick={props.onUndo}
        className="grid size-8 place-items-center rounded-md hover:bg-white/10"><Undo2 className="size-4" /></button>
      <button type="button" aria-label="Redo" title="Redo" data-testid="overlay-toolbar-redo" onClick={props.onRedo}
        className="grid size-8 place-items-center rounded-md hover:bg-white/10"><Redo2 className="size-4" /></button>
      <button type="button" aria-label="Use desktop (interaction mode)" title="Interact with desktop" data-testid="overlay-toolbar-interact"
        onClick={props.onInteract} className="grid size-8 place-items-center rounded-md text-emerald-300 hover:bg-white/10">
        <MousePointer2 className="size-4" />
      </button>
    </div>
  );
}
