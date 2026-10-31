import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useParams } from 'wouter';
import {
  AlertTriangle, ArrowRight, Calculator as CalcIcon, Check, ChevronLeft, ChevronRight, FilePlus2,
  Layers, Loader2, Maximize, Minus, Crosshair, Keyboard, Maximize2, Minimize2, PenLine, Plus, RotateCcw, StretchHorizontal, Presentation, FileText, PanelRight, FolderOpen, X,
} from 'lucide-react';
import { PdfCanvas } from '@/components/pdf-canvas';
import { AnnotationLayer, StaticAnnotations } from '@/components/annotation-layer';
import { DEFAULT_TOOLBAR, FloatingToolbar, type ToolbarState } from '@/components/floating-toolbar';
import { PresenterPointer } from '@/components/presenter-pointer';
import { ShortcutSettingsDialog } from '@/components/shortcut-settings';
import { ACTIONS, useActionHandlers, useRemote, type ActionId } from '@/lib/remote';
import { useCalculator } from '@/components/calculator';
import { annKey, getAnnotations, getBlob, getDoc, listDocs, onLibraryChange, saveAnnotationBatch, updateDoc, type DocMeta, type Layer } from '@/lib/db';
import { openPdf, friendlyPdfError, type PDFDocumentProxy } from '@/lib/pdf';
import {
  BRUSHES, BRUSH_WIDTHS, HIGHLIGHT_COLORS, INK_COLORS, SIZE_LEVELS, type AnnObj, type Brush, type ShapeTool, type Tool,
} from '@/lib/annotations';
import { isTypingTarget, L, readJSON, useSettings, writeJSON } from '@/lib/settings';
import { cn } from '@/lib/utils';
import { useInputMode, type InputMode } from '@/hooks/use-input-mode';

const NOTE_SIZE = { w: 595, h: 842 };
const GAP = 30;
const PAD = 68; // clears the default top-docked toolbar
type Size = { w: number; h: number };
type SaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';
interface ToolPrefs { tool: Tool; ink: string; hl: string; level: number; brush: Brush; shape: ShapeTool }
const PREFS_KEY = 'aew:tools';
const TB_KEY = 'aew:toolbar';
const DEFAULT_PREFS: ToolPrefs = { tool: 'pen', ink: INK_COLORS[0], hl: HIGHLIGHT_COLORS[0], level: 1, brush: 'pen', shape: 'line' };
const sizeKey = (docId: string) => `aew:psz:${docId}`;
const SHAPE_TOOLS: Tool[] = ['line', 'arrow', 'rect', 'ellipse'];

interface Layout { tops: number[]; hs: number[]; ws: number[]; total: number; maxW: number; maxPtW: number }
interface HistEntry { key: string; before: AnnObj[]; after: AnnObj[] }

