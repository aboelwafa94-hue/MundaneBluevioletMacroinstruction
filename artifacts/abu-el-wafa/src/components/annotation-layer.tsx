import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  arrowHead, bbox, fountainOutline, hitTest, isRtlText, lassoSelect, LINE_HEIGHT, measureText, simplifyStroke, strokePath,
  TEXT_FONT, translate, unionBox, type AnnObj, type Brush, type StrokeObj, type TextObj, type Tool,
} from '@/lib/annotations';
import { uid } from '@/lib/db';

export const AnnShape = memo(function AnnShape({ o }: { o: AnnObj }) {
  switch (o.type) {
    case 'pen':
      return <PenStroke o={o} />;
    case 'highlight':
      return <path d={strokePath(o.points)} fill="none" stroke={o.color} strokeOpacity={0.4} strokeWidth={o.width} strokeLinecap="round" strokeLinejoin="round" style={{ mixBlendMode: 'multiply' }} />;
    case 'line':
      return <line x1={o.x1} y1={o.y1} x2={o.x2} y2={o.y2} stroke={o.color} strokeWidth={o.width} strokeLinecap="round" />;
    case 'arrow':
      return (
        <g>
          <line x1={o.x1} y1={o.y1} x2={o.x2} y2={o.y2} stroke={o.color} strokeWidth={o.width} strokeLinecap="round" />
          <path d={arrowHead(o)} fill={o.color} stroke={o.color} strokeWidth={o.width * 0.6} strokeLinejoin="round" />
        </g>
      );
    case 'rect':
      return <rect x={Math.min(o.x1, o.x2)} y={Math.min(o.y1, o.y2)} width={Math.abs(o.x2 - o.x1)} height={Math.abs(o.y2 - o.y1)} fill="none" stroke={o.color} strokeWidth={o.width} strokeLinejoin="round" />;
    case 'ellipse':
      return <ellipse cx={(o.x1 + o.x2) / 2} cy={(o.y1 + o.y2) / 2} rx={Math.abs(o.x2 - o.x1) / 2} ry={Math.abs(o.y2 - o.y1) / 2} fill="none" stroke={o.color} strokeWidth={o.width} />;
    case 'text': {
      const lines = o.text.split('\n');
      const rtl = isRtlText(o.text);
      return (
        <text fill={o.color} fontSize={o.size} fontFamily={TEXT_FONT} textAnchor={rtl ? 'end' : 'start'} style={{ whiteSpace: 'pre' }}>
          {lines.map((l, i) => (
            <tspan key={i} x={rtl ? o.x + o.width : o.x} y={o.y + o.size * (i * LINE_HEIGHT + 1.02)}>{l || ' '}</tspan>
          ))}
        </text>
      );
    }
  }
});

function PenStroke({ o }: { o: StrokeObj }) {
  const d = o.brush === 'fountain' ? '' : strokePath(o.points);
  switch (o.brush) {
    case 'pencil':
      // Graphite: soft translucent core plus a thin offset grain line.
      return (
        <g opacity={0.82}>
          <path d={d} fill="none" stroke={o.color} strokeOpacity={0.7} strokeWidth={o.width} strokeLinecap="round" strokeLinejoin="round" />
          <path d={d} fill="none" stroke={o.color} strokeOpacity={0.55} strokeWidth={o.width * 0.4} strokeDasharray={`${o.width * 1.6} ${o.width * 0.7}`} transform={`translate(${o.width * 0.22} ${o.width * 0.18})`} strokeLinecap="round" />
        </g>
      );
    case 'marker':
      // Felt marker: flat chisel ends, dense but slightly see-through.
      return <path d={d} fill="none" stroke={o.color} strokeOpacity={0.88} strokeWidth={o.width} strokeLinecap="square" strokeLinejoin="bevel" />;
    case 'fountain':
      return <path d={fountainOutline(o.points, o.widths, o.width)} fill={o.color} stroke={o.color} strokeWidth={0.25} strokeLinejoin="round" />;
    default:
      return <path d={d} fill="none" stroke={o.color} strokeWidth={o.width} strokeLinecap="round" strokeLinejoin="round" />;
  }
}

