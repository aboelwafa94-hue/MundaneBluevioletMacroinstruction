import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useParams } from 'wouter';
import {
  AlertTriangle, ArrowRight, Calculator as CalcIcon, Check, ChevronLeft, ChevronRight, Circle, Eraser, FilePlus2,
  Highlighter, Layers, Loader2, Maximize, Minus, MousePointer2, MoveUpRight, PenLine, Plus, Redo2, RotateCcw,
  Square, StretchHorizontal, Trash2, Type, Undo2, Presentation, FileText,
} from 'lucide-react';
import { PdfCanvas } from '@/components/pdf-canvas';
import { AnnotationLayer, StaticAnnotations } from '@/components/annotation-layer';
import { useCalculator } from '@/components/calculator';
import { annKey, getAnnotations, getBlob, getDoc, saveAnnotationBatch, updateDoc, type DocMeta, type Layer } from '@/lib/db';
import { openPdf, friendlyPdfError, type PDFDocumentProxy } from '@/lib/pdf';
import { HIGHLIGHT_COLORS, INK_COLORS, SIZE_LEVELS, type AnnObj, type Tool } from '@/lib/annotations';
import { isTypingTarget, L, readJSON, useSettings, writeJSON } from '@/lib/settings';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

const NOTE_SIZE = { w: 595, h: 842 };
type SaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';
interface ToolPrefs { tool: Tool; ink: string; hl: string; level: number }
const PREFS_KEY = 'aew:tools';

const TOOLS: Array<{ id: Tool; icon: typeof PenLine; ar: string; en: string; key: string }> = [
  { id: 'select', icon: MousePointer2, ar: 'تحديد (لاسو)', en: 'Select / lasso', key: 'S' },
  { id: 'pen', icon: PenLine, ar: 'قلم', en: 'Pen', key: 'P' },
  { id: 'highlight', icon: Highlighter, ar: 'قلم تظليل', en: 'Highlighter', key: 'H' },
  { id: 'eraser', icon: Eraser, ar: 'ممحاة', en: 'Eraser', key: 'E' },
  { id: 'text', icon: Type, ar: 'نص', en: 'Text', key: 'T' },
  { id: 'line', icon: Minus, ar: 'خط', en: 'Line', key: 'L' },
  { id: 'arrow', icon: MoveUpRight, ar: 'سهم', en: 'Arrow', key: 'A' },
  { id: 'rect', icon: Square, ar: 'مستطيل', en: 'Rectangle', key: 'R' },
  { id: 'ellipse', icon: Circle, ar: 'شكل بيضاوي', en: 'Ellipse', key: 'O' },
];