/** Largest index whose top <= y (0 if none). */
function lastStart(tops: number[], y: number) {
  let lo = 0, hi = tops.length - 1, ans = 0;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (tops[m] <= y) { ans = m; lo = m + 1; } else hi = m - 1; }
  return ans;
}
const idle = () => new Promise<void>((r) => {
  const ric = (window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
  if (ric) ric(() => r(), { timeout: 400 }); else window.setTimeout(r, 24);
});

export default function WorkspaceRoute() {
  const params = useParams<{ id: string }>();
  const id = params.id ?? '';
  // Keyed: a document switch fully unmounts, committing in-flight strokes and flushing saves for the old doc.
  return <Workspace key={id} docId={id} />;
}

function Workspace({ docId }: { docId: string }) {
  const [, navigate] = useLocation();
  const { t } = useSettings();
  const calc = useCalculator();
  const { mode: inputMode, changeMode, pointerHandlers } = useInputMode();
  const remote = useRemote();
  const keys = useMemo(() => Object.fromEntries(ACTIONS.map((a) => [a.id, remote.label(a.id)])) as Record<ActionId, string>, [remote]);
  const hint = (a: ActionId) => (keys[a] ? ` (${keys[a]})` : '');
  // Presenter pointer: separate state; overrides ink without touching the saved Scroll/Write choice.
  const [presenterOn, setPresenterOn] = useState(false);
  const dotVisible = remote.presenter.visible;
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [filesOpen, setFilesOpen] = useState(false);
  const [libraryDocs, setLibraryDocs] = useState<DocMeta[]>([]);
  const [fileQuery, setFileQuery] = useState('');
  const [isFs, setIsFs] = useState(() => !!document.fullscreenElement);
  useEffect(() => {
    const on = () => setIsFs(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  useEffect(() => {
    let alive = true;
    const refresh = () => {
      void listDocs().then((docs) => {
        if (alive) setLibraryDocs(docs.sort((a, b) => (b.openedAt ?? b.updatedAt) - (a.openedAt ?? a.updatedAt)));
      }).catch(() => undefined);
    };
    refresh();
    const unsubscribe = onLibraryChange(refresh);
    return () => { alive = false; unsubscribe(); };
  }, []);
  // documentElement is the fullscreen root so toolbar, dialogs (portals) and calculator stay visible.
  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    else document.documentElement.requestFullscreen?.().catch(() => undefined);
  }, []);
  const togglePresenter = useCallback(() => {
    if (!presenterOn) { setPresenterOn(true); remote.setPresenter({ visible: true }); }
    else if (!remote.presenter.visible) remote.setPresenter({ visible: true });
    else setPresenterOn(false);
  }, [presenterOn, remote]);
  const clearPointer = useCallback(() => remote.setPresenter({ visible: false }), [remote]);

  const [meta, setMeta] = useState<DocMeta | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [sizes, setSizes] = useState<Size[] | null>(null);
  const [page, setPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [range, setRange] = useState({ vf: 0, vl: 0 });
  const [layer, setLayer] = useState<Layer>('page');
  const [overlay, setOverlay] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [fit, setFit] = useState<'width' | 'page' | null>('width');
  const [renderError, setRenderError] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<ToolPrefs>(() => ({ ...DEFAULT_PREFS, ...readJSON<Partial<ToolPrefs>>(PREFS_KEY, {}) }));
  const [tb, setTb] = useState<ToolbarState>(() => ({ ...DEFAULT_TOOLBAR, ...readJSON<Partial<ToolbarState>>(TB_KEY, {}) }));
  const [sel, setSel] = useState<{ key: string; ids: string[] }>({ key: '', ids: [] });
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [annTick, setAnnTick] = useState(0);
  const [, setHistTick] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });

  useEffect(() => writeJSON(PREFS_KEY, prefs), [prefs]);
  useEffect(() => writeJSON(TB_KEY, tb), [tb]);

  const startPage = useRef(1);
  const known = useRef<Uint8Array>(new Uint8Array(0));

  /* ---------- load document ---------- */
  useEffect(() => {
    let alive = true;
    let task: ReturnType<typeof openPdf> | null = null;
    (async () => {
      try {
        const m = await getDoc(docId);
        if (!alive) return;
        if (!m) { setLoadError('لم يتم العثور على هذا الملف في المكتبة المحلية'); return; }
        const sp = Math.min(Math.max(1, m.lastPage || 1), m.pageCount);
        startPage.current = sp;
        setPage(sp);
        updateDoc(docId, { openedAt: Date.now() }, true).catch(() => undefined);
        if (m.kind === 'note') {
          setMeta(m);
          setSizes(Array.from({ length: m.pageCount }, () => NOTE_SIZE));
          return;
        }
        const blob = await getBlob(docId);
        if (!blob) throw new Error('بيانات ملف PDF مفقودة من التخزين المحلي');
        const buf = await blob.arrayBuffer();
        if (!alive) return;
        task = openPdf(buf);
        const doc = await task.promise;
        if (!alive) return;
        const n = doc.numPages;
        const meta2 = n !== m.pageCount ? { ...m, pageCount: n } : m;
        startPage.current = Math.min(sp, n);
        // Cached page sizes (per document) avoid touching every page on reopen.
        const cached = readJSON<number[][] | null>(sizeKey(docId), null);
        known.current = new Uint8Array(n);
        let initial: Size[];
        if (cached && cached.length === n) {
          initial = cached.map(([w, h]) => ({ w, h }));
          known.current.fill(1);
        } else {
          const p1 = await doc.getPage(startPage.current);
          const vp = p1.getViewport({ scale: 1 });
          p1.cleanup();
          const s = { w: Math.round(vp.width * 100) / 100, h: Math.round(vp.height * 100) / 100 };
          initial = Array.from({ length: n }, () => s);
          known.current[startPage.current - 1] = 1;
        }
        if (!alive) return;
        setMeta(meta2);
        setPdf(doc);
        setSizes(initial);
      } catch (e) {
        if (alive) setLoadError(friendlyPdfError(e));
      }
    })();
    return () => {
      alive = false;
      task?.destroy();
    };
  }, [docId]);

  /* ---------- page sizes: lazy, sequential, batched ---------- */
  const pendingSizes = useRef(new Map<number, Size>());
  const sizeFlushTimer = useRef<number | null>(null);
  const applySizes = useCallback(() => {
    sizeFlushTimer.current = null;
    const upd = [...pendingSizes.current.entries()];
    pendingSizes.current.clear();
    if (!upd.length) return;
    setSizes((cur) => {
      if (!cur) return cur;
      let changed = false;
      const next = cur.slice();
      for (const [i, s] of upd) {
        if (i < next.length && (Math.abs(next[i].w - s.w) > 0.5 || Math.abs(next[i].h - s.h) > 0.5)) { next[i] = s; changed = true; }
      }
      return changed ? next : cur;
    });
  }, []);
  const reportSize = useCallback((pageNum: number, w: number, h: number) => {
    const i = pageNum - 1;
    if (known.current[i] === 1 && !pendingSizes.current.has(i)) return;
    known.current[i] = 1;
    pendingSizes.current.set(i, { w: Math.round(w * 100) / 100, h: Math.round(h * 100) / 100 });
    if (!sizeFlushTimer.current) sizeFlushTimer.current = window.setTimeout(applySizes, 120);
  }, [applySizes]);

  useEffect(() => {
    if (!pdf) return;
    let alive = true;
    (async () => {
      const n = pdf.numPages;
      // Probe outward from the starting page so nearby pages settle first.
      const order: number[] = [];
      const s = startPage.current - 1;
      for (let d = 0; d < n; d++) { if (s + d < n) order.push(s + d); if (d && s - d >= 0) order.push(s - d); }
      for (const i of order) {
        if (!alive) return;
        if (known.current[i]) continue;
        await idle();
        if (!alive) return;
        try {
          const p = await pdf.getPage(i + 1);
          const vp = p.getViewport({ scale: 1 });
          p.cleanup();
          reportSize(i + 1, vp.width, vp.height);
        } catch { known.current[i] = 1; }
      }
    })();
    return () => { alive = false; };
  }, [pdf, reportSize]);

  useEffect(() => {
    if (!pdf || !sizes) return;
    if (!known.current.every((v) => v === 1)) return;
    writeJSON(sizeKey(docId), sizes.map((s) => [s.w, s.h]));
  }, [pdf, sizes, docId]);

  /* ---------- layout ---------- */
  const layout = useMemo<Layout | null>(() => {
    if (!sizes) return null;
    const tops: number[] = [], hs: number[] = [], ws: number[] = [];
    let y = PAD, maxW = 0, maxPtW = 0;
    for (const s of sizes) {
      const w = Math.round(s.w * zoom), h = Math.round(s.h * zoom);
      tops.push(y); hs.push(h); ws.push(w);
      y += h + GAP;
      if (w > maxW) maxW = w;
      if (s.w > maxPtW) maxPtW = s.w;
    }
    return { tops, hs, ws, total: y - GAP + PAD + 64, maxW, maxPtW };
  }, [sizes, zoom]);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const pageCount = sizes?.length ?? meta?.pageCount ?? 1;

  /* ---------- container size + fit ---------- */
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [meta]);
  const pageRef = useRef(page);
  pageRef.current = page;
  const maxPtW = layout?.maxPtW ?? 0;
  useEffect(() => {
    if (!fit || !sizes || !box.w) return;
    if (fit === 'width') {
      setZoom(Math.max(0.25, Math.min(2.2, (box.w - 56) / maxPtW)));
    } else {
      const s = sizes[pageRef.current - 1] ?? sizes[0];
      setZoom(Math.max(0.2, Math.min(4, Math.min((box.w - 56) / s.w, (box.h - PAD * 2) / s.h))));
    }
  }, [fit, box, maxPtW]); // eslint-disable-line react-hooks/exhaustive-deps

  const zoomBy = useCallback((f: number) => { setFit(null); setZoom((z) => Math.max(0.25, Math.min(4, Math.round(z * f * 100) / 100))); }, []);

  /* ---------- scroll tracking: visible range + active page ---------- */
  const anchor = useRef({ i: 0, off: 0 });
  const navLock = useRef(0);
  const navTarget = useRef<number | null>(null);
  const didInit = useRef(false);
  const rafId = useRef(0);

  const measure = useCallback(() => {
    const el = containerRef.current, Lo = layoutRef.current;
    if (!el || !Lo || !Lo.tops.length) return;
    const st = el.scrollTop, vh = el.clientHeight || 1;
    let vf = lastStart(Lo.tops, st);
    if (Lo.tops[vf] + Lo.hs[vf] < st && vf < Lo.tops.length - 1) vf++;
    const vl = Math.max(vf, lastStart(Lo.tops, st + vh));
    const cur = Math.max(vf, Math.min(vl, lastStart(Lo.tops, st + vh * 0.38)));
    anchor.current = { i: vf, off: (st - Lo.tops[vf]) / Math.max(1, Lo.hs[vf]) };
    setRange((r) => (r.vf === vf && r.vl === vl ? r : { vf, vl }));
    if (performance.now() > navLock.current) { navTarget.current = null; setPage(cur + 1); }
  }, []);
  const onScroll = useCallback(() => {
    if (rafId.current) return;
    rafId.current = requestAnimationFrame(() => { rafId.current = 0; measure(); });
  }, [measure]);
  useEffect(() => () => cancelAnimationFrame(rafId.current), []);

  // Keep the reading position stable across zoom, fit and lazily discovered page sizes.
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el || !layout) return;
    if (!didInit.current) {
      if (!box.h) return;
      didInit.current = true;
      el.scrollTop = Math.max(0, layout.tops[startPage.current - 1] - 12);
    } else if (navTarget.current != null && performance.now() < navLock.current) {
      el.scrollTop = Math.max(0, layout.tops[navTarget.current] - 12);
    } else {
      const a = anchor.current;
      const i = Math.min(a.i, layout.tops.length - 1);
      el.scrollTop = layout.tops[i] + a.off * layout.hs[i];
    }
    measure();
  }, [layout, box.h, measure]);

  const goPage = useCallback((n: number) => {
    const el = containerRef.current, Lo = layoutRef.current;
    if (!Lo) return;
    const next = Math.min(Math.max(1, n), Lo.tops.length);
    const top = Math.max(0, Lo.tops[next - 1] - 12);
    setPage(next);
    navTarget.current = next - 1;
    const far = el ? Math.abs(el.scrollTop - top) > el.clientHeight * 3 : true;
    navLock.current = performance.now() + (far ? 250 : 750);
    el?.scrollTo({ top, behavior: far ? 'auto' : 'smooth' });
  }, []);

  useEffect(() => { setPageInput(String(page)); }, [page]);
  useEffect(() => {
    if (!meta) return;
    const tm = window.setTimeout(() => updateDoc(docId, { lastPage: page }, true).catch(() => undefined), 600);
    return () => window.clearTimeout(tm);
  }, [page, docId, meta]);

  /* ---------- annotations: per-page records, history, durable autosave ---------- */
  const cache = useRef(new Map<string, AnnObj[]>());
  const loading = useRef(new Set<string>());
  const undoStack = useRef<HistEntry[]>([]);
  const redoStack = useRef<HistEntry[]>([]);
  const pending = useRef(new Map<string, AnnObj[]>());
  const saveTimer = useRef<number | null>(null);
  const chain = useRef<Promise<void>>(Promise.resolve());

  const flush = useCallback(() => {
    if (saveTimer.current) { window.clearTimeout(saveTimer.current); saveTimer.current = null; }
    if (!pending.current.size) return chain.current;
    const entries = [...pending.current.entries()];
    pending.current.clear();
    setSaveState('saving');
    chain.current = chain.current
      .then(() => saveAnnotationBatch(docId, entries))
      .then(() => {
        if (!pending.current.size) setSaveState('saved');
        setSaveError(null);
      })
      .catch((e: unknown) => {
        for (const [k, v] of entries) if (!pending.current.has(k)) pending.current.set(k, v);
        setSaveState('error');
        setSaveError((e as Error)?.message || 'تعذر الحفظ');
      });
    return chain.current;
  }, [docId]);
  const flushRef = useRef(flush);
  flushRef.current = flush;

  const scheduleSave = useCallback((k: string, objs: AnnObj[]) => {
    pending.current.set(k, objs);
    setSaveState('dirty');
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => flushRef.current(), 450);
  }, []);

  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') flushRef.current(); };
    const onUnload = (e: BeforeUnloadEvent) => {
      if (pending.current.size) { flushRef.current(); e.preventDefault(); }
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('beforeunload', onUnload);
      flushRef.current();
      // Child layers commit in-flight strokes during their own unmount; catch those too.
      window.setTimeout(() => flushRef.current(), 0);
    };
  }, []);

  // Layer switch: unmounting layers have committed their drafts; persist now.
  useEffect(() => { flushRef.current(); setSel({ key: '', ids: [] }); }, [layer]);

  const ensureLoaded = useCallback((keys: string[]) => {
    for (const k of keys) {
      if (cache.current.has(k) || loading.current.has(k)) continue;
      loading.current.add(k);
      getAnnotations(k)
        .then((o) => { if (!cache.current.has(k)) cache.current.set(k, o); })
        .catch((e) => setSaveError(`تعذر تحميل التعليقات: ${(e as Error).message}`))
        .finally(() => { loading.current.delete(k); setAnnTick((n) => n + 1); });
    }
  }, []);

  const rf = Math.max(0, range.vf - 1);
  const rl = Math.min(pageCount - 1, range.vl + 1);
  useEffect(() => {
    if (!meta) return;
    const keys: string[] = [];
    for (let i = rf; i <= rl; i++) {
      keys.push(annKey(docId, layer, i + 1));
      if (layer === 'board' && overlay) keys.push(annKey(docId, 'page', i + 1));
    }
    ensureLoaded(keys);
  }, [meta, rf, rl, layer, overlay, docId, ensureLoaded]);

  const apply = useCallback((k: string, next: AnnObj[]) => {
    cache.current.set(k, next);
    scheduleSave(k, next);
    setAnnTick((n) => n + 1);
    setHistTick((n) => n + 1);
  }, [scheduleSave]);

  // Every commit is bound to the record key of the page it happened on.
  const commit = useCallback((k: string, next: AnnObj[]) => {
    const before = cache.current.get(k) ?? [];
    undoStack.current.push({ key: k, before, after: next });
    if (undoStack.current.length > 200) undoStack.current.shift();
    redoStack.current = [];
    apply(k, next);
  }, [apply]);

  const revealKey = useCallback((k: string) => {
    const [, lyr, pg] = k.split('::');
    const n = Number(pg);
    if (lyr === layer && (n - 1 < range.vf || n - 1 > range.vl)) goPage(n);
  }, [layer, range, goPage]);
  const undo = useCallback(() => {
    const e = undoStack.current.pop();
    if (!e) return;
    redoStack.current.push(e);
    apply(e.key, e.before);
    setSel({ key: '', ids: [] });
    revealKey(e.key);
  }, [apply, revealKey]);
  const redo = useCallback(() => {
    const e = redoStack.current.pop();
    if (!e) return;
    undoStack.current.push(e);
    apply(e.key, e.after);
    setSel({ key: '', ids: [] });
    revealKey(e.key);
  }, [apply, revealKey]);

  const deleteSelected = useCallback(() => {
    if (!sel.ids.length) return;
    const s = new Set(sel.ids);
    commit(sel.key, (cache.current.get(sel.key) ?? []).filter((o) => !s.has(o.id)));
    setSel({ key: '', ids: [] });
  }, [sel, commit]);

  const onSelect = useCallback((k: string, ids: string[]) => {
    setSel((cur) => (ids.length ? { key: k, ids } : cur.key === k || !cur.ids.length ? { key: '', ids: [] } : cur));
  }, []);

  const currentKey = annKey(docId, layer, page);

  /* ---------- note pages ---------- */
  const addNotePage = async () => {
    if (!meta || meta.kind !== 'note') return;
    const n = meta.pageCount + 1;
    try {
      await updateDoc(docId, { pageCount: n });
      setMeta({ ...meta, pageCount: n });
      navTarget.current = n - 1;
      navLock.current = performance.now() + 700;
      setPage(n);
      setSizes((s) => (s ? [...s, NOTE_SIZE] : s));
    } catch (e) {
      setSaveError((e as Error).message);
    }
  };

  /* ---------- tool props ---------- */
  const isShape = SHAPE_TOOLS.includes(prefs.tool);
  const activeColor = prefs.tool === 'highlight' ? prefs.hl : prefs.ink;
  const widths = prefs.tool === 'highlight' ? SIZE_LEVELS.highlight
    : prefs.tool === 'text' ? SIZE_LEVELS.text
      : isShape ? SIZE_LEVELS.shape
        : prefs.tool === 'eraser' ? [6, 12, 20, 32]
          : BRUSH_WIDTHS[prefs.brush];
  const strokeWidth = widths[prefs.level];
  const textSize = SIZE_LEVELS.text[prefs.level];
  const palette = prefs.tool === 'highlight' ? HIGHLIGHT_COLORS : INK_COLORS;

  const setTool = useCallback((tool: Tool) => {
    setPrefs((p) => ({ ...p, tool, ...(SHAPE_TOOLS.includes(tool) ? { shape: tool as ShapeTool } : {}) }));
    if (tool !== 'select') setSel({ key: '', ids: [] });
  }, []);
  const pickColor = (c: string) => {
    if (sel.ids.length) {
      const s = new Set(sel.ids);
      commit(sel.key, (cache.current.get(sel.key) ?? []).map((o) => (s.has(o.id) ? { ...o, color: c } : o)));
    }
    setPrefs((p) => (p.tool === 'highlight' ? { ...p, hl: c } : { ...p, ink: c }));
  };
  const pickLevel = (lv: number) => {
    if (sel.ids.length) {
      const s = new Set(sel.ids);
      commit(sel.key, (cache.current.get(sel.key) ?? []).map((o) => {
        if (!s.has(o.id)) return o;
        if (o.type === 'text') return { ...o, size: SIZE_LEVELS.text[lv] };
        if (o.type === 'highlight') return { ...o, width: SIZE_LEVELS.highlight[lv] };
        if (o.type === 'pen') return { ...o, width: BRUSH_WIDTHS[o.brush ?? 'pen'][lv] };
        return { ...o, width: SIZE_LEVELS.shape[lv] };
      }));
    }
    setPrefs((p) => ({ ...p, level: lv }));
  };
  const pickBrush = (b: Brush) => setPrefs((p) => ({ ...p, brush: b, tool: 'pen' }));

  /* ---------- keyboard: mapped actions via the unified dispatcher ---------- */
  useActionHandlers({
    toggleMode: () => changeMode(inputMode === 'write' ? 'scroll' : 'write'),
    toolPen: () => {
      if (prefs.tool === 'pen') setPrefs((p) => ({ ...p, brush: BRUSHES[(BRUSHES.indexOf(p.brush) + 1) % BRUSHES.length] }));
      else setTool('pen');
    },
    toolHighlight: () => setTool('highlight'),
    toolEraser: () => setTool('eraser'),
    toolSelect: () => setTool('select'),
    undo: () => undo(),
    redo: () => redo(),
    nextPage: () => goPage(page + 1),
    prevPage: () => goPage(page - 1),
    toolbar: () => setTb((st) => ({ ...st, hidden: !st.hidden })),
    toggleLaser: () => togglePresenter(),
    clearLaser: () => { if (presenterOn) clearPointer(); setSel({ key: '', ids: [] }); },
    toggleBoard: () => setLayer((l) => (l === 'page' ? 'board' : 'page')),
    fullscreen: () => toggleFullscreen(),
    toggleFiles: () => setFilesOpen((open) => !open),
  });

  /* ---------- keyboard: fixed built-ins (yield to any user binding) ---------- */
  useEffect(() => {
    const SHAPE_CODES: Record<string, Tool> = { KeyT: 'text', KeyL: 'line', KeyA: 'arrow', KeyR: 'rect', KeyO: 'ellipse' };
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || remote.capturingRef.current || e.isComposing) return;
      if (isTypingTarget(e.target)) return;
      if ((e.target as HTMLElement)?.closest?.('[data-testid="calculator"]')) return;
      if (document.querySelector('[role="dialog"][data-state="open"]')) return;
      if (remote.isBound(e)) return;
      const mod = e.ctrlKey || e.metaKey;
      const code = e.code;
      if (mod && code === 'KeyZ' && e.shiftKey) { e.preventDefault(); redo(); return; }
      if (mod && (code === 'Equal' || code === 'NumpadAdd')) { e.preventDefault(); zoomBy(1.15); return; }
      if (mod && (code === 'Minus' || code === 'NumpadSubtract')) { e.preventDefault(); zoomBy(1 / 1.15); return; }
      if (mod && code === 'Digit0') { e.preventDefault(); setFit('width'); return; }
      if (mod && code === 'KeyS') { e.preventDefault(); flushRef.current(); return; }
      if (mod || e.altKey) return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel.ids.length) { e.preventDefault(); deleteSelected(); return; }
      if (e.key === 'Escape') { setSel({ key: '', ids: [] }); return; }
      if (e.key === 'ArrowLeft') { e.preventDefault(); goPage(page + 1); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); goPage(page - 1); return; }
      if (e.key === 'Home') { e.preventDefault(); goPage(1); return; }
      if (e.key === 'End') { e.preventDefault(); goPage(pageCount); return; }
      if (e.repeat || e.shiftKey) return;
      const tl = SHAPE_CODES[code];
      if (tl) setTool(tl);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [redo, zoomBy, sel, deleteSelected, goPage, page, pageCount, setTool, remote]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const block = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      zoomBy(e.deltaY < 0 ? 1.08 : 1 / 1.08);
    };
    el.addEventListener('wheel', block, { passive: false });
    return () => el.removeEventListener('wheel', block);
  }, [meta, zoomBy]);

  const back = async () => { await flush(); navigate('/'); };

  // Pointer mode: swallow every press/click on the surface so nothing selects, erases, inks or types.
  const stopPress = (e: React.SyntheticEvent) => {
    if ((e.target as HTMLElement).closest?.('input,textarea,button,select')) return;
    e.preventDefault(); e.stopPropagation();
  };
  const surfaceHandlers = presenterOn ? {
    onPointerDownCapture: stopPress, onPointerUpCapture: stopPress, onClickCapture: stopPress,
    onDoubleClickCapture: stopPress, onContextMenuCapture: stopPress, onMouseDownCapture: stopPress,
  } : pointerHandlers;
  const surfaceCursor = presenterOn ? (dotVisible ? 'none' : 'default') : inputMode === 'scroll' ? 'grab' : undefined;

  /* ---------- render ---------- */
  if (loadError) {
    return (
      <div className="min-h-[100dvh] grid place-items-center p-6">
        <div className="max-w-md text-center rise">
          <div className="mx-auto size-14 rounded-2xl grid place-items-center bg-[hsl(5_50%_20%)] text-[hsl(5_70%_70%)] mb-5"><AlertTriangle className="size-7" /></div>
          <h1 className="font-display text-2xl mb-2">تعذر فتح الملف</h1>
          <p data-testid="text-load-error" className="text-muted-foreground mb-6">{loadError}</p>
          <div className="flex gap-2 justify-center">
            <button data-testid="button-retry-open" onClick={() => window.location.reload()} className="h-10 px-4 rounded-lg bg-primary text-primary-foreground flex items-center gap-2"><RotateCcw className="size-4" />{t('إعادة المحاولة', 'Retry')}</button>
            <button data-testid="button-back-library" onClick={() => navigate('/')} className="h-10 px-4 rounded-lg bg-secondary">{t('العودة للمكتبة', 'Back to library')}</button>
          </div>
        </div>
      </div>
    );
  }

  const innerW = Math.max(box.w, (layout?.maxW ?? 0) + 56);
  const frameFrom = Math.max(0, range.vf - 3);
  const frameTo = Math.min(pageCount - 1, range.vl + 3);
  const slots: number[] = [];
  if (layout) for (let i = frameFrom; i <= frameTo; i++) slots.push(i);
  const canUndo = undoStack.current.length > 0;
  const canRedo = redoStack.current.length > 0;
  const currentObjs = cache.current.get(currentKey) ?? [];
  void annTick;

  return (
    <div className="h-[100dvh] flex flex-col bg-[hsl(221_40%_8%)]">
      {/* Header */}
      <header className="shrink-0 h-14 flex items-center gap-2 px-3 border-b border-border bg-[hsl(221_46%_7%)]">
        <button data-testid="button-back" onClick={back} className="h-9 px-2.5 rounded-lg hover:bg-secondary flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
          <ArrowRight className="size-4" /><span className="hidden sm:inline"><L ar="المكتبة" en="Library" inline /></span>
        </button>
        <div className="w-px h-6 bg-border" />
        <div className="min-w-0 flex items-center gap-2.5">
          <span className={cn('size-7 shrink-0 rounded-md grid place-items-center', meta?.kind === 'pdf' ? 'bg-[hsl(41_45%_20%)] text-[hsl(var(--gold))]' : 'bg-[hsl(184_50%_16%)] text-[hsl(184_50%_62%)]')}>
            {meta?.kind === 'note' ? <PenLine className="size-3.5" /> : <FileText className="size-3.5" />}
          </span>
          <div className="min-w-0">
            <h1 data-testid="text-doc-title" className="text-sm font-semibold truncate max-w-[30vw]">{meta?.title ?? '…'}</h1>
            <SaveBadge state={saveState} error={saveError} onRetry={() => flush()} />
          </div>
        </div>

        <div className="flex-1" />

        {/* page nav */}
        <div className="flex items-center gap-1 bg-secondary/60 rounded-lg p-0.5" role="navigation" aria-label={t('التنقل بين الصفحات', 'Page navigation')}>
          <IconBtn testId="button-prev-page" label={t('الصفحة السابقة', 'Previous page') + hint('prevPage')} onClick={() => goPage(page - 1)} disabled={page <= 1}><ChevronRight className="size-4" /></IconBtn>
          <form onSubmit={(e) => { e.preventDefault(); const n = parseInt(pageInput, 10); if (!Number.isNaN(n)) goPage(n); else setPageInput(String(page)); (e.currentTarget.querySelector('input') as HTMLInputElement | null)?.blur(); }} className="flex items-center gap-1 text-sm font-mono-num">
            <input data-testid="input-page-number" aria-label={t('رقم الصفحة', 'Page number')} inputMode="numeric" value={pageInput} onChange={(e) => setPageInput(e.target.value.replace(/[^0-9]/g, ''))} onFocus={(e) => e.currentTarget.select()} onBlur={() => setPageInput(String(page))} className="w-11 h-7 text-center rounded bg-background border border-input outline-none focus:border-ring" />
            <span data-testid="text-page-count" className="text-muted-foreground px-0.5">/ {pageCount}</span>
          </form>
          <IconBtn testId="button-next-page" label={t('الصفحة التالية', 'Next page') + hint('nextPage')} onClick={() => goPage(page + 1)} disabled={page >= pageCount}><ChevronLeft className="size-4" /></IconBtn>
          {meta?.kind === 'note' && <IconBtn testId="button-add-page" label={t('إضافة صفحة', 'Add page')} onClick={addNotePage}><FilePlus2 className="size-4" /></IconBtn>}
        </div>

        <div className="flex items-center gap-0.5 bg-secondary/60 rounded-lg p-0.5">
          <IconBtn testId="button-zoom-out" label={t('تصغير (Ctrl -)', 'Zoom out')} onClick={() => zoomBy(1 / 1.15)}><Minus className="size-4" /></IconBtn>
          <span data-testid="text-zoom" className="w-11 text-center text-xs font-mono-num hidden sm:inline">{Math.round(zoom * 100)}%</span>
          <IconBtn testId="button-zoom-in" label={t('تكبير (Ctrl +)', 'Zoom in')} onClick={() => zoomBy(1.15)}><Plus className="size-4" /></IconBtn>
          <IconBtn testId="button-fit-width" label={t('ملاءمة العرض (Ctrl 0)', 'Fit width')} active={fit === 'width'} onClick={() => setFit('width')}><StretchHorizontal className="size-4" /></IconBtn>
          <IconBtn testId="button-fit-page" label={t('ملاءمة الصفحة', 'Fit page')} active={fit === 'page'} onClick={() => setFit('page')}><Maximize className="size-4" /></IconBtn>
        </div>

        <div className="flex items-center gap-1">
          <button
            data-testid="button-toggle-whiteboard"
            onClick={() => setLayer((l) => (l === 'page' ? 'board' : 'page'))}
            aria-pressed={layer === 'board'}
            className={cn('h-9 px-3 rounded-lg text-sm flex items-center gap-1.5 transition-colors border', layer === 'board' ? 'bg-[hsl(var(--gold))] text-[hsl(220_45%_10%)] border-transparent' : 'border-border hover:bg-secondary')}
            title={t('السبورة', 'Whiteboard') + hint('toggleBoard')}
          >
            <Presentation className="size-4" />
            <span className="hidden lg:inline">{layer === 'board' ? t('العودة للصفحة', 'Back to page') : t('سبورة بيضاء', 'Whiteboard')}</span>
          </button>
          {layer === 'board' && (
            <IconBtn testId="button-toggle-overlay" label={t('إظهار الصفحة بشفافية خلف السبورة', 'Translucent page overlay')} active={overlay} onClick={() => setOverlay((v) => !v)}><Layers className="size-4" /></IconBtn>
          )}
          <IconBtn testId="button-open-calculator" label={t('الآلة الحاسبة', 'Calculator') + hint('calculator')} active={calc.open} onClick={calc.toggle}><CalcIcon className="size-4" /></IconBtn>
          <IconBtn testId="button-header-presenter" label={t('مؤشر العرض', 'Presenter pointer') + hint('toggleLaser')} active={presenterOn} onClick={togglePresenter}><Crosshair className="size-4" /></IconBtn>
          <IconBtn testId="button-header-toggle-files" label={t('إظهار / إخفاء ملفات المكتبة', 'Show / hide file sidebar') + hint('toggleFiles')} active={filesOpen} expanded={filesOpen} onClick={() => setFilesOpen((v) => !v)}><PanelRight className="size-4" /></IconBtn>
          <IconBtn testId="button-header-fullscreen" label={(isFs ? t('الخروج من ملء الشاشة', 'Exit fullscreen') : t('ملء الشاشة', 'Fullscreen')) + hint('fullscreen')} active={isFs} onClick={toggleFullscreen}>{isFs ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}</IconBtn>
          <IconBtn testId="button-open-shortcuts" label={t('الاختصارات والريموت', 'Shortcuts & remote')} onClick={() => setShortcutsOpen(true)}><Keyboard className="size-4" /></IconBtn>
        </div>
      </header>

      {renderError && (
        <div className="shrink-0 flex items-center gap-2 px-4 py-2 text-sm bg-[hsl(5_45%_16%)] text-[hsl(5_70%_80%)]">
          <AlertTriangle className="size-4" /> <span data-testid="text-render-error">{t('خطأ في عرض الصفحة', 'Render error')}: {renderError}</span>
          <button className="ms-auto underline" onClick={() => setRenderError(null)}>{t('إخفاء', 'Dismiss')}</button>
        </div>
      )}

      {/* Continuous canvas area */}
      <div className="relative flex-1 min-h-0">
        <div ref={containerRef} onScroll={onScroll} {...surfaceHandlers} style={{ touchAction: presenterOn ? 'pan-y' : 'none', cursor: surfaceCursor }} className={cn('absolute inset-0 overflow-auto', presenterOn && 'select-none [&_*]:!cursor-[inherit]')} data-testid="workspace-scroll" data-input-mode={inputMode} data-presenter={presenterOn ? (dotVisible ? 'on' : 'hidden') : 'off'}>
          {!layout ? (
            <div className="p-7 flex flex-col items-center gap-7">
              {[0, 1].map((i) => <div key={i} className="w-[min(640px,90%)] aspect-[1/1.414] rounded-sm shimmer bg-[hsl(218_30%_14%)]" />)}
            </div>
          ) : (
            <div dir="ltr" className="relative" style={{ height: layout.total, width: innerW }}>
              {slots.map((i) => {
                const n = i + 1;
                const k = annKey(docId, layer, n);
                const live = i >= rf && i <= rl;
                const objs = cache.current.get(k);
                const sz = sizes![i];
                return (
                  <PageSlot
                    key={`${layer}-${n}`}
                    n={n}
                    annK={k}
                    top={layout.tops[i]}
                    left={Math.round((innerW - layout.ws[i]) / 2)}
                    cssW={layout.ws[i]}
                    cssH={layout.hs[i]}
                    pageW={sz.w}
                    pageH={sz.h}
                    zoom={zoom}
                    layer={layer}
                    kind={meta!.kind}
                    paper={meta!.paper ?? 'grid'}
                    pdf={pdf}
                    live={live}
                    current={n === page}
                    overlay={overlay}
                    objects={objs}
                    overlayObjs={layer === 'board' && overlay ? cache.current.get(annKey(docId, 'page', n)) : undefined}
                    tool={prefs.tool}
                    inputMode={inputMode}
                    presenter={presenterOn}
                    brush={prefs.brush}
                    color={activeColor}
                    width={strokeWidth}
                    textSize={textSize}
                    selected={sel.key === k ? sel.ids : EMPTY}
                    onCommit={commit}
                    onSelect={onSelect}
                    onError={setRenderError}
                    onSize={reportSize}
                    boardLabel={t(`سبورة الصفحة ${n}`, `Board for page ${n}`)}
                  />
                );
              })}
            </div>
          )}
        </div>

        {filesOpen && (
          <aside data-testid="files-sidebar" aria-label={t('ملفات المكتبة', 'Library files')} className="absolute inset-y-0 end-0 z-[35] w-[min(20rem,calc(100vw-1rem))] flex flex-col border-s border-border bg-[hsl(221_44%_9%/0.98)] shadow-2xl backdrop-blur-md">
            <div className="flex items-center gap-2 p-3 border-b border-border">
              <FolderOpen className="size-4 text-[hsl(var(--gold))]" />
              <h2 className="font-semibold text-sm flex-1">{t('ملفات المكتبة', 'Library files')}</h2>
              <button type="button" data-testid="button-close-files-sidebar" aria-label={t('إغلاق قائمة الملفات', 'Close file list')} onClick={() => setFilesOpen(false)} className="size-8 grid place-items-center rounded-lg hover:bg-secondary"><X className="size-4" /></button>
            </div>
            <label className="p-3 pb-2">
              <span className="sr-only">{t('ابحث في الملفات', 'Search files')}</span>
              <input data-testid="input-sidebar-file-search" value={fileQuery} onChange={(e) => setFileQuery(e.target.value)} placeholder={t('ابحث في ملفاتك…', 'Search your files…')} className="w-full h-9 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-ring" />
            </label>
            <div className="min-h-0 flex-1 overflow-y-auto p-2">
              {libraryDocs.filter((d) => d.title.toLocaleLowerCase().includes(fileQuery.trim().toLocaleLowerCase())).map((d) => (
                <button key={d.id} type="button" data-testid={`sidebar-file-${d.id}`} onClick={() => navigate(`/document/${encodeURIComponent(d.id)}`)}
                  className={cn('w-full min-h-12 flex items-center gap-2 rounded-lg p-2 text-start hover:bg-secondary transition-colors', d.id === docId && 'bg-[hsl(var(--petrol)/0.22)] ring-1 ring-[hsl(var(--petrol)/0.55)]')}>
                  <span className={cn('size-8 shrink-0 grid place-items-center rounded-md', d.kind === 'pdf' ? 'bg-[hsl(41_45%_20%)] text-[hsl(var(--gold))]' : 'bg-[hsl(184_50%_16%)] text-[hsl(184_50%_62%)]')}>
                    {d.kind === 'pdf' ? <FileText className="size-4" /> : <PenLine className="size-4" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{d.title}</span>
                    <span className="block text-[11px] text-muted-foreground">{d.kind === 'pdf' ? 'PDF' : t('ملاحظة', 'Note')} · {d.pageCount} {t('صفحات', 'pages')}</span>
                  </span>
                </button>
              ))}
              {libraryDocs.filter((d) => d.title.toLocaleLowerCase().includes(fileQuery.trim().toLocaleLowerCase())).length === 0 && (
                <p data-testid="empty-files-sidebar" className="p-5 text-center text-sm text-muted-foreground">{libraryDocs.length ? t('لا توجد ملفات مطابقة للبحث.', 'No matching files.') : t('مكتبتك فارغة. ارجع للمكتبة لاستيراد ملف PDF.', 'Your library is empty. Return to the library to import a PDF.')}</p>
              )}
            </div>
            <button type="button" data-testid="button-sidebar-library" onClick={() => navigate('/')} className="m-3 mt-1 h-9 rounded-lg bg-secondary text-sm hover:bg-secondary/80">{t('فتح المكتبة كاملة', 'Open full library')}</button>
          </aside>
        )}

        {meta && (
          <FloatingToolbar
            inputMode={inputMode}
            onInputMode={changeMode}
            tool={prefs.tool}
            brush={prefs.brush}
            shape={prefs.shape}
            color={activeColor}
            palette={palette}
            level={prefs.level}
            widths={widths}
            selCount={sel.ids.length}
            canUndo={canUndo}
            canRedo={canRedo}
            canClear={currentObjs.length > 0}
            clearLabel={layer === 'board' ? t(`مسح سبورة الصفحة ${page}`, `Clear board ${page}`) : t(`مسح تعليقات الصفحة ${page}`, `Clear marks on page ${page}`)}
            state={tb}
            onState={setTb}
            onTool={setTool}
            onBrush={pickBrush}
            onShape={(s) => setTool(s)}
            onColor={pickColor}
            onLevel={pickLevel}
            onUndo={undo}
            onRedo={redo}
            onDelete={deleteSelected}
            onClear={() => { commit(currentKey, []); setSel({ key: '', ids: [] }); }}
            keys={keys}
            presenterOn={presenterOn}
            dotVisible={dotVisible}
            onTogglePresenter={() => setPresenterOn((v) => { if (!v) remote.setPresenter({ visible: true }); return !v; })}
            onToggleDot={() => remote.setPresenter({ visible: !dotVisible })}
            fullscreen={isFs}
            onFullscreen={toggleFullscreen}
            onOpenSettings={() => setShortcutsOpen(true)}
            filesOpen={filesOpen}
            onToggleFiles={() => setFilesOpen((v) => !v)}
          />
        )}
        <PresenterPointer surfaceRef={containerRef} cfg={remote.presenter} active={presenterOn} />
        <ShortcutSettingsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />

        {layout && (
          <div aria-live="polite" data-testid="text-current-page" className="pointer-events-none absolute bottom-4 start-4 z-20 h-8 px-3 rounded-full flex items-center gap-2 text-xs bg-[hsl(221_46%_8%/0.9)] border border-[hsl(218_30%_22%)] text-muted-foreground shadow-[var(--shadow-md)]">
            <span className={cn('size-1.5 rounded-full', layer === 'board' ? 'bg-[hsl(var(--gold))]' : 'bg-[hsl(var(--petrol))]')} />
            {layer === 'board' ? t('سبورة', 'Board') : t('صفحة', 'Page')}
            <span className="font-mono-num text-foreground">{page}</span>
            <span className="opacity-60">/ <span className="font-mono-num">{pageCount}</span></span>
            <span data-testid="status-input-mode" className="border-s border-border ps-2 font-semibold text-[hsl(var(--gold))]">
              {inputMode === 'scroll' ? 'SCROLL · تمرير' : 'WRITE · كتابة'}{keys.toggleMode && <span className="opacity-60 font-mono-num"> [{keys.toggleMode}]</span>}
            </span>
            {presenterOn && (
              <span data-testid="status-presenter" className="border-s border-border ps-2 font-semibold text-[hsl(5_75%_68%)] flex items-center gap-1">
                <Crosshair className="size-3" />{dotVisible ? t('مؤشر العرض', 'Pointer') : t('المؤشر مخفي', 'Pointer hidden')}
                {keys.toggleLaser && <span className="opacity-60 font-mono-num">[{keys.toggleLaser}]</span>}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

const EMPTY: string[] = [];

interface SlotProps {
  inputMode: InputMode; presenter: boolean;
  n: number; annK: string; top: number; left: number; cssW: number; cssH: number; pageW: number; pageH: number; zoom: number;
  layer: Layer; kind: DocMeta['kind']; paper: string; pdf: PDFDocumentProxy | null; live: boolean; current: boolean; overlay: boolean;
  objects: AnnObj[] | undefined; overlayObjs: AnnObj[] | undefined;
  tool: Tool; brush: Brush; color: string; width: number; textSize: number; selected: string[];
  onCommit: (k: string, next: AnnObj[]) => void; onSelect: (k: string, ids: string[]) => void;
  onError: (m: string) => void; onSize: (p: number, w: number, h: number) => void; boardLabel: string;
}

/**
 * One page slot. Far slots render only a frame; "live" slots (visible +-1)
 * mount the PDF canvas and the interactive annotation layer.
 */
const PageSlot = memo(function PageSlot(p: SlotProps) {
  const { annK, onCommit, onSelect } = p;
  const commitHere = useCallback((next: AnnObj[]) => onCommit(annK, next), [annK, onCommit]);
  const selectHere = useCallback((ids: string[]) => onSelect(annK, ids), [annK, onSelect]);

  const background = p.kind === 'note'
    ? <div className={cn('absolute inset-0', `paper-${p.paper}`)} style={{ ['--rule' as string]: `${(p.paper === 'lined' ? 26 : 18) * p.zoom}px` }} />
    : p.live && p.pdf
      ? <PdfCanvas pdf={p.pdf} pageNumber={p.n} scale={p.zoom} onError={p.onError} onSize={p.onSize} />
      : <div className="absolute inset-0 bg-[hsl(40_20%_93%)]" />;

  return (
    <div
      data-testid={`page-slot-${p.n}`}
      data-page={p.n}
      aria-label={`${p.layer === 'board' ? 'سبورة' : 'صفحة'} ${p.n}`}
      className={cn('absolute rounded-[2px] shadow-[0_18px_50px_-18px_hsl(222_60%_2%/0.9),0_0_0_1px_hsl(220_30%_30%/0.4)]',
        p.layer === 'board' && 'ring-1 ring-[hsl(var(--gold)/0.6)]',
        p.current && 'shadow-[0_18px_50px_-18px_hsl(222_60%_2%/0.9),0_0_0_1px_hsl(var(--petrol)/0.7)]')}
      style={{ top: p.top, left: p.left, width: p.cssW, height: p.cssH, contain: 'layout' }}
    >
      <div className="absolute inset-0 overflow-hidden" data-testid={p.current ? 'page-surface' : undefined}>
        {p.layer === 'page' ? background : (
          <>
            <div className="absolute inset-0 bg-[hsl(40_30%_99%)]" />
            {p.overlay && (
              <div className="absolute inset-0 opacity-[0.22] pointer-events-none">
                {background}
                {p.overlayObjs && <StaticAnnotations objects={p.overlayObjs} w={p.pageW} h={p.pageH} />}
              </div>
            )}
          </>
        )}
        {p.live && p.objects ? (
          <AnnotationLayer
            key={`${annK}-${p.inputMode}-${p.presenter ? 'ptr' : 'ink'}`}
            objects={p.objects}
            pageW={p.pageW}
            pageH={p.pageH}
            scale={p.zoom}
            tool={p.tool}
            brush={p.brush}
            color={p.color}
            width={p.width}
            textSize={p.textSize}
            selected={p.selected}
            interactive={p.inputMode === 'write' && !p.presenter}
            onSelect={selectHere}
            onCommit={commitHere}
          />
        ) : p.objects ? <StaticAnnotations objects={p.objects} w={p.pageW} h={p.pageH} /> : null}
        {p.live && !p.objects && (
          <div className="absolute top-2 start-2 text-[11px] px-2 py-1 rounded bg-[hsl(220_40%_14%/0.8)] text-muted-foreground flex items-center gap-1"><Loader2 className="size-3 animate-spin" />تحميل التعليقات</div>
        )}
      </div>
      <div dir="rtl" className={cn('absolute -bottom-6 inset-x-0 flex justify-center text-[11px] font-mono-num pointer-events-none', p.current ? 'text-[hsl(var(--gold))]' : 'text-[hsl(216_16%_45%)]')}>
        {p.layer === 'board' ? <span className="flex items-center gap-1"><Presentation className="size-3" />{p.boardLabel}</span> : p.n}
      </div>
    </div>
  );
});

function IconBtn({ children, label, onClick, disabled, active, testId, expanded }: { children: React.ReactNode; label: string; onClick: () => void; disabled?: boolean; active?: boolean; testId: string; expanded?: boolean }) {
  return (
    <button type="button" data-testid={testId} title={label} aria-label={label} aria-expanded={expanded} onClick={onClick} disabled={disabled}
      className={cn('size-8 grid place-items-center rounded-md transition-colors disabled:opacity-30 disabled:pointer-events-none',
        active ? 'bg-primary/90 text-primary-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-secondary')}>
      {children}
    </button>
  );
}

function SaveBadge({ state, error, onRetry }: { state: SaveState; error: string | null; onRetry: () => void }) {
  const { t } = useSettings();
  if (state === 'error' || error) {
    return (
      <div data-testid="status-save" className="flex items-center gap-1.5 text-[11px] text-[hsl(5_70%_70%)]">
        <AlertTriangle className="size-3" /><span className="truncate max-w-[200px]">{t('فشل الحفظ', 'Save failed')}: {error}</span>
        <button data-testid="button-retry-save" onClick={onRetry} className="underline">{t('أعد المحاولة', 'Retry')}</button>
      </div>
    );
  }
  return (
    <div data-testid="status-save" className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
      {state === 'saving' || state === 'dirty'
        ? <><span className="size-1.5 rounded-full bg-[hsl(var(--gold))] pulse-dot" />{t('جارٍ الحفظ محلياً…', 'Saving locally…')}</>
        : <><Check className="size-3 text-[hsl(184_50%_55%)]" />{state === 'saved' ? t('حُفظ على هذا الجهاز', 'Saved on this device') : t('محفوظ محلياً', 'Stored locally')}</>}
    </div>
  );
}