export function StaticAnnotations({ objects, w, h }: { objects: AnnObj[]; w: number; h: number }) {
  return (
    <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
      {objects.map((o) => <AnnShape key={o.id} o={o} />)}
    </svg>
  );
}

interface Props {
  objects: AnnObj[];
  pageW: number;
  pageH: number;
  scale: number;
  tool: Tool;
  color: string;
  width: number;
  textSize: number;
  brush?: Brush;
  selected: string[];
  interactive: boolean;
  onSelect: (ids: string[]) => void;
  onCommit: (next: AnnObj[]) => void;
}

interface Editing { id: string; x: number; y: number; value: string; isNew: boolean; color: string; size: number }

export function AnnotationLayer({ objects, pageW, pageH, scale, tool, color, width, textSize, brush = 'pen', selected, interactive, onSelect, onCommit }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [draft, setDraft] = useState<AnnObj | null>(null);
  const [erasing, setErasing] = useState<Set<string>>(new Set());
  const [lasso, setLasso] = useState<number[] | null>(null);
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const gesture = useRef<{ kind: string; sx: number; sy: number; moved: boolean; lx?: number; ly?: number; f?: number } | null>(null);
  const activePointer = useRef<{ id: number; type: string } | null>(null);
  const draftRef = useRef<AnnObj | null>(null);
  const erasingRef = useRef<Set<string>>(new Set());
  const textRef = useRef<HTMLTextAreaElement>(null);
  const editingRef = useRef<Editing | null>(null);
  editingRef.current = editing;

  const selSet = useMemo(() => new Set(selected), [selected]);
  const selBox = useMemo(() => unionBox(objects.filter((o) => selSet.has(o.id))), [objects, selSet]);

  // Tool switch closes any transient gesture state.
  useEffect(() => { setLasso(null); setDraft(null); }, [tool]);
  useEffect(() => { if (editing) requestAnimationFrame(() => textRef.current?.focus()); }, [editing?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const toPage = (e: { clientX: number; clientY: number }) => {
    const r = svgRef.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * pageW, y: ((e.clientY - r.top) / r.height) * pageH };
  };
  const tol = 6 / scale;

  const commitText = (ed: Editing | null = editing) => {
    if (!ed) return;
    setEditing(null);
    const text = ed.value.replace(/\s+$/, '');
    const existing = objects.find((o) => o.id === ed.id) as TextObj | undefined;
    if (!text.trim()) {
      if (existing) onCommit(objects.filter((o) => o.id !== ed.id));
      return;
    }
    const { w } = measureText(text, ed.size);
    const obj: TextObj = { id: ed.id, type: 'text', x: ed.x, y: ed.y, text, size: ed.size, color: ed.color, width: Math.ceil(w) + 2 };
    if (existing) {
      if (existing.text === obj.text) return;
      onCommit(objects.map((o) => (o.id === ed.id ? obj : o)));
    } else onCommit([...objects, obj]);
  };

  const topHit = (x: number, y: number) => {
    for (let i = objects.length - 1; i >= 0; i--) if (hitTest(objects[i], x, y, tol)) return objects[i];
    return null;
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const penEraser = e.pointerType === 'pen' && (e.button === 5 || (e.buttons & 32) !== 0);
    if (!interactive || (e.button !== 0 && !penEraser) || (e.pointerType === 'touch' && !e.isPrimary)) return;
    const previous = activePointer.current;
    if (previous) {
      // A real pen may replace a fallback contact, but a second touch/mouse
      // must never extend or finish someone else's stroke.
      if (e.pointerType !== 'pen' || previous.type === 'pen') return;
      if (svgRef.current?.hasPointerCapture(previous.id)) svgRef.current.releasePointerCapture(previous.id);
      gesture.current = null; draftRef.current = null; erasingRef.current = new Set();
      setDraft(null); setErasing(new Set()); setLasso(null); setDrag(null);
    }
    if (editing) { commitText(); if (tool === 'text') return; }
    e.preventDefault();
    activePointer.current = { id: e.pointerId, type: e.pointerType };
    const pointerTool = penEraser ? 'eraser' : tool;
    const p = toPage(e);
    svgRef.current!.setPointerCapture(e.pointerId);
    gesture.current = { kind: pointerTool, sx: p.x, sy: p.y, moved: false };

    if (pointerTool === 'pen' || pointerTool === 'highlight') {
      const d: AnnObj = pointerTool === 'pen'
        ? { id: uid(), type: 'pen', color, width, points: [p.x, p.y], brush, ...(brush === 'fountain' ? { widths: [penFactor(e.nativeEvent, 1)] } : {}) }
        : { id: uid(), type: pointerTool, color, width, points: [p.x, p.y] };
      gesture.current.lx = e.clientX; gesture.current.ly = e.clientY; gesture.current.f = 1;
      draftRef.current = d;
      setDraft(d);
    } else if (pointerTool === 'line' || pointerTool === 'arrow' || pointerTool === 'rect' || pointerTool === 'ellipse') {
      const d: AnnObj = { id: uid(), type: pointerTool, color, width, x1: p.x, y1: p.y, x2: p.x, y2: p.y };
      draftRef.current = d;
      setDraft(d);
    } else if (pointerTool === 'eraser') {
      erasingRef.current = new Set();
      eraseAt(p.x, p.y);
    } else if (pointerTool === 'select') {
      if (selBox && p.x >= selBox.x && p.x <= selBox.x + selBox.w && p.y >= selBox.y && p.y <= selBox.y + selBox.h) {
        gesture.current.kind = 'move';
        setDrag({ dx: 0, dy: 0 });
      } else {
        const hit = topHit(p.x, p.y);
        if (hit) {
          onSelect([hit.id]);
          gesture.current.kind = 'move';
          setDrag({ dx: 0, dy: 0 });
        } else {
          onSelect([]);
          gesture.current.kind = 'lasso';
          setLasso([p.x, p.y]);
        }
      }
    } else if (pointerTool === 'text') {
      gesture.current = null;
      const hit = topHit(p.x, p.y);
      if (hit && hit.type === 'text') {
        setEditing({ id: hit.id, x: hit.x, y: hit.y, value: hit.text, isNew: false, color: hit.color, size: hit.size });
      } else {
        setEditing({ id: uid(), x: p.x, y: p.y - textSize * 0.7, value: '', isNew: true, color, size: textSize });
      }
    }
  };

  const eraseAt = (x: number, y: number) => {
    let changed = false;
    for (const o of objects) {
      if (!erasingRef.current.has(o.id) && hitTest(o, x, y, Math.max(tol, width / 2))) {
        erasingRef.current.add(o.id);
        changed = true;
      }
    }
    if (changed) setErasing(new Set(erasingRef.current));
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!interactive || activePointer.current?.id !== e.pointerId) return;
    const g = gesture.current;
    if (!g) return;
    e.preventDefault();
    const events = (e.nativeEvent.getCoalescedEvents?.() ?? []) as PointerEvent[];
    const list = events.length ? events : [e.nativeEvent];
    const p = toPage(e);
    if (Math.hypot(p.x - g.sx, p.y - g.sy) > 1.5 / scale) g.moved = true;
    if (g.kind === 'pen' || g.kind === 'highlight') {
      const d = draftRef.current;
      if (d && (d.type === 'pen' || d.type === 'highlight')) {
        const pts = d.points.slice();
        const ws = d.widths ? d.widths.slice() : undefined;
        for (const ev of list) {
          const q = toPage(ev); pts.push(q.x, q.y);
          if (ws) {
            const v = Math.hypot(ev.clientX - (g.lx ?? ev.clientX), ev.clientY - (g.ly ?? ev.clientY));
            const raw = ev.pointerType === 'pen' && ev.pressure > 0 ? penFactor(ev, 1) : Math.max(0.45, Math.min(1.3, 1.3 - v / 28));
            g.f = (g.f ?? 1) * 0.65 + raw * 0.35;
            ws.push(Math.round(g.f * 100) / 100);
          }
          g.lx = ev.clientX; g.ly = ev.clientY;
        }
        const nd = { ...d, points: pts, ...(ws ? { widths: ws } : {}) };
        draftRef.current = nd;
        setDraft(nd);
      }
    } else if (['line', 'arrow', 'rect', 'ellipse'].includes(g.kind)) {
      const d = draftRef.current;
      if (d && 'x2' in d) {
        let x2 = p.x, y2 = p.y;
        if (e.shiftKey) {
          if (d.type === 'rect' || d.type === 'ellipse') {
            const s = Math.max(Math.abs(x2 - d.x1), Math.abs(y2 - d.y1));
            x2 = d.x1 + Math.sign(x2 - d.x1 || 1) * s; y2 = d.y1 + Math.sign(y2 - d.y1 || 1) * s;
          } else {
            const ang = Math.round(Math.atan2(y2 - d.y1, x2 - d.x1) / (Math.PI / 12)) * (Math.PI / 12);
            const len = Math.hypot(x2 - d.x1, y2 - d.y1);
            x2 = d.x1 + Math.cos(ang) * len; y2 = d.y1 + Math.sin(ang) * len;
          }
        }
        const nd = { ...d, x2, y2 };
        draftRef.current = nd;
        setDraft(nd);
      }
    } else if (g.kind === 'eraser') {
      for (const ev of list) { const q = toPage(ev); eraseAt(q.x, q.y); }
    } else if (g.kind === 'move') {
      setDrag({ dx: p.x - g.sx, dy: p.y - g.sy });
    } else if (g.kind === 'lasso') {
      setLasso((l) => (l ? [...l, p.x, p.y] : l));
    }
  };

  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (activePointer.current?.id !== e.pointerId) return;
    activePointer.current = null;
    const g = gesture.current;
    gesture.current = null;
    if (!g) return;
    if (g.kind === 'pen' || g.kind === 'highlight') {
      const d = draftRef.current;
      draftRef.current = null;
      setDraft(null);
      if (d && (d.type === 'pen' || d.type === 'highlight')) onCommit([...objects, { ...d, ...simplifyStroke(d.points, d.widths, 0.5 / Math.max(scale, 0.5)) }]);
    } else if (['line', 'arrow', 'rect', 'ellipse'].includes(g.kind)) {
      const d = draftRef.current;
      draftRef.current = null;
      setDraft(null);
      if (d && 'x2' in d && Math.hypot(d.x2 - d.x1, d.y2 - d.y1) > 2 / scale) onCommit([...objects, d]);
    } else if (g.kind === 'eraser') {
      const ids = erasingRef.current;
      erasingRef.current = new Set();
      setErasing(new Set());
      if (ids.size) onCommit(objects.filter((o) => !ids.has(o.id)));
    } else if (g.kind === 'move') {
      const d = drag;
      setDrag(null);
      if (d && g.moved && (d.dx || d.dy)) onCommit(objects.map((o) => (selSet.has(o.id) ? translate(o, d.dx, d.dy) : o)));
    } else if (g.kind === 'lasso') {
      const poly = lasso ?? [];
      setLasso(null);
      if (!g.moved) {
        const hit = topHit(g.sx, g.sy);
        onSelect(hit ? [hit.id] : []);
      } else onSelect(lassoSelect(objects, poly));
    }
  };

  // If the layer unmounts mid-gesture (scrolled away, layer switch, document change)
  // commit the in-flight stroke/shape/text so nothing is lost or written elsewhere.
  const latest = useRef({ objects, onCommit, scale, commitText });
  latest.current = { objects, onCommit, scale, commitText };
  useEffect(() => () => {
    const { objects: objs, onCommit: commitFn, scale: sc, commitText: ct } = latest.current;
    const d = draftRef.current;
    if (d && gesture.current) {
      if (d.type === 'pen' || d.type === 'highlight') commitFn([...objs, { ...d, ...simplifyStroke(d.points, d.widths, 0.5 / Math.max(sc, 0.5)) }]);
      else if ('x2' in d && Math.hypot(d.x2 - d.x1, d.y2 - d.y1) > 2 / sc) commitFn([...objs, d]);
    } else if (erasingRef.current.size) {
      commitFn(objs.filter((o) => !erasingRef.current.has(o.id)));
    } else if (editingRef.current) ct(editingRef.current);
    draftRef.current = null;
    gesture.current = null;
    activePointer.current = null;
  }, []);

  const onDoubleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (tool !== 'select' || !interactive) return;
    const p = toPage(e);
    const hit = topHit(p.x, p.y);
    if (hit && hit.type === 'text') {
      onSelect([]);
      setEditing({ id: hit.id, x: hit.x, y: hit.y, value: hit.text, isNew: false, color: hit.color, size: hit.size });
    }
  };

  const visible = objects.filter((o) => !erasing.has(o.id) && o.id !== editing?.id);
  const cursor = !interactive ? 'grab' : tool === 'select' ? 'default' : tool === 'text' ? 'text' : tool === 'eraser' ? 'cell' : 'crosshair';

  return (
    <div className="absolute inset-0">
      <svg
        ref={svgRef}
        data-testid="annotation-surface"
        className="absolute inset-0 w-full h-full touch-none select-none"
        style={{ cursor }}
        viewBox={`0 0 ${pageW} ${pageH}`}
        preserveAspectRatio="none"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onLostPointerCapture={onPointerUp}
        onDoubleClick={onDoubleClick}
      >
        {visible.map((o) =>
          drag && selSet.has(o.id) ? (
            <g key={o.id} transform={`translate(${drag.dx} ${drag.dy})`}><AnnShape o={o} /></g>
          ) : (
            <AnnShape key={o.id} o={o} />
          ),
        )}
        {objects.filter((o) => erasing.has(o.id)).map((o) => <g key={o.id} opacity={0.18}><AnnShape o={o} /></g>)}
        {draft && <AnnShape o={draft} />}
        {selBox && tool === 'select' && (
          <g transform={drag ? `translate(${drag.dx} ${drag.dy})` : undefined} pointerEvents="none">
            {objects.filter((o) => selSet.has(o.id)).map((o) => {
              const b = bbox(o);
              return <rect key={o.id} x={b.x} y={b.y} width={b.w} height={b.h} fill="none" stroke="#0f6e73" strokeOpacity={0.35} strokeWidth={1 / scale} />;
            })}
            <rect x={selBox.x - 4 / scale} y={selBox.y - 4 / scale} width={selBox.w + 8 / scale} height={selBox.h + 8 / scale} fill="hsl(184 64% 33% / 0.05)" stroke="#c9a03f" strokeWidth={1.5 / scale} strokeDasharray={`${5 / scale} ${4 / scale}`} rx={3 / scale} />
          </g>
        )}
        {lasso && lasso.length > 2 && (
          <polygon points={lasso.join(' ')} fill="hsl(41 55% 57% / 0.08)" stroke="#c9a03f" strokeWidth={1.2 / scale} strokeDasharray={`${4 / scale} ${3 / scale}`} />
        )}
      </svg>

      {editing && (
        <textarea
          ref={textRef}
          data-testid="input-annotation-text"
          dir="auto"
          value={editing.value}
          onChange={(e) => setEditing({ ...editing, value: e.target.value })}
          onBlur={() => commitText()}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Escape') { e.preventDefault(); setEditing(null); }
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); commitText(); }
          }}
          placeholder="اكتب هنا…"
          rows={Math.max(1, editing.value.split('\n').length)}
          className="absolute bg-[hsl(41_80%_96%/0.85)] outline outline-1 outline-dashed outline-[#c9a03f] rounded-sm resize-none overflow-hidden p-0 m-0 border-0"
          style={{
            left: editing.x * scale,
            top: editing.y * scale,
            fontSize: editing.size * scale,
            lineHeight: LINE_HEIGHT,
            fontFamily: TEXT_FONT,
            color: editing.color,
            minWidth: 80 * scale,
            width: Math.max(80, measureText(editing.value || 'اكتب هنا', editing.size).w + editing.size) * scale,
          }}
        />
      )}
    </div>
  );
}

function penFactor(e: PointerEvent, fallback: number) {
  if (e.pointerType === 'pen' && e.pressure > 0) return Math.round((0.35 + e.pressure * 1.1) * 100) / 100;
  return fallback;
}