export default function Workspace() {
  const params = useParams<{ id: string }>();
  const docId = params.id ?? '';
  const [, navigate] = useLocation();
  const { t } = useSettings();
  const calc = useCalculator();

  const [meta, setMeta] = useState<DocMeta | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [pageSize, setPageSize] = useState<{ w: number; h: number } | null>(null);
  const [layer, setLayer] = useState<Layer>('page');
  const [overlay, setOverlay] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [fit, setFit] = useState<'width' | 'page' | null>('width');
  const [renderError, setRenderError] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<ToolPrefs>(() => readJSON(PREFS_KEY, { tool: 'pen', ink: INK_COLORS[0], hl: HIGHLIGHT_COLORS[0], level: 1 }));
  const [objects, setObjects] = useState<AnnObj[]>([]);
  const [annLoading, setAnnLoading] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);
  const [overlayObjs, setOverlayObjs] = useState<AnnObj[]>([]);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [, setHistTick] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });

  useEffect(() => writeJSON(PREFS_KEY, prefs), [prefs]);

  /* ---------- load document ---------- */
  useEffect(() => {
    let alive = true;
    let task: ReturnType<typeof openPdf> | null = null;
    setMeta(null); setPdf(null); setLoadError(null); setPageSize(null);
    (async () => {
      try {
        const m = await getDoc(docId);
        if (!alive) return;
        if (!m) { setLoadError('لم يتم العثور على هذا الملف في المكتبة المحلية'); return; }
        setMeta(m);
        const startPage = Math.min(Math.max(1, m.lastPage || 1), m.pageCount);
        setPage(startPage);
        updateDoc(docId, { openedAt: Date.now() }, true).catch(() => undefined);
        if (m.kind === 'pdf') {
          const blob = await getBlob(docId);
          if (!blob) throw new Error('بيانات ملف PDF مفقودة من التخزين المحلي');
          const buf = await blob.arrayBuffer();
          if (!alive) return;
          task = openPdf(buf);
          const doc = await task.promise;
          if (!alive) return;
          setPdf(doc);
        }
      } catch (e) {
        if (alive) setLoadError(friendlyPdfError(e));
      }
    })();
    return () => {
      alive = false;
      task?.destroy();
    };
  }, [docId]);

  /* ---------- page size ---------- */
  useEffect(() => {
    if (!meta) return;
    if (meta.kind === 'note') { setPageSize(NOTE_SIZE); return; }
    if (!pdf) return;
    let alive = true;
    pdf.getPage(page).then((p) => {
      if (!alive) return;
      const vp = p.getViewport({ scale: 1 });
      setPageSize({ w: Math.round(vp.width * 100) / 100, h: Math.round(vp.height * 100) / 100 });
    }).catch((e) => alive && setRenderError(friendlyPdfError(e)));
    return () => { alive = false; };
  }, [meta, pdf, page]);

  /* ---------- container size + fit ---------- */
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setBox({ w: entry.contentRect.width, h: entry.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [meta]);
  useEffect(() => {
    if (!fit || !pageSize || !box.w) return;
    const zw = (box.w - 48) / pageSize.w;
    const zp = Math.min(zw, (box.h - 48) / pageSize.h);
    setZoom(Math.max(0.2, Math.min(4, fit === 'width' ? Math.min(zw, 2.2) : zp)));
  }, [fit, pageSize, box]);

  const zoomBy = useCallback((f: number) => { setFit(null); setZoom((z) => Math.max(0.25, Math.min(4, Math.round(z * f * 100) / 100))); }, []);

  /* ---------- annotations: cache, history, durable autosave ---------- */
  const key = annKey(docId, layer, page);
  const keyRef = useRef(key);
  keyRef.current = key;
  const cache = useRef(new Map<string, AnnObj[]>());
  const objectsRef = useRef<AnnObj[]>([]);
  objectsRef.current = objects;
  const history = useRef(new Map<string, { undo: AnnObj[][]; redo: AnnObj[][] }>());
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
        // Restore unsaved entries unless newer edits superseded them.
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
    };
  }, []);

  // Load objects for the current page+layer.
  useEffect(() => {
    let alive = true;
    setSelected([]);
    const cached = cache.current.get(key);
    if (cached) { setObjects(cached); setAnnLoading(false); return; }
    setObjects([]);
    setAnnLoading(true);
    getAnnotations(key)
      .then((o) => {
        if (!alive) return;
        if (!cache.current.has(key)) cache.current.set(key, o);
        setObjects(cache.current.get(key)!);
      })
      .catch((e) => alive && setSaveError(`تعذر تحميل التعليقات: ${(e as Error).message}`))
      .finally(() => alive && setAnnLoading(false));
    flushRef.current();
    return () => { alive = false; };
  }, [key]);

  // Translucent overlay: page-layer marks under the whiteboard.
  useEffect(() => {
    if (layer !== 'board' || !overlay) return;
    const k = annKey(docId, 'page', page);
    const c = cache.current.get(k);
    if (c) { setOverlayObjs(c); return; }
    let alive = true;
    getAnnotations(k).then((o) => alive && setOverlayObjs(o)).catch(() => undefined);
    return () => { alive = false; };
  }, [layer, overlay, docId, page]);

  const apply = useCallback((k: string, next: AnnObj[]) => {
    cache.current.set(k, next);
    if (k === keyRef.current) setObjects(next);
    scheduleSave(k, next);
    setHistTick((n) => n + 1);
  }, [scheduleSave]);

  const commit = useCallback((next: AnnObj[]) => {
    const k = keyRef.current;
    const h = history.current.get(k) ?? { undo: [], redo: [] };
    h.undo.push(objectsRef.current);
    if (h.undo.length > 120) h.undo.shift();
    h.redo = [];
    history.current.set(k, h);
    apply(k, next);
  }, [apply]);

  const undo = useCallback(() => {
    const k = keyRef.current;
    const h = history.current.get(k);
    if (!h?.undo.length) return;
    h.redo.push(objectsRef.current);
    apply(k, h.undo.pop()!);
    setSelected([]);
  }, [apply]);
  const redo = useCallback(() => {
    const k = keyRef.current;
    const h = history.current.get(k);
    if (!h?.redo.length) return;
    h.undo.push(objectsRef.current);
    apply(k, h.redo.pop()!);
    setSelected([]);
  }, [apply]);
  const deleteSelected = useCallback(() => {
    if (!selected.length) return;
    const s = new Set(selected);
    commit(objectsRef.current.filter((o) => !s.has(o.id)));
    setSelected([]);
  }, [selected, commit]);

  const hist = history.current.get(key);
  const canUndo = !!hist?.undo.length;
  const canRedo = !!hist?.redo.length;

  /* ---------- page navigation & meta persistence ---------- */
  const pageCount = meta?.pageCount ?? 1;
  const goPage = useCallback((n: number) => {
    setPage((cur) => {
      const next = Math.min(Math.max(1, n), pageCount);
      return next === cur ? cur : next;
    });
  }, [pageCount]);
  useEffect(() => { setPageInput(String(page)); }, [page]);
  useEffect(() => {
    if (!meta) return;
    const tm = window.setTimeout(() => updateDoc(docId, { lastPage: page }, true).catch(() => undefined), 400);
    return () => window.clearTimeout(tm);
  }, [page, docId, meta]);
  useEffect(() => { containerRef.current?.scrollTo({ top: 0 }); }, [page, layer]);

  const addNotePage = async () => {
    if (!meta || meta.kind !== 'note') return;
    const n = meta.pageCount + 1;
    try {
      await updateDoc(docId, { pageCount: n });
      setMeta({ ...meta, pageCount: n });
      setPage(n);
    } catch (e) {
      setSaveError((e as Error).message);
    }
  };

  /* ---------- tool props ---------- */
  const group = prefs.tool === 'highlight' ? 'highlight' : prefs.tool === 'text' ? 'text' : ['line', 'arrow', 'rect', 'ellipse'].includes(prefs.tool) ? 'shape' : 'pen';
  const activeColor = prefs.tool === 'highlight' ? prefs.hl : prefs.ink;
  const strokeWidth = SIZE_LEVELS[group === 'text' ? 'pen' : group][prefs.level];
  const eraserWidth = [6, 12, 20, 32][prefs.level];
  const textSize = SIZE_LEVELS.text[prefs.level];
  const palette = prefs.tool === 'highlight' ? HIGHLIGHT_COLORS : INK_COLORS;

  const setTool = useCallback((tool: Tool) => { setPrefs((p) => ({ ...p, tool })); if (tool !== 'select') setSelected([]); }, []);
  const pickColor = (c: string) => {
    if (selected.length) {
      const s = new Set(selected);
      commit(objectsRef.current.map((o) => (s.has(o.id) ? { ...o, color: c } : o)));
    }
    setPrefs((p) => (p.tool === 'highlight' ? { ...p, hl: c } : { ...p, ink: c }));
  };
  const pickLevel = (lv: number) => {
    if (selected.length) {
      const s = new Set(selected);
      commit(objectsRef.current.map((o) => {
        if (!s.has(o.id)) return o;
        if (o.type === 'text') return { ...o, size: SIZE_LEVELS.text[lv] };
        if (o.type === 'highlight') return { ...o, width: SIZE_LEVELS.highlight[lv] };
        if (o.type === 'pen') return { ...o, width: SIZE_LEVELS.pen[lv] };
        return { ...o, width: SIZE_LEVELS.shape[lv] };
      }));
    }
    setPrefs((p) => ({ ...p, level: lv }));
  };

  /* ---------- keyboard ---------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;
      if ((e.target as HTMLElement)?.closest?.('[data-testid="calculator"]')) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); return; }
      if (mod && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); redo(); return; }
      if (mod && (k === '=' || k === '+')) { e.preventDefault(); zoomBy(1.15); return; }
      if (mod && k === '-') { e.preventDefault(); zoomBy(1 / 1.15); return; }
      if (mod && k === '0') { e.preventDefault(); setFit('width'); return; }
      if (mod && k === 's') { e.preventDefault(); flushRef.current(); return; }
      if (mod || e.altKey) return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && selected.length) { e.preventDefault(); deleteSelected(); return; }
      if (e.key === 'Escape') { setSelected([]); return; }
      if (e.key === 'PageDown' || e.key === 'ArrowLeft') { e.preventDefault(); goPage(page + 1); return; }
      if (e.key === 'PageUp' || e.key === 'ArrowRight') { e.preventDefault(); goPage(page - 1); return; }
      if (k === 'w') { setLayer((l) => (l === 'page' ? 'board' : 'page')); return; }
      const tl = TOOLS.find((x) => x.key.toLowerCase() === k);
      if (tl) setTool(tl.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo, zoomBy, selected, deleteSelected, goPage, page, setTool]);

  const onWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey) { e.preventDefault(); zoomBy(e.deltaY < 0 ? 1.08 : 1 / 1.08); }
  };
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const block = (e: WheelEvent) => { if (e.ctrlKey) e.preventDefault(); };
    el.addEventListener('wheel', block, { passive: false });
    return () => el.removeEventListener('wheel', block);
  }, [meta]);

  const back = async () => { await flush(); navigate('/'); };

  const pageW = pageSize?.w ?? NOTE_SIZE.w;
  const pageH = pageSize?.h ?? NOTE_SIZE.h;
  const cssW = Math.round(pageW * zoom);
  const cssH = Math.round(pageH * zoom);

  const pageBackground = useMemo(() => {
    if (!meta) return null;
    if (meta.kind === 'note') {
      return <div className={cn('absolute inset-0', `paper-${meta.paper ?? 'grid'}`)} style={{ ['--rule' as string]: `${(meta.paper === 'lined' ? 26 : 18) * zoom}px` }} />;
    }
    return pdf ? <PdfCanvas pdf={pdf} pageNumber={page} scale={zoom} onError={setRenderError} /> : <div className="absolute inset-0 shimmer bg-[hsl(40_20%_93%)]" />;
  }, [meta, pdf, page, zoom]);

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
            <h1 data-testid="text-doc-title" className="text-sm font-semibold truncate max-w-[34vw]">{meta?.title ?? '…'}</h1>
            <SaveBadge state={saveState} error={saveError} onRetry={() => flush()} />
          </div>
        </div>

        <div className="flex-1" />

        {/* page nav */}
        <div className="flex items-center gap-1 bg-secondary/60 rounded-lg p-0.5">
          <IconBtn testId="button-prev-page" label={t('الصفحة السابقة', 'Previous page')} onClick={() => goPage(page - 1)} disabled={page <= 1}><ChevronRight className="size-4" /></IconBtn>
          <form onSubmit={(e) => { e.preventDefault(); const n = parseInt(pageInput, 10); if (!Number.isNaN(n)) goPage(n); else setPageInput(String(page)); }} className="flex items-center gap-1 text-sm font-mono-num">
            <input data-testid="input-page-number" value={pageInput} onChange={(e) => setPageInput(e.target.value.replace(/[^0-9]/g, ''))} onBlur={() => setPageInput(String(page))} className="w-9 h-7 text-center rounded bg-background border border-input outline-none focus:border-ring" />
            <span className="text-muted-foreground px-0.5">/ {pageCount}</span>
          </form>
          <IconBtn testId="button-next-page" label={t('الصفحة التالية', 'Next page')} onClick={() => goPage(page + 1)} disabled={page >= pageCount}><ChevronLeft className="size-4" /></IconBtn>
          {meta?.kind === 'note' && <IconBtn testId="button-add-page" label={t('إضافة صفحة', 'Add page')} onClick={addNotePage}><FilePlus2 className="size-4" /></IconBtn>}
        </div>

        <div className="hidden md:flex items-center gap-0.5 bg-secondary/60 rounded-lg p-0.5">
          <IconBtn testId="button-zoom-out" label={t('تصغير', 'Zoom out')} onClick={() => zoomBy(1 / 1.15)}><Minus className="size-4" /></IconBtn>
          <span data-testid="text-zoom" className="w-12 text-center text-xs font-mono-num">{Math.round(zoom * 100)}%</span>
          <IconBtn testId="button-zoom-in" label={t('تكبير', 'Zoom in')} onClick={() => zoomBy(1.15)}><Plus className="size-4" /></IconBtn>
          <IconBtn testId="button-fit-width" label={t('ملاءمة العرض', 'Fit width')} active={fit === 'width'} onClick={() => setFit('width')}><StretchHorizontal className="size-4" /></IconBtn>
          <IconBtn testId="button-fit-page" label={t('ملاءمة الصفحة', 'Fit page')} active={fit === 'page'} onClick={() => setFit('page')}><Maximize className="size-4" /></IconBtn>
        </div>

        <div className="flex items-center gap-1">
          <button
            data-testid="button-toggle-whiteboard"
            onClick={() => setLayer((l) => (l === 'page' ? 'board' : 'page'))}
            className={cn('h-9 px-3 rounded-lg text-sm flex items-center gap-1.5 transition-colors border', layer === 'board' ? 'bg-[hsl(var(--gold))] text-[hsl(220_45%_10%)] border-transparent' : 'border-border hover:bg-secondary')}
            title={t('السبورة (W)', 'Whiteboard (W)')}
          >
            <Presentation className="size-4" />
            <span className="hidden lg:inline">{layer === 'board' ? t('العودة للصفحة', 'Back to page') : t('سبورة بيضاء', 'Whiteboard')}</span>
          </button>
          {layer === 'board' && (
            <IconBtn testId="button-toggle-overlay" label={t('إظهار الصفحة بشفافية خلف السبورة', 'Translucent page overlay')} active={overlay} onClick={() => setOverlay((v) => !v)}><Layers className="size-4" /></IconBtn>
          )}
          <IconBtn testId="button-open-calculator" label={t('الآلة الحاسبة (Alt+C)', 'Calculator (Alt+C)')} active={calc.open} onClick={calc.toggle}><CalcIcon className="size-4" /></IconBtn>
        </div>
      </header>

      {/* Tool strip */}
      <div className="shrink-0 border-b border-border bg-[hsl(220_42%_9%)] overflow-x-auto">
        <div className="flex items-center gap-2 px-3 h-12 min-w-max">
          <div className="flex items-center gap-0.5">
            {TOOLS.map((tl) => (
              <Tooltip key={tl.id}>
                <TooltipTrigger asChild>
                  <button
                    data-testid={`tool-${tl.id}`}
                    onClick={() => setTool(tl.id)}
                    aria-pressed={prefs.tool === tl.id}
                    className={cn('relative size-9 grid place-items-center rounded-lg transition-[background-color,color,transform] duration-150 active:scale-95',
                      prefs.tool === tl.id ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground hover:bg-secondary')}
                  >
                    <tl.icon className="size-[18px]" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom">{t(tl.ar, tl.en)} <span className="opacity-60 font-mono-num ms-1">{tl.key}</span></TooltipContent>
              </Tooltip>
            ))}
          </div>
          <Divider />
          <div className="flex items-center gap-1.5" aria-label={t('الألوان', 'Colors')}>
            {palette.map((c) => (
              <button key={c} data-testid={`color-${c.slice(1)}`} onClick={() => pickColor(c)} title={c}
                className={cn('size-6 rounded-full transition-transform duration-150 hover:scale-110 ring-offset-2 ring-offset-[hsl(220_42%_9%)]', activeColor === c && 'ring-2 ring-[hsl(var(--gold))]')}
                style={{ background: c, boxShadow: 'inset 0 0 0 1px hsl(0 0% 100% / .15)' }} />
            ))}
          </div>
          <Divider />
          <div className="flex items-center gap-0.5" aria-label={t('السماكة', 'Thickness')}>
            {[0, 1, 2, 3].map((lv) => (
              <button key={lv} data-testid={`size-${lv}`} onClick={() => pickLevel(lv)} title={t('السماكة', 'Thickness')}
                className={cn('size-8 grid place-items-center rounded-md transition-colors', prefs.level === lv ? 'bg-secondary text-foreground' : 'text-muted-foreground hover:bg-secondary/60')}>
                {prefs.tool === 'text'
                  ? <span className="font-semibold" style={{ fontSize: 10 + lv * 2.5 }}>ع</span>
                  : <span className="rounded-full bg-current" style={{ width: 4 + lv * 4, height: 4 + lv * 4 }} />}
              </button>
            ))}
          </div>
          <Divider />
          <IconBtn testId="button-undo" label={t('تراجع (Ctrl+Z)', 'Undo')} onClick={undo} disabled={!canUndo}><Undo2 className="size-4" /></IconBtn>
          <IconBtn testId="button-redo" label={t('إعادة (Ctrl+Y)', 'Redo')} onClick={redo} disabled={!canRedo}><Redo2 className="size-4" /></IconBtn>
          <IconBtn testId="button-delete-selection" label={t('حذف المحدد (Delete)', 'Delete selection')} onClick={deleteSelected} disabled={!selected.length}><Trash2 className="size-4" /></IconBtn>
          <button data-testid="button-clear-page" disabled={!objects.length} onClick={() => { commit([]); setSelected([]); }} className="h-8 px-2.5 rounded-md text-xs text-muted-foreground hover:text-foreground hover:bg-secondary disabled:opacity-35 disabled:pointer-events-none">
            {layer === 'board' ? t('مسح السبورة', 'Clear board') : t('مسح تعليقات الصفحة', 'Clear page marks')}
          </button>
          {selected.length > 0 && <span data-testid="text-selection-count" className="text-xs text-[hsl(var(--gold))] rise">{selected.length} {t('محدد', 'selected')}</span>}
          <div className="md:hidden flex items-center gap-0.5 ms-2">
            <IconBtn testId="button-zoom-out-m" label="-" onClick={() => zoomBy(1 / 1.15)}><Minus className="size-4" /></IconBtn>
            <IconBtn testId="button-zoom-in-m" label="+" onClick={() => zoomBy(1.15)}><Plus className="size-4" /></IconBtn>
          </div>
        </div>
      </div>

      {renderError && (
        <div className="shrink-0 flex items-center gap-2 px-4 py-2 text-sm bg-[hsl(5_45%_16%)] text-[hsl(5_70%_80%)]">
          <AlertTriangle className="size-4" /> <span data-testid="text-render-error">{t('خطأ في عرض الصفحة', 'Render error')}: {renderError}</span>
          <button className="ms-auto underline" onClick={() => setRenderError(null)}>{t('إخفاء', 'Dismiss')}</button>
        </div>
      )}

      {/* Canvas area */}
      <div ref={containerRef} onWheel={onWheel} className="flex-1 overflow-auto relative" data-testid="workspace-scroll">
        <div className="min-h-full flex items-start justify-center p-6" style={{ minWidth: cssW + 48 }}>
          {!meta || !pageSize ? (
            <div className="w-[min(640px,90%)] aspect-[1/1.414] rounded-sm shimmer bg-[hsl(218_30%_14%)]" />
          ) : (
            <div
              key={`${layer}`}
              className={cn('relative shrink-0 rounded-[2px] shadow-[0_18px_50px_-18px_hsl(222_60%_2%/0.9),0_0_0_1px_hsl(220_30%_30%/0.4)] rise', layer === 'board' && 'ring-1 ring-[hsl(var(--gold)/0.6)]')}
              style={{ width: cssW, height: cssH }}
              data-testid="page-surface"
            >
              {layer === 'page' ? pageBackground : (
                <>
                  <div className="absolute inset-0 bg-[hsl(40_30%_99%)]" />
                  {overlay && (
                    <div className="absolute inset-0 opacity-[0.22] pointer-events-none">
                      {pageBackground}
                      <StaticAnnotations objects={overlayObjs} w={pageW} h={pageH} />
                    </div>
                  )}
                </>
              )}
              <AnnotationLayer
                key={key}
                objects={objects}
                pageW={pageW}
                pageH={pageH}
                scale={zoom}
                tool={prefs.tool}
                color={activeColor}
                width={prefs.tool === 'eraser' ? eraserWidth : strokeWidth}
                textSize={textSize}
                selected={selected}
                interactive={!annLoading}
                onSelect={setSelected}
                onCommit={commit}
              />
              {annLoading && <div className="absolute top-2 start-2 text-[11px] px-2 py-1 rounded bg-[hsl(220_40%_14%/0.8)] text-muted-foreground flex items-center gap-1"><Loader2 className="size-3 animate-spin" />{t('تحميل التعليقات', 'Loading marks')}</div>}
              {layer === 'board' && (
                <div className="absolute -top-6 end-0 text-[11px] text-[hsl(var(--gold))] flex items-center gap-1"><Presentation className="size-3" /> {t(`سبورة الصفحة ${page}`, `Board for page ${page}`)}</div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Divider() { return <div className="w-px h-6 bg-border mx-1" />; }

function IconBtn({ children, label, onClick, disabled, active, testId }: { children: React.ReactNode; label: string; onClick: () => void; disabled?: boolean; active?: boolean; testId: string }) {
  return (
    <button type="button" data-testid={testId} title={label} aria-label={label} onClick={onClick} disabled={disabled}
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
