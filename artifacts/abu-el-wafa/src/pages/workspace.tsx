import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocation, useParams } from 'wouter';
import {
  AlertTriangle, ArrowLeft, ArrowLeftRight, ArrowRight, ArrowUpDown, Calculator as CalcIcon, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Eye, EyeOff, FilePlus2, BookOpen, Crop, ShieldCheck, Expand,
  Layers, Loader2, Maximize, Minus, Move, Crosshair, Keyboard, Maximize2, Minimize2, PenLine, Hand, Plus, RotateCcw, Ruler, StretchHorizontal, Presentation, FileText, PanelBottom, PanelLeft, PanelRight, PanelTop, FolderOpen, PictureInPicture2, Settings2, X, MoveVertical, MoreHorizontal, SlidersHorizontal,
} from 'lucide-react';
import { PdfCanvas } from '@/components/pdf-canvas';
import { PptxSlideCanvas } from '@/components/pptx-slide-canvas';
import { PptxDocumentActions } from '@/components/pptx-document-actions';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { AnnotationLayer, StaticAnnotations } from '@/components/annotation-layer';
import { DEFAULT_TOOLBAR, DEFAULT_TOOLBAR_PRESENTATION, FloatingToolbar, normalizeToolbarPresentation, type PenPreset, type ToolbarPresentation, type ToolbarState } from '@/components/floating-toolbar';
import { PresenterPointer } from '@/components/presenter-pointer';
import { QuickControlCenter } from '@/components/quick-control-center';
import { PageSettingsPanel } from '@/components/page-settings-panel';
import { GeometryToolOverlay, GeometryToolPanel, type GeometryToolState } from '@/components/geometry-tools';
import { ExamCardOverlay, SolutionCoverOverlay, TeachingSelectionOverlay, type TeachingSelection, type TeachingSelectionMode } from '@/components/pdf-teaching-overlays';
import { ACTIONS, useActionHandlers, useRemote, type ActionId } from '@/lib/remote';
import { useCalculator } from '@/components/calculator';
import {
  annKey, clearPresentationAnnotations, getAnnotations, getBlob, getDoc, getWhiteboardPages, getWhiteboardProject, hasPresentationAnnotationRecovery,
  listDocs, onLibraryChange, restorePresentationAnnotations, saveAnnotationBatch, saveWhiteboardAsset, saveWhiteboardPage, uid, updateDoc, type DocMeta, type Layer,
} from '@/lib/db';
import { friendlyPdfError, getPdfRuntimeInfo, type PDFDocumentProxy } from '@/lib/pdf';
import { acquirePdfDocument, type PdfDocumentLease } from '@/lib/pdf-document-cache';
import { friendlyPptxError, openPptxRenderer, pptxPageDimensions } from '@/lib/pptx';
import { downloadLocalFile } from '@/lib/local-file-download';
import { safePptxDownloadName } from '@/lib/pptx-file-policy.mjs';
import type { PptxRenderer } from 'pptx-browser';
import { beginPdfTiming, cancelPdfTiming, finishPdfTiming } from '@/lib/pdf-performance';
import {
  BRUSHES, BRUSH_WIDTHS, HIGHLIGHT_COLORS, INK_COLORS, SIZE_LEVELS, type AnnObj, type Brush, type EraserMode, type ShapeTool, type Tool,
} from '@/lib/annotations';
import { isTypingTarget, readJSON, useSettings, writeJSON, type BoardBackground } from '@/lib/settings';
import { openOrCreatePdfWhiteboard, openPdfLessonPage, saveWhiteboardSnapshot } from '@/lib/whiteboard-storage';
import type { BoardExamCard, BoardImage, SolutionCover, WhiteboardPage } from '@/lib/whiteboard-model';
import { cropRectFromSelection, normalizeExamCard } from '@/lib/teaching-tools.mjs';
import { colorValueType, inspectAndPreserveInvalidColors, isSupportedStoredColor, normalizeStoredColor } from '@/lib/color-safety.js';
import { normalizeToolPreferences, type ToolPreferences } from '@/lib/tool-preferences';
import { DEFAULT_QUICK_COLORS, normalizeQuickColors, QUICK_COLORS_KEY } from '@/lib/quick-colors';
import { recordPdfImportFailure, recordPdfRuntimeEvent } from '@/lib/pdf-runtime-diagnostics';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { useInputMode, type InputMode } from '@/hooks/use-input-mode';
import { resolveArrowNavigation, shouldIgnoreGlobalDocumentKeys } from '@/lib/air-keyboard-navigation.mjs';
import { splitRatioFromPointer } from '@/lib/split-divider-ratio.mjs';
import { DEFAULT_PEN_SETTINGS, PEN_SETTINGS_KEY, normalizePenSettings, type PenSettings, type PressureCapability } from '@/lib/pen-settings';
import {
  DEFAULT_SMART_SHAPE_SETTINGS, normalizeSmartShapeSettings, SMART_SHAPE_SETTINGS_KEY,
  type SmartShapeSettings,
} from '@/lib/smart-shape-settings';
import { gestureBoost, gestureBurst, scrollGain, useScrollSettings } from '@/lib/scroll-settings';
import {
  clampInputModeButtonPosition, INPUT_MODE_BUTTON_POSITION_KEY, readInputModeButtonPosition,
  writeInputModeButtonPosition, type InputModeButtonPosition, type TactGestureAction,
} from '@/lib/tact-input-shortcuts';
import { useTactInputShortcutSettings } from '@/lib/tact-input-shortcuts-store';
import {
  DEFAULT_PAGE_SETTINGS, normalizePageSettings, readDocumentPageSettings, saveDefaultPageSettings, saveDocumentPageSettings,
  type PageSettings,
} from '@/lib/page-settings';
import { defaultFullscreenFitMode, fullscreenPageFrame, type FullscreenFitMode } from '@/lib/fullscreen-page-frame';
import { DEFAULT_SMART_DOCK, normalizeSmartDock, SMART_DOCK_KEY, type SmartDockConfig } from '@/lib/smart-dock-settings';
import { MainToolbarCustomizer, DEFAULT_MAIN_TOOLBAR_ITEMS, type MainToolbarItem } from '@/components/main-toolbar-customizer';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const NOTE_SIZE = { w: 595, h: 842 };
const GAP = 30;
type Size = { w: number; h: number };
type SaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';
interface DocumentViewState { page: number; zoom: number; fit: 'width' | 'page' | null; layer: Layer; overlay: boolean; scrollTop: number; scrollLeft?: number; anchorPage?: number; anchorOffset?: number; prefs: ToolPrefs }
type ToolPrefs = ToolPreferences;
const PREFS_KEY = 'aew:tools';
const TB_KEY = 'aew:toolbar';
const TB_PRESENTATION_KEY = 'aew:toolbar-presentation';
const PEN_PRESETS_KEY = 'aew:pen-presets';
const ACTIVE_PEN_PRESET_KEY = 'aew:active-pen-preset';
const READER_CONTROLS_KEY = 'aew:reader-controls';
const MULTI_WORKSPACE_KEY = 'aew:multi-workspace';
const MAIN_TOOLBAR_KEY = 'aew:main-document-toolbar';
type ReaderControlsState = { collapsed: boolean; position: 'top-right' | 'bottom-right'; direction: 'left' | 'down' };
type WorkspaceMode = 'single' | 'split' | 'floating' | 'compare';
type WorkspacePane = 'primary' | 'secondary';
type WorkspaceLayoutState = {
  openIds: string[];
  primaryId: string;
  secondaryId: string | null;
  activePane: WorkspacePane;
  mode: WorkspaceMode;
  orientation: 'vertical' | 'horizontal';
  ratio: number;
  syncScroll: boolean;
  maximizedPane: WorkspacePane | null;
  floating: { x: number; y: number; width: number; height: number; opacity: number; pinned: boolean; hidden: boolean };
};
const DEFAULT_WORKSPACE_LAYOUT = (id: string): WorkspaceLayoutState => ({
  openIds: id ? [id] : [], primaryId: id, secondaryId: null, activePane: 'primary',
  mode: 'single', orientation: 'vertical', ratio: 0.5, syncScroll: false, maximizedPane: null,
  floating: { x: 90, y: 54, width: 470, height: 510, opacity: 96, pinned: false, hidden: false },
});
const DEFAULT_PREFS: ToolPrefs = {
  tool: 'pen', ink: INK_COLORS[0], hl: HIGHLIGHT_COLORS[0], level: 1, brush: 'pen', shape: 'line',
  eraserMode: 'stroke', highlightOpacity: 40,
  toolSizes: { highlight: 12, eraser: 12, shape: 2.2, text: 16 },
  toolColors: { highlight: HIGHLIGHT_COLORS[0], shape: INK_COLORS[0], text: INK_COLORS[0] },
};
const DEFAULT_PEN_PRESETS: PenPreset[] = [
  { brush: 'pen', color: INK_COLORS[0], level: 1, width: BRUSH_WIDTHS.pen[1] },
  { brush: 'pencil', color: INK_COLORS[1], level: 0, width: BRUSH_WIDTHS.pencil[0] },
  { brush: 'fountain', color: INK_COLORS[0], level: 2, width: BRUSH_WIDTHS.fountain[2] },
];
const sizeKey = (docId: string) => `aew:psz:${docId}`;
const viewKey = (docId: string) => `aew:view:${docId}`;
const SHAPE_TOOLS: Tool[] = ['line', 'arrow', 'rect', 'ellipse'];
const normalizeMainToolbarItems = (value: unknown): MainToolbarItem[] => {
  if (!Array.isArray(value)) return [...DEFAULT_MAIN_TOOLBAR_ITEMS];
  const allowed = new Set<string>(DEFAULT_MAIN_TOOLBAR_ITEMS);
  return value.filter((item, index): item is MainToolbarItem =>
    typeof item === 'string' && allowed.has(item) && value.indexOf(item) === index,
  );
};

interface Layout { tops: number[]; lefts: number[]; hs: number[]; ws: number[]; total: number; totalWidth: number; maxW: number; maxPtW: number; horizontal: boolean }
interface HistEntry { key: string; before: AnnObj[]; after: AnnObj[] }

/** Largest index whose top <= y (0 if none). */
function lastStart(tops: number[], y: number) {
  let lo = 0, hi = tops.length - 1, ans = 0;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (tops[m] <= y) { ans = m; lo = m + 1; } else hi = m - 1; }
  return ans;
}
function viewAnchor(layout: Layout, scrollTop: number, scrollLeft = 0) {
  const starts = layout.horizontal ? layout.lefts : layout.tops;
  const extents = layout.horizontal ? layout.ws : layout.hs;
  const position = layout.horizontal ? scrollLeft : scrollTop;
  let index = lastStart(starts, position);
  if (starts[index] + extents[index] <= position && index < starts.length - 1) index++;
  const offset = Math.max(0, Math.min(1, (position - starts[index]) / Math.max(1, extents[index])));
  return { anchorPage: index + 1, anchorOffset: offset };
}
export default function WorkspaceRoute() {
  const params = useParams<{ id: string }>();
  const id = params.id ?? '';
  const [, navigate] = useLocation();
  const { t } = useSettings();
  const [isFullscreen, setIsFullscreen] = useState(() => !!document.fullscreenElement);
  useEffect(() => {
    const onFullscreenChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);
  const [layout, setLayout] = useState<WorkspaceLayoutState>(() => {
    const saved = readJSON<Partial<WorkspaceLayoutState>>(MULTI_WORKSPACE_KEY, {});
    const ids = Array.isArray(saved.openIds) ? saved.openIds.filter((value): value is string => typeof value === 'string') : [];
    if (id && !ids.includes(id)) ids.unshift(id);
    return {
      ...DEFAULT_WORKSPACE_LAYOUT(id || saved.primaryId || ids[0] || ''),
      ...saved,
      openIds: ids.length ? ids : (id ? [id] : []),
      primaryId: id || saved.primaryId || ids[0] || '',
      activePane: saved.activePane === 'secondary' ? 'secondary' : 'primary',
      mode: saved.mode === 'split' || saved.mode === 'floating' || saved.mode === 'compare' ? saved.mode : 'single',
      orientation: saved.orientation === 'horizontal' ? 'horizontal' : 'vertical',
      ratio: typeof saved.ratio === 'number' ? Math.max(0.2, Math.min(0.8, saved.ratio)) : 0.5,
      floating: { ...DEFAULT_WORKSPACE_LAYOUT(id).floating, ...saved.floating },
    };
  });
  const [mainToolbarItems, setMainToolbarItems] = useState<MainToolbarItem[]>(() =>
    normalizeMainToolbarItems(readJSON<unknown>(MAIN_TOOLBAR_KEY, DEFAULT_MAIN_TOOLBAR_ITEMS)),
  );
  const [libraryDocs, setLibraryDocs] = useState<DocMeta[]>([]);
  const [draggingDivider, setDraggingDivider] = useState(false);
  const [draggingFloating, setDraggingFloating] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const floatingWindowRef = useRef<HTMLDivElement>(null);
  const dividerDrag = useRef(false);
  const floatingDragOrigin = useRef<{ x: number; y: number; startX: number; startY: number } | null>(null);
  const floatingResizeOrigin = useRef<{ x: number; y: number; width: number; height: number } | null>(null);
  const floatingPreview = useRef<WorkspaceLayoutState['floating'] | null>(null);
  const scrollContainers = useRef(new Map<WorkspacePane, HTMLDivElement>());
  const syncGuard = useRef(false);

  useEffect(() => { writeJSON(MULTI_WORKSPACE_KEY, layout); }, [layout]);
  useEffect(() => { writeJSON(MAIN_TOOLBAR_KEY, mainToolbarItems); }, [mainToolbarItems]);
  useEffect(() => {
    let alive = true;
    const refresh = () => { void listDocs().then((docs) => { if (alive) setLibraryDocs(docs); }).catch(() => undefined); };
    refresh();
    const unsubscribe = onLibraryChange(refresh);
    return () => { alive = false; unsubscribe(); };
  }, []);
  useEffect(() => {
    if (!id || id === layout.primaryId) return;
    setLayout((current) => ({
      ...current,
      openIds: current.openIds.includes(id) ? current.openIds : [...current.openIds, id],
      primaryId: id, activePane: 'primary', maximizedPane: null,
    }));
  }, [id, layout.primaryId]);

  const docsById = useMemo(() => new Map(libraryDocs.map((doc) => [doc.id, doc])), [libraryDocs]);
  const patchLayout = (patch: Partial<WorkspaceLayoutState>) => setLayout((current) => ({ ...current, ...patch }));
  const setMode = (mode: WorkspaceMode) => setLayout((current) => {
    if (mode === 'single' && current.activePane === 'secondary' && current.secondaryId) {
      return { ...current, mode, primaryId: current.secondaryId, secondaryId: null, activePane: 'primary', maximizedPane: null };
    }
    return { ...current, mode, maximizedPane: null, activePane: mode === 'single' ? 'primary' : current.activePane };
  });
  const chooseMode = (mode: WorkspaceMode) => {
    const nextPrimary = mode === 'single' && layout.activePane === 'secondary' && layout.secondaryId ? layout.secondaryId : layout.primaryId;
    setMode(mode);
    if (nextPrimary && nextPrimary !== layout.primaryId) navigate(`/document/${encodeURIComponent(nextPrimary)}`);
  };
  const activateTab = (docId: string) => {
    const nextPrimary = layout.mode === 'single'
      ? docId
      : docId === layout.primaryId || docId === layout.secondaryId
        ? layout.primaryId
        : layout.activePane === 'secondary' && layout.secondaryId ? layout.primaryId : docId;
    if (layout.mode === 'single' && docId !== layout.primaryId && libraryDocs.find((doc) => doc.id === docId)?.kind === 'pdf') {
      beginPdfTiming('documentSwitch', docId);
    }
    setLayout((current) => {
      if (current.mode === 'single') return { ...current, primaryId: docId, activePane: 'primary' };
      if (docId === current.primaryId) return { ...current, activePane: 'primary' };
      if (docId === current.secondaryId) return { ...current, activePane: 'secondary' };
      if (current.activePane === 'secondary' && current.secondaryId) return { ...current, secondaryId: docId, activePane: 'secondary' };
      return { ...current, primaryId: docId, activePane: 'primary' };
    });
    if (nextPrimary !== layout.primaryId) navigate(`/document/${encodeURIComponent(nextPrimary)}`);
  };
  const addDocument = (docId: string) => {
    if (!docId) return;
    const nextPrimary = layout.mode === 'single' || (layout.secondaryId && layout.activePane === 'primary') ? docId : layout.primaryId;
    if (nextPrimary !== layout.primaryId && libraryDocs.find((doc) => doc.id === nextPrimary)?.kind === 'pdf') {
      beginPdfTiming('documentSwitch', nextPrimary);
    }
    setLayout((current) => {
      const openIds = current.openIds.includes(docId) ? current.openIds : [...current.openIds, docId];
      if (current.mode === 'single') return { ...current, openIds, primaryId: docId, activePane: 'primary' };
      if (!current.secondaryId || current.activePane === 'secondary') return { ...current, openIds, secondaryId: docId, activePane: 'secondary' };
      return { ...current, openIds, primaryId: docId, activePane: 'primary' };
    });
    if (nextPrimary !== layout.primaryId) navigate(`/document/${encodeURIComponent(nextPrimary)}`);
  };
  const closeDocument = (docId: string) => {
    const remaining = layout.openIds.filter((value) => value !== docId);
    if (!remaining.length) { setLayout(DEFAULT_WORKSPACE_LAYOUT('')); navigate('/'); return; }
    let next = { ...layout, openIds: remaining };
    if (docId === layout.secondaryId) next = { ...next, secondaryId: null, activePane: 'primary', maximizedPane: null };
    if (docId === layout.primaryId) {
      if (layout.secondaryId && layout.secondaryId !== docId) {
        next = { ...next, primaryId: layout.secondaryId, secondaryId: null, mode: 'single', activePane: 'primary', maximizedPane: null };
      } else {
        const replacement = remaining[0];
        next = { ...next, primaryId: replacement, activePane: 'primary', secondaryId: null, maximizedPane: null };
      }
    }
    setLayout(next);
    if (next.primaryId !== layout.primaryId) navigate(`/document/${encodeURIComponent(next.primaryId)}`);
  };
  const paneFocus = (pane: WorkspacePane) => { if (layout.activePane !== pane) patchLayout({ activePane: pane }); };
  const registerScrollContainer = (pane: WorkspacePane, node: HTMLDivElement | null) => {
    if (node) scrollContainers.current.set(pane, node);
    else scrollContainers.current.delete(pane);
  };
  const syncPaneScroll = (sourcePane: WorkspacePane, source: HTMLDivElement) => {
    if (!layout.syncScroll || (layout.mode !== 'split' && layout.mode !== 'compare') || syncGuard.current) return;
    const target = scrollContainers.current.get(sourcePane === 'primary' ? 'secondary' : 'primary');
    if (!target) return;
    const sourceMax = Math.max(1, source.scrollHeight - source.clientHeight);
    const targetMax = Math.max(0, target.scrollHeight - target.clientHeight);
    const progress = source.scrollTop / sourceMax;
    syncGuard.current = true;
    target.scrollTop = progress * targetMax;
    requestAnimationFrame(() => { syncGuard.current = false; });
  };

  const splitRef = useRef<HTMLDivElement>(null);
  const startDividerDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dividerDrag.current = true;
    setDraggingDivider(true);
  };
  const moveDivider = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dividerDrag.current || !splitRef.current) return;
    const rect = splitRef.current.getBoundingClientRect();
    const axisRatio = layout.orientation === 'vertical'
      ? (event.clientX - rect.left) / Math.max(rect.width, 1)
      : (event.clientY - rect.top) / Math.max(rect.height, 1);
    // In an RTL row, the primary pane is laid out from the right edge. Convert
    // the pointer's left-to-right coordinate back to the primary-pane ratio so
    // the divider follows the pointer instead of moving in the opposite way.
    const direction = getComputedStyle(splitRef.current).direction as 'ltr' | 'rtl';
    patchLayout({ ratio: splitRatioFromPointer(axisRatio, layout.orientation, direction) });
  };
  const endDividerDrag = () => { dividerDrag.current = false; setDraggingDivider(false); };
  const startFloatingDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (layout.floating.pinned || event.button !== 0 || (event.target as HTMLElement).closest('button,input')) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    floatingPreview.current = null;
    floatingDragOrigin.current = { x: layout.floating.x, y: layout.floating.y, startX: event.clientX, startY: event.clientY };
    setDraggingFloating(true);
  };
  const moveFloatingDrag = (event: ReactPointerEvent<HTMLElement>) => {
    const start = floatingDragOrigin.current;
    if (!start) return;
    const box = bodyRef.current?.getBoundingClientRect();
    if (!box) return;
    const x = Math.max(0, Math.min(box.width - layout.floating.width, start.x + event.clientX - start.startX));
    const y = Math.max(0, Math.min(box.height - layout.floating.height, start.y + event.clientY - start.startY));
    floatingPreview.current = { ...layout.floating, x, y };
    const floating = floatingWindowRef.current;
    if (floating) {
      floating.style.left = `${x}px`;
      floating.style.top = `${y}px`;
    }
  };
  const startFloatingResize = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (layout.floating.pinned) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    floatingPreview.current = null;
    floatingResizeOrigin.current = { x: event.clientX, y: event.clientY, width: layout.floating.width, height: layout.floating.height };
  };
  const moveFloatingResize = (event: ReactPointerEvent<HTMLElement>) => {
    const start = floatingResizeOrigin.current;
    if (!start) return;
    const box = bodyRef.current?.getBoundingClientRect();
    if (!box) return;
    const x = layout.floating.x;
    const y = layout.floating.y;
    const minWidth = Math.min(320, box.width);
    const minHeight = Math.min(300, box.height);
    const width = Math.max(minWidth, Math.min(Math.max(minWidth, box.width - x), start.width + event.clientX - start.x));
    const height = Math.max(minHeight, Math.min(Math.max(minHeight, box.height - y), start.height + event.clientY - start.y));
    floatingPreview.current = { ...layout.floating, width, height };
    const floating = floatingWindowRef.current;
    if (floating) {
      floating.style.width = `${width}px`;
      floating.style.height = `${height}px`;
    }
  };
  const finishFloatingGesture = () => {
    const finalGeometry = floatingPreview.current;
    if (finalGeometry) setLayout((current) => ({
      ...current,
      floating: {
        ...current.floating,
        x: finalGeometry.x,
        y: finalGeometry.y,
        width: finalGeometry.width,
        height: finalGeometry.height,
      },
    }));
    floatingPreview.current = null;
    floatingDragOrigin.current = null;
    floatingResizeOrigin.current = null;
    setDraggingFloating(false);
  };

  const renderPane = (docId: string | null, pane: WorkspacePane) => {
  if (!docId) return <div key={pane} data-testid={`workspace-empty-${pane}`} className="flex h-full min-h-0 flex-col items-center justify-center gap-3 bg-background p-5 text-center text-sm text-muted-foreground">
      <FileText className="size-8 opacity-50" />
      <p>{t('اختر ملف PDF لإضافته إلى مساحة العمل.', 'Choose a PDF to add to this workspace.')}</p>
      <select aria-label={t('اختيار ملف PDF', 'Choose a PDF')} data-testid={`select-empty-pane-${pane}`} defaultValue="" onChange={(event) => addDocument(event.target.value)} className="h-9 max-w-full rounded-lg border border-border bg-background px-2 text-sm">
        <option value="">{t('اختيار ملف…', 'Choose a file…')}</option>
        {libraryDocs.filter((doc) => !layout.openIds.includes(doc.id)).map((doc) => <option key={doc.id} value={doc.id}>{doc.title}</option>)}
      </select>
    </div>;
    return <div key={`${pane}-${docId}`} data-testid={`workspace-pane-${pane}`} className="relative h-full min-h-0 min-w-0 overflow-hidden" onPointerDownCapture={() => paneFocus(pane)}>
      <Workspace key={`${pane}-${docId}`} docId={docId} embedded shortcutOwner={layout.activePane === pane} pane={pane}
        preserveZoomOnResize={layout.mode !== 'single'}
        mainToolbarItems={mainToolbarItems} onMainToolbarItemsChange={setMainToolbarItems}
        onScrollContainer={registerScrollContainer} onSyncScroll={syncPaneScroll} />
      {layout.mode !== 'single' && !isFullscreen && (
        <div className="theme-chrome absolute end-2 top-[4.5rem] z-40 flex items-center gap-1 rounded-lg border border-border/70 bg-[hsl(221_46%_7%/0.86)] p-1 shadow-md backdrop-blur-sm">
          <span className="px-1 text-[10px] text-muted-foreground">{pane === 'primary' ? t('أساسي', 'Primary') : t('ثانوي', 'Secondary')}</span>
          <button type="button" data-testid={`button-maximize-${pane}`} aria-label={layout.maximizedPane === pane ? t('استعادة التقسيم', 'Restore split') : t('تكبير اللوحة مؤقتًا', 'Maximize pane temporarily')} onClick={() => patchLayout({ maximizedPane: layout.maximizedPane === pane ? null : pane })} className="grid size-7 place-items-center rounded-md hover:bg-secondary">
            {layout.maximizedPane === pane ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
          </button>
          <button type="button" data-testid={`button-close-pane-${pane}`} aria-label={t('إغلاق هذه اللوحة', 'Close this pane')} onClick={() => closeDocument(docId)} className="grid size-7 place-items-center rounded-md hover:bg-secondary"><X className="size-3.5" /></button>
        </div>
      )}
    </div>;
  };
  const closeSecondary = () => { if (layout.secondaryId) closeDocument(layout.secondaryId); };
  const mainTabId = layout.mode === 'single' || layout.activePane === 'primary' ? layout.primaryId : (layout.secondaryId ?? layout.primaryId);

  return <div className="flex h-[100dvh] min-h-0 flex-col bg-background" data-testid="multi-pdf-workspace" data-workspace-mode={layout.mode} data-fullscreen={isFullscreen ? 'true' : 'false'}>
    {!isFullscreen && <header className="theme-chrome z-50 flex h-9 shrink-0 items-center gap-1.5 border-b border-border/90 bg-[hsl(221_46%_7%)] px-2 sm:px-2.5">
      <button type="button" data-testid="button-workspace-back-library" onClick={() => navigate('/')}
        aria-label={t('العودة إلى المكتبة', 'Back to library')} title={t('العودة إلى المكتبة', 'Back to library')}
        className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground">
        <ArrowLeft className="size-4 rtl:rotate-180" />
      </button>
      <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto scrollbar-none" role="tablist" aria-label={t('ملفات مساحة العمل', 'Workspace documents')} data-testid="workspace-tabs">
        {layout.openIds.map((docId) => {
          const doc = docsById.get(docId);
          const selected = docId === mainTabId;
          const title = doc?.title ?? docId;
          return <div key={docId} className={cn('group flex h-7 shrink-0 items-center rounded-md border transition-colors', selected ? 'border-[hsl(var(--petrol)/0.55)] bg-[hsl(var(--petrol)/0.17)] shadow-[inset_0_-2px_0_hsl(var(--petrol))]' : 'border-transparent hover:border-border/70 hover:bg-secondary/60')}>
            <button type="button" role="tab" aria-selected={selected} aria-label={`${t('فتح المستند', 'Open document')}: ${title}`} title={title} data-testid={`workspace-tab-${docId}`} onClick={() => activateTab(docId)} className={cn('max-w-[clamp(5.5rem,18vw,14rem)] truncate px-2.5 text-xs', selected ? 'font-semibold text-foreground' : 'text-muted-foreground group-hover:text-foreground')}>{title}</button>
            {layout.openIds.length > 1 && <button type="button" data-testid={`workspace-tab-close-${docId}`} aria-label={`${t('إغلاق', 'Close')} ${title}`} title={`${t('إغلاق', 'Close')} ${title}`} onClick={() => closeDocument(docId)} className="me-0.5 grid size-5 place-items-center rounded text-muted-foreground hover:bg-destructive/15 hover:text-destructive focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"><X className="size-3" /></button>}
          </div>;
        })}
      </div>
      <select aria-label={t('إضافة مستند لمساحة العمل', 'Add document to workspace')} title={t('إضافة ملف إلى مساحة العمل', 'Add a document to the workspace')} data-testid="select-add-workspace-document" value="" onChange={(event) => addDocument(event.target.value)} className="h-7 max-w-28 rounded-md border border-border/80 bg-background px-1.5 text-[11px] sm:max-w-32 sm:text-xs">
        <option value="">{t('+ ملف', '+ PDF')}</option>
        {libraryDocs.filter((doc) => !layout.openIds.includes(doc.id)).map((doc) => <option key={doc.id} value={doc.id}>{doc.title}</option>)}
      </select>
      <select aria-label={t('وضع مساحة العمل', 'Workspace mode')} title={t('وضع مساحة العمل', 'Workspace mode')} data-testid="select-workspace-mode" value={layout.mode} onChange={(event) => chooseMode(event.target.value as WorkspaceMode)} className="h-7 max-w-24 rounded-md border border-border/80 bg-background px-1 sm:max-w-none sm:px-1.5 text-[11px] sm:text-xs">
        <option value="single">{t('ملف واحد', 'Single PDF')}</option><option value="split">{t('تقسيم', 'Split View')}</option>
        <option value="floating">{t('نافذة عائمة', 'Floating PDF')}</option><option value="compare">{t('مقارنة', 'Compare')}</option>
      </select>
      {(layout.mode === 'split' || layout.mode === 'compare') && <>
        <select aria-label={t('اتجاه التقسيم', 'Split orientation')} data-testid="select-split-orientation" value={layout.orientation} onChange={(event) => patchLayout({ orientation: event.target.value as WorkspaceLayoutState['orientation'] })} className="h-7 max-w-24 rounded-md border border-border/80 bg-background px-1 sm:max-w-none sm:px-1.5 text-[11px] sm:text-xs">
          <option value="vertical">{t('جنبًا لجنب', 'Side by side')}</option><option value="horizontal">{t('فوق وتحت', 'Top and bottom')}</option>
        </select>
        <div className="hidden items-center gap-0.5 lg:flex" role="group" aria-label={t('نسبة التقسيم', 'Split ratio')}>
          <button type="button" data-testid="split-ratio-25" onClick={() => patchLayout({ ratio: 0.25 })} className="h-7 rounded-md px-1.5 text-[10px] hover:bg-secondary">1/4</button>
          <button type="button" data-testid="split-ratio-33" onClick={() => patchLayout({ ratio: 1 / 3 })} className="h-7 rounded-md px-1.5 text-[10px] hover:bg-secondary">1/3</button>
          <button type="button" data-testid="split-ratio-50" onClick={() => patchLayout({ ratio: 0.5 })} className="h-7 rounded-md px-1.5 text-[10px] hover:bg-secondary">50/50</button>
        </div>
        <input aria-label={t('نسبة تقسيم مخصصة', 'Custom split ratio')} data-testid="input-split-ratio" type="range" min="20" max="80" value={Math.round(layout.ratio * 100)} onChange={(event) => patchLayout({ ratio: Number(event.target.value) / 100 })} className="hidden w-16 accent-[hsl(var(--gold))] xl:block" />
        {layout.secondaryId && <button type="button" data-testid="button-swap-panes" aria-label={t('تبديل الملفين', 'Swap documents')} onClick={() => {
          patchLayout({ primaryId: layout.secondaryId!, secondaryId: layout.primaryId, ratio: 1 - layout.ratio });
          navigate(`/document/${encodeURIComponent(layout.secondaryId!)}`);
        }} className="grid size-8 place-items-center rounded-lg hover:bg-secondary"><RotateCcw className="size-4" /></button>}
        <label className="hidden items-center gap-1 text-[10px] text-muted-foreground xl:flex"><input type="checkbox" checked={layout.syncScroll} onChange={(event) => patchLayout({ syncScroll: event.target.checked })} data-testid="checkbox-sync-scroll" className="accent-[hsl(var(--gold))]" />{t('مزامنة', 'Sync')}</label>
      </>}
      {layout.mode === 'floating' && layout.secondaryId && <button type="button" data-testid="button-toggle-floating-window" onClick={() => patchLayout({ floating: { ...layout.floating, hidden: !layout.floating.hidden } })} className="h-8 rounded-lg px-2 text-xs hover:bg-secondary">
        {layout.floating.hidden ? t('إظهار الملف العائم', 'Show floating PDF') : t('إخفاء الملف العائم', 'Hide floating PDF')}
      </button>}
    </header>}
    <div
      ref={bodyRef}
      onPointerMove={(event) => { moveFloatingDrag(event); moveFloatingResize(event); }}
      onPointerUp={finishFloatingGesture}
      onPointerCancel={finishFloatingGesture}
      className="relative min-h-0 flex-1 overflow-hidden"
    >
      {isFullscreen && layout.mode === 'floating' && layout.secondaryId && (
        <button type="button" data-testid="button-fullscreen-floating-toggle"
          aria-label={layout.floating.hidden ? t('إظهار الملف العائم', 'Show floating PDF') : t('إخفاء الملف العائم', 'Hide floating PDF')}
          aria-pressed={!layout.floating.hidden}
          title={layout.floating.hidden ? t('إظهار الملف العائم', 'Show floating PDF') : t('إخفاء الملف العائم', 'Hide floating PDF')}
          onClick={() => patchLayout({ floating: { ...layout.floating, hidden: !layout.floating.hidden } })}
          className="theme-chrome absolute right-3 top-3 z-[60] grid size-10 place-items-center rounded-xl border border-[hsl(var(--gold)/.5)] bg-[hsl(221_46%_7%/0.82)] text-gold-contrast shadow-lg backdrop-blur-md transition-colors hover:bg-secondary">
          <PictureInPicture2 className="size-[18px]" />
        </button>
      )}
      {layout.mode === 'single' && renderPane(layout.primaryId || id || null, 'primary')}
      {(layout.mode === 'split' || layout.mode === 'compare') && (
        layout.maximizedPane
          ? <>{renderPane(layout.maximizedPane === 'primary' ? layout.primaryId : layout.secondaryId, layout.maximizedPane)}
            {!isFullscreen && <button type="button" data-testid="button-restore-split" onClick={() => patchLayout({ maximizedPane: null })} className="theme-chrome absolute bottom-3 end-3 z-50 flex h-9 items-center gap-1 rounded-lg border border-border bg-[hsl(221_46%_7%/0.9)] px-3 text-xs shadow-lg"><Minimize2 className="size-4" />{t('استعادة التقسيم', 'Restore split')}</button>}</>
          : <div ref={splitRef} data-testid="split-workspace-panes" className={cn('flex h-full min-h-0 min-w-0', layout.orientation === 'vertical' ? 'flex-row' : 'flex-col')}>
            <div style={{ flex: `0 0 ${layout.ratio * 100}%` }} className="min-h-0 min-w-0 overflow-hidden">{renderPane(layout.primaryId || null, 'primary')}</div>
            <div role="separator" aria-orientation={layout.orientation === 'vertical' ? 'vertical' : 'horizontal'} tabIndex={0}
              aria-label={t('اسحب لتغيير نسبة اللوحتين', 'Drag to resize panes')} data-testid="workspace-split-divider"
              onPointerDown={startDividerDrag} onPointerMove={moveDivider} onPointerUp={endDividerDrag} onPointerCancel={endDividerDrag}
              className={cn('z-20 grid shrink-0 place-items-center touch-none bg-border/70 hover:bg-[hsl(var(--petrol))]', layout.orientation === 'vertical' ? 'w-1.5 cursor-col-resize' : 'h-1.5 cursor-row-resize', draggingDivider && 'bg-[hsl(var(--petrol))]')}>
              <span className={cn('rounded-full bg-foreground/35', layout.orientation === 'vertical' ? 'h-10 w-0.5' : 'h-0.5 w-10')} />
            </div>
            <div style={{ flex: `1 1 ${100 - layout.ratio * 100}%` }} className="min-h-0 min-w-0 overflow-hidden">{renderPane(layout.secondaryId, 'secondary')}</div>
          </div>
      )}
      {layout.mode === 'floating' && <>
        {renderPane(layout.primaryId || null, 'primary')}
        {!layout.floating.hidden && layout.secondaryId && (
          <div ref={floatingWindowRef} data-testid="floating-pdf-window" data-floating-dragging={draggingFloating ? 'true' : 'false'} className="theme-chrome absolute z-40 flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-[hsl(var(--gold)/0.4)] bg-[hsl(221_46%_7%)] shadow-2xl"
            style={{ left: layout.floating.x, top: layout.floating.y, width: layout.floating.width, height: layout.floating.height, zIndex: layout.floating.pinned ? 50 : 40 }}>
            {!isFullscreen && <div data-testid="floating-pdf-titlebar" onPointerDown={startFloatingDrag}
              className="theme-chrome flex h-9 shrink-0 touch-none items-center gap-1 border-b border-border bg-[hsl(221_46%_7%)] px-2 cursor-move">
              <Move className="size-3.5 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1 truncate text-xs">{docsById.get(layout.secondaryId)?.title ?? t('ملف عائم', 'Floating PDF')}</span>
              <label className="flex items-center gap-1 text-[9px] text-muted-foreground"><span>%</span><input type="range" min="10" max="100" value={layout.floating.opacity} aria-label={t('شفافية الملف العائم', 'Floating PDF opacity')} data-testid="input-floating-opacity" onChange={(event) => patchLayout({ floating: { ...layout.floating, opacity: Number(event.target.value) } })} className="w-16 accent-[hsl(var(--gold))]" /></label>
              <button type="button" data-testid="button-pin-floating" aria-pressed={layout.floating.pinned} aria-label={layout.floating.pinned ? t('إلغاء تثبيت النافذة', 'Unpin window') : t('تثبيت النافذة', 'Pin window')} onMouseDown={(event) => event.stopPropagation()} onClick={() => patchLayout({ floating: { ...layout.floating, pinned: !layout.floating.pinned } })} className={cn('grid size-7 place-items-center rounded-md hover:bg-secondary', layout.floating.pinned && 'text-[hsl(var(--gold))]')}><PanelTop className="size-3.5" /></button>
              <button type="button" data-testid="button-hide-floating" aria-label={t('إخفاء النافذة', 'Hide window')} onMouseDown={(event) => event.stopPropagation()} onClick={() => patchLayout({ floating: { ...layout.floating, hidden: true } })} className="grid size-7 place-items-center rounded-md hover:bg-secondary"><Minus className="size-3.5" /></button>
              <button type="button" data-testid="button-close-floating" aria-label={t('إغلاق الملف العائم', 'Close floating PDF')} onMouseDown={(event) => event.stopPropagation()} onClick={closeSecondary} className="grid size-7 place-items-center rounded-md hover:bg-secondary"><X className="size-3.5" /></button>
            </div>}
            <div className="min-h-0 flex-1" style={{ opacity: layout.floating.opacity / 100 }}>{renderPane(layout.secondaryId, 'secondary')}</div>
            {!isFullscreen && <button type="button" data-testid="floating-pdf-resize" disabled={layout.floating.pinned} onPointerDown={startFloatingResize} aria-label={t('اسحب لتغيير حجم النافذة', 'Drag to resize floating window')} className="absolute bottom-0 right-0 z-50 grid size-6 touch-none cursor-nwse-resize place-items-center text-muted-foreground hover:text-[hsl(var(--gold))] disabled:opacity-30"><Maximize className="size-3.5 rotate-90" /></button>}
          </div>
        )}
        {!isFullscreen && layout.floating.hidden && layout.secondaryId && <button type="button" data-testid="button-show-floating" onClick={() => patchLayout({ floating: { ...layout.floating, hidden: false } })} className="theme-chrome absolute bottom-4 end-4 z-40 rounded-full border border-border bg-[hsl(221_46%_7%/0.9)] px-3 py-2 text-xs shadow-lg">{t('إظهار الملف العائم', 'Show floating PDF')}</button>}
      </>}
    </div>
  </div>;
}

function Workspace({
  docId, embedded = false, shortcutOwner = true, pane = 'primary', onScrollContainer, onSyncScroll, preserveZoomOnResize = false,
  mainToolbarItems, onMainToolbarItemsChange,
}: {
  docId: string; embedded?: boolean; shortcutOwner?: boolean; pane?: WorkspacePane; preserveZoomOnResize?: boolean;
  onScrollContainer?: (pane: WorkspacePane, node: HTMLDivElement | null) => void;
  onSyncScroll?: (pane: WorkspacePane, node: HTMLDivElement) => void;
  mainToolbarItems: MainToolbarItem[];
  onMainToolbarItemsChange(items: MainToolbarItem[]): void;
}) {
  const [, navigate] = useLocation();
  const backToLibrary = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    navigate('/');
  };
  const { t, boardBackground } = useSettings();
  const { toast } = useToast();
  const performanceSettings = useMemo(() => readJSON<{ renderQuality?: string; renderNeighbors?: boolean }>('aew:performance', {}), []);
  const renderMaxDpr = performanceSettings.renderQuality === 'balanced' ? 1.65 : 1.05;
  const renderNeighborPages = performanceSettings.renderNeighbors === true;
  const goSettings = useCallback((section: string) => {
    const from = window.location.pathname;
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    navigate(`/settings?section=${encodeURIComponent(section)}&from=${encodeURIComponent(from)}&doc=${encodeURIComponent(docId)}`);
  }, [docId, navigate]);
  useEffect(() => { localStorage.setItem('aew:last-document', docId); }, [docId]);
  const initialView = useMemo(() => {
    const saved = readJSON<Partial<DocumentViewState>>(viewKey(docId), {});
    const requestedPage = Number(new URLSearchParams(window.location.search).get('page'));
    return Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? { ...saved, page: requestedPage }
      : saved;
  }, [docId]);
  const [pageSettingsState, setPageSettingsState] = useState(() => ({ docId, value: readDocumentPageSettings(docId) }));
  const pageSettings = useMemo(
    () => pageSettingsState.docId === docId ? pageSettingsState.value : readDocumentPageSettings(docId),
    [pageSettingsState, docId],
  );
  const setPageSettings = (value: PageSettings) => {
    const requested = { ...DEFAULT_PAGE_SETTINGS, ...value };
    const normalized = normalizePageSettings(requested);
    setPageSettingsState({ docId, value: normalized });
    saveDocumentPageSettings(docId, normalized);
    if (requested.turnMode === 'spread' && requested.scrollDirection === 'horizontal') {
      toast({
        title: t('تم ضبط اتجاه التمرير', 'Scroll direction adjusted'),
        description: t(
          'وضع الصفحتين يعمل بصفوف رأسية؛ تم اختيار التمرير الرأسي بدلًا من الأفقي.',
          'Two-page spread uses vertical rows, so vertical scrolling was selected instead of horizontal.',
        ),
      });
    }
  };
  const [pageSettingsOpen, setPageSettingsOpen] = useState(false);
  const calc = useCalculator();
  const pinchZoomRef = useRef<(factor: number) => void>(() => undefined);
  const [scrollSettings, setScrollSettings] = useScrollSettings();
  const scrollSettingsRef = useRef(scrollSettings);
  scrollSettingsRef.current = scrollSettings;
  const [tactInputShortcuts] = useTactInputShortcutSettings();
  const tactGestureActionRef = useRef<(action: TactGestureAction) => void>(() => undefined);
  const [modeButtonPosition, setModeButtonPosition] = useState(() => readInputModeButtonPosition(
    typeof window === 'undefined' ? null : window.localStorage,
  ));
  const clampModeButtonPosition = useCallback((position: InputModeButtonPosition) => {
    const button = modeButtonRef.current;
    return clampInputModeButtonPosition(
      position,
      { width: window.innerWidth, height: window.innerHeight },
      { width: button?.offsetWidth ?? 176, height: button?.offsetHeight ?? 40 },
    );
  }, []);
  const modeButtonRef = useRef<HTMLButtonElement | null>(null);
  const modeButtonDragRef = useRef<{ pointerId: number; startX: number; startY: number; origin: InputModeButtonPosition; moved: boolean } | null>(null);
  const suppressModeButtonClickRef = useRef(false);
  const clearModeButtonClickTimerRef = useRef<number | null>(null);
  useEffect(() => {
    const onResize = () => setModeButtonPosition((position) => clampModeButtonPosition(position));
    const onPositionChange = () => setModeButtonPosition(readInputModeButtonPosition(window.localStorage));
    const onStorage = (event: StorageEvent) => {
      if (event.key === INPUT_MODE_BUTTON_POSITION_KEY) onPositionChange();
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('aew:input-mode-button-position-change', onPositionChange);
    window.addEventListener('storage', onStorage);
    onResize();
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('aew:input-mode-button-position-change', onPositionChange);
      window.removeEventListener('storage', onStorage);
      if (clearModeButtonClickTimerRef.current != null) window.clearTimeout(clearModeButtonClickTimerRef.current);
    };
  }, [clampModeButtonPosition]);
  const { mode: inputMode, changeMode, scrollAxis, setScrollAxis, pointerHandlers } = useInputMode(
    (factor) => pinchZoomRef.current(factor),
    scrollSettings,
    pageSettings.dragResistance,
    pageSettings.freeMoving,
    tactInputShortcuts,
    (action) => tactGestureActionRef.current(action),
    shortcutOwner,
  );
  const remote = useRemote();
  const keys = useMemo(() => Object.fromEntries(ACTIONS.map((a) => [a.id, remote.label(a.id)])) as Record<ActionId, string>, [remote]);
  const hint = (a: ActionId) => (keys[a] ? ` (${keys[a]})` : '');
  // Presenter pointer: separate state; overrides ink without touching the saved Scroll/Write choice.
  const [presenterOn, setPresenterOn] = useState(false);
  const dotVisible = remote.presenter.visible;
  const [penSettings, setPenSettings] = useState<PenSettings>(() => normalizePenSettings(readJSON(PEN_SETTINGS_KEY, DEFAULT_PEN_SETTINGS)));
  const [smartShapeSettings, setSmartShapeSettings] = useState<SmartShapeSettings>(() =>
    normalizeSmartShapeSettings(readJSON(SMART_SHAPE_SETTINGS_KEY, DEFAULT_SMART_SHAPE_SETTINGS)));
  useEffect(() => {
    const refresh = () => setSmartShapeSettings(normalizeSmartShapeSettings(readJSON(SMART_SHAPE_SETTINGS_KEY, DEFAULT_SMART_SHAPE_SETTINGS)));
    window.addEventListener('aew:smart-shapes-change', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener('aew:smart-shapes-change', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);
  const [pressureCapability, setPressureCapability] = useState<PressureCapability>(() => {
    const saved = readJSON<PressureCapability>('aew:pen-capability', 'undetected');
    return saved === 'available' || saved === 'unavailable' ? saved : 'undetected';
  });
  useEffect(() => { writeJSON('aew:pen-capability', pressureCapability); }, [pressureCapability]);
  const [filesOpen, setFilesOpen] = useState(false);
  const [mainToolbarCustomizeOpen, setMainToolbarCustomizeOpen] = useState(false);
  const [toolbarViewportWidth, setToolbarViewportWidth] = useState(1440);
  const mainToolbarRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = mainToolbarRef.current;
    if (!element) return;
    const update = () => setToolbarViewportWidth(Math.round(element.getBoundingClientRect().width));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const [readerControls, setReaderControls] = useState<ReaderControlsState>(() => ({
    collapsed: false, position: 'top-right', direction: 'left',
    ...readJSON<Partial<ReaderControlsState>>(READER_CONTROLS_KEY, {}),
  }));
  useEffect(() => { writeJSON(READER_CONTROLS_KEY, readerControls); }, [readerControls]);
  const [libraryDocs, setLibraryDocs] = useState<DocMeta[]>([]);
  const [fileQuery, setFileQuery] = useState('');
  const [isFs, setIsFs] = useState(() => !!document.fullscreenElement);
  const previousFullscreen = useRef(isFs);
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
  const [viewReady, setViewReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [pptxRenderer, setPptxRenderer] = useState<PptxRenderer | null>(null);
  const [imageNoteUrl, setImageNoteUrl] = useState<string | null>(null);
  const [sizes, setSizes] = useState<Size[] | null>(null);
  const pptxAnnotationsKey = `aew:pptx-annotations-visible:${docId}`;
  const [pptxAnnotationsVisible, setPptxAnnotationsVisible] = useState(() =>
    readJSON<unknown>(pptxAnnotationsKey, true) !== false);
  const [hasPptxRecovery, setHasPptxRecovery] = useState(false);
  const [pptxActionsOpen, setPptxActionsOpen] = useState(false);
  const [pptxExportBusy, setPptxExportBusy] = useState<null | 'pdf' | 'pptx'>(null);
  const initialPage = Number.isFinite(initialView.page) ? Math.max(1, Math.floor(initialView.page!)) : 1;
  const [page, setPage] = useState(initialPage);
  const [geometryTools, setGeometryTools] = useState<GeometryToolState | null>(null);
  const [geometryPanelOpen, setGeometryPanelOpen] = useState(false);
  const [teachingMode, setTeachingMode] = useState<TeachingSelectionMode>(null);
  const [teachingShortcutsEnabled, setTeachingShortcutsEnabled] = useState(() => readJSON<boolean>('aew:teaching-shortcuts-enabled', false));
  const [lessonPage, setLessonPage] = useState<WhiteboardPage | null>(null);
  const lessonPageRef = useRef<WhiteboardPage | null>(null);
  const [boardOverlay, setBoardOverlay] = useState<{ projectId: string; undoImageId?: string } | null>(null);
  const [boardActive, setBoardActive] = useState(false);
  const [boardSettingsPending, setBoardSettingsPending] = useState(false);
  const [boardReadyProjectId, setBoardReadyProjectId] = useState<string | null>(null);
  const boardOverlayFrameRef = useRef<HTMLIFrameElement>(null);
  const [examEditorOpen, setExamEditorOpen] = useState(false);
  const [examQuestionDraft, setExamQuestionDraft] = useState('');
  const [examChoicesDraft, setExamChoicesDraft] = useState(['', '', '', '']);
  const [examCorrectDraft, setExamCorrectDraft] = useState<number | null>(null);
  const teachingUndoRef = useRef<WhiteboardPage[]>([]);
  const teachingRedoRef = useRef<WhiteboardPage[]>([]);
  const [, setTeachingHistoryTick] = useState(0);
  const [pageInput, setPageInput] = useState(String(initialPage));
  const [range, setRange] = useState({ vf: 0, vl: 0 });
  const [layer, setLayer] = useState<Layer>('page');
  const legacyBoardRedirected = useRef(false);
  useEffect(() => {
    setBoardActive(false);
    setBoardReadyProjectId(null);
    setBoardSettingsPending(false);
  }, [docId]);
  useEffect(() => { setGeometryTools(null); setGeometryPanelOpen(false); }, [docId, page, layer]);
  useEffect(() => { lessonPageRef.current = lessonPage; }, [lessonPage]);
  useEffect(() => writeJSON('aew:teaching-shortcuts-enabled', teachingShortcutsEnabled), [teachingShortcutsEnabled]);
  useEffect(() => {
    let alive = true;
    setLessonPage(null);
    setTeachingMode(null);
    if (meta?.kind !== 'pdf' || !meta.whiteboardProjectId) return () => { alive = false; };
    void Promise.all([getWhiteboardProject(meta.whiteboardProjectId), getWhiteboardPages(meta.whiteboardProjectId)])
      .then(([project, pages]) => {
        if (!alive || !project) return;
        const match = pages.find((item) => item.sourceDocId === docId && item.sourcePage === page);
        if (match) setLessonPage(match);
      }).catch(() => undefined);
    return () => { alive = false; };
  }, [docId, page, meta?.kind, meta?.whiteboardProjectId]);
  useEffect(() => { legacyBoardRedirected.current = false; }, [docId]);
  useEffect(() => {
    if (!meta || initialView.layer !== 'board' || legacyBoardRedirected.current) return;
    legacyBoardRedirected.current = true;
    writeJSON(viewKey(docId), { ...initialView, layer: 'page', overlay: false });
    void openOrCreatePdfWhiteboard(meta, page, (sizes ?? []).map((size) => ({ width: size.w, height: size.h }))).then(({ project }) => navigate(`/board/${project.id}`)).catch((error: unknown) => {
      toast({ title: 'تعذر فتح السبورة المستقلة', description: error instanceof Error ? error.message : undefined });
    });
  }, [docId, initialView, meta, navigate, page, sizes, toast]);
  const [overlay, setOverlay] = useState(initialView.overlay === true);
  const initialZoom = Number.isFinite(initialView.zoom) ? Math.max(0.25, Math.min(4, initialView.zoom!)) : 1;
  const [zoom, setZoom] = useState(initialZoom);
  const [fit, setFit] = useState<'width' | 'page' | null>(
    initialView.fit === 'page' || initialView.fit === 'width' ? initialView.fit : pageSettings.fitMode,
  );
  const [fullscreenFitMode, setFullscreenFitMode] = useState<FullscreenFitMode | 'auto'>('auto');
  const [fullscreenZoom, setFullscreenZoom] = useState(1);
  const [fullscreenRecenterRequest, setFullscreenRecenterRequest] = useState(0);
  const recenterFullscreenAfterLayout = useRef(false);
  const [fitRequest, setFitRequest] = useState(0);
  const fitApplied = useRef(false);
  const lastFitRequest = useRef(-1);
  const fullscreenRestoreView = useRef<{ zoom: number; fit: 'width' | 'page' | null } | null>(null);
  const applyFullscreenFitMode = useCallback((mode: FullscreenFitMode) => {
    recenterFullscreenAfterLayout.current = true;
    setFullscreenFitMode(mode);
    setFullscreenZoom(1);
    setFullscreenRecenterRequest((request) => request + 1);
  }, []);
  const applyFitMode = useCallback((nextFit: 'width' | 'page') => {
    if (isFs) {
      applyFullscreenFitMode(nextFit);
      return;
    }
    setFit(nextFit);
    setFitRequest((request) => request + 1);
  }, [applyFullscreenFitMode, isFs]);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<ToolPrefs>(() => normalizeToolPreferences(
    readJSON<Partial<ToolPrefs>>(`${PREFS_KEY}:${docId}`, readJSON<Partial<ToolPrefs>>(PREFS_KEY, {})),
    DEFAULT_PREFS,
  ));
  const [tb, setTb] = useState<ToolbarState>(() => ({ ...DEFAULT_TOOLBAR, ...readJSON<Partial<ToolbarState>>(TB_KEY, {}) }));
  const [toolbarPresentation, setToolbarPresentation] = useState<ToolbarPresentation>(() => normalizeToolbarPresentation(readJSON<Partial<ToolbarPresentation>>(TB_PRESENTATION_KEY, DEFAULT_TOOLBAR_PRESENTATION)));
  const [smartDock, setSmartDockState] = useState<SmartDockConfig>(() => normalizeSmartDock(readJSON<Partial<SmartDockConfig>>(SMART_DOCK_KEY, DEFAULT_SMART_DOCK)));
  const setSmartDock = useCallback((next: SmartDockConfig) => setSmartDockState(normalizeSmartDock(next)), []);
  const [penPresets, setPenPresets] = useState<PenPreset[]>(() => {
    const stored = readJSON<Partial<PenPreset>[]>(PEN_PRESETS_KEY, []);
    return DEFAULT_PEN_PRESETS.map((fallback, index) => {
      const candidate = stored[index];
      const brush = BRUSHES.includes(candidate?.brush as Brush) ? candidate!.brush as Brush : fallback.brush;
      const color = normalizeStoredColor(candidate?.color, fallback.color);
      const level = Number.isInteger(candidate?.level) && candidate!.level! >= 0 && candidate!.level! < 4 ? candidate!.level! : fallback.level;
      const legacyWidth = BRUSH_WIDTHS[brush][level];
      const width = typeof candidate?.width === 'number' && Number.isFinite(candidate.width)
        ? Math.max(0.3, Math.min(48, candidate.width))
        : legacyWidth;
      return { brush, color, level, width };
    });
  });
  const [activePenPreset, setActivePenPreset] = useState(() => Math.max(0, Math.min(2, readJSON<number>(ACTIVE_PEN_PRESET_KEY, 0) | 0)));
  const [quickColors, setQuickColors] = useState<[string, string, string]>(() =>
    normalizeQuickColors(readJSON(QUICK_COLORS_KEY, DEFAULT_QUICK_COLORS)));
  const [sel, setSel] = useState<{ key: string; ids: string[] }>({ key: '', ids: [] });
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [annTick, setAnnTick] = useState(0);
  const [, setHistTick] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const wheelTargetRef = useRef<{ top: number; left: number } | null>(null);
  const wheelRafRef = useRef(0);
  const lastWheelAtRef = useRef(0);
  const wheelBurstRef = useRef(0);
  const cancelWheelMotion = useCallback(() => {
    if (wheelRafRef.current) cancelAnimationFrame(wheelRafRef.current);
    wheelRafRef.current = 0;
    wheelTargetRef.current = null;
  }, []);
  const animateScrollTarget = useCallback(() => {
    if (wheelRafRef.current) return;
    const step = () => {
      const el = containerRef.current;
      const target = wheelTargetRef.current;
      if (!el || !target) { wheelRafRef.current = 0; return; }
      const dy = target.top - el.scrollTop;
      const dx = target.left - el.scrollLeft;
      if (Math.abs(dy) < 0.8 && Math.abs(dx) < 0.8) {
        el.scrollTop = target.top;
        el.scrollLeft = target.left;
        wheelTargetRef.current = null;
        wheelRafRef.current = 0;
        return;
      }
      const easing = Math.max(0.22, Math.min(0.42, 0.16 + scrollGain(scrollSettingsRef.current) * 0.12));
      el.scrollTop += dy * easing;
      el.scrollLeft += dx * easing;
      wheelRafRef.current = requestAnimationFrame(step);
    };
    wheelRafRef.current = requestAnimationFrame(step);
  }, []);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const fullscreenPageSizes = useMemo(() => sizes?.map((size) =>
    pageSettings.rotation === 90 || pageSettings.rotation === 270
      ? { width: size.h, height: size.w }
      : { width: size.w, height: size.h },
  ) ?? [], [sizes, pageSettings.rotation]);
  const fullscreenViewMode: FullscreenFitMode = fullscreenFitMode === 'auto'
    ? defaultFullscreenFitMode({ width: box.w, height: box.h }, fullscreenPageSizes, pageSettings.turnMode === 'spread', page - 1)
    : fullscreenFitMode;
  const fullscreenFit = isFs && box.w > 0 && box.h > 0 && fullscreenPageSizes.length > 0;
  const fullscreenFrame = useMemo(
    () => fullscreenFit && sizes?.length
      ? fullscreenPageFrame({ width: box.w, height: box.h }, fullscreenPageSizes, pageSettings.turnMode === 'spread', fullscreenViewMode, fullscreenZoom)
      : null,
    [fullscreenFit, box.w, box.h, sizes, fullscreenPageSizes, fullscreenViewMode, fullscreenZoom, pageSettings.turnMode],
  );
  const pageInset = fullscreenFrame?.inset ?? 12;
  const pageGap = fullscreenFrame?.gap ?? GAP;
  const pagePad = fullscreenFit ? 0 : 12;
  const bottomPad = fullscreenFit ? 0 : 24;
  const viewDataRef = useRef<DocumentViewState>({
    page, zoom, fit, layer, overlay,
    scrollTop: Number.isFinite(initialView.scrollTop) ? Math.max(0, initialView.scrollTop!) : 0,
    scrollLeft: Number.isFinite(initialView.scrollLeft) ? Math.max(0, initialView.scrollLeft!) : 0,
    anchorPage: Number.isFinite(initialView.anchorPage) ? Math.max(1, Math.floor(initialView.anchorPage!)) : undefined,
    anchorOffset: Number.isFinite(initialView.anchorOffset) ? Math.max(0, Math.min(1, initialView.anchorOffset!)) : undefined,
    prefs,
  });
  viewDataRef.current = {
    ...viewDataRef.current, page, zoom, fit, layer, overlay, prefs,
    scrollTop: viewDataRef.current.scrollTop,
    scrollLeft: viewDataRef.current.scrollLeft,
  };
  const viewSaveTimer = useRef<number | null>(null);
  const viewReadyRef = useRef(false);
  const onScrollContainerRef = useRef(onScrollContainer);
  const sizeCacheTimer = useRef<number | null>(null);
  const sizesRef = useRef(sizes);
  sizesRef.current = sizes;
  const layoutRef = useRef<Layout | null>(null);
  onScrollContainerRef.current = onScrollContainer;
  const scheduleViewSave = useCallback(() => {
    if (!viewReadyRef.current) return;
    if (viewSaveTimer.current != null) window.clearTimeout(viewSaveTimer.current);
    viewSaveTimer.current = window.setTimeout(() => {
      viewSaveTimer.current = null;
      const scrollTop = containerRef.current?.scrollTop ?? viewDataRef.current.scrollTop;
      const scrollLeft = containerRef.current?.scrollLeft ?? viewDataRef.current.scrollLeft ?? 0;
      const saved = { ...viewDataRef.current, scrollTop, scrollLeft, ...(layoutRef.current ? viewAnchor(layoutRef.current, scrollTop, scrollLeft) : {}) };
      viewDataRef.current = saved;
      writeJSON(viewKey(docId), saved);
    }, 280);
  }, [docId]);

  useEffect(() => {
    const issues = [
      ...inspectAndPreserveInvalidColors({ storageKey: PREFS_KEY, source: 'global-tool-prefs', fields: ['ink', 'hl'] }),
      ...inspectAndPreserveInvalidColors({ storageKey: `${PREFS_KEY}:${docId}`, source: 'document-tool-prefs', fields: ['ink', 'hl'] }),
      ...inspectAndPreserveInvalidColors({ storageKey: viewKey(docId), source: 'document-view-state', fields: ['prefs.ink', 'prefs.hl'] }),
      ...inspectAndPreserveInvalidColors({ storageKey: PEN_PRESETS_KEY, source: 'pen-presets', fields: ['0.color', '1.color', '2.color'] }),
    ];
    for (const issue of issues) {
      recordPdfRuntimeEvent({
        source: issue.source === 'pen-presets' ? 'pen-presets' : 'tool-preferences',
        outcome: 'warning',
        code: 'stored-color-normalized',
        valueType: `${issue.field}:${issue.valueType}`,
        runtime: getPdfRuntimeInfo(),
      });
    }
  }, [docId]);
  useEffect(() => {
    writeJSON(PREFS_KEY, prefs);
    writeJSON(`${PREFS_KEY}:${docId}`, prefs);
  }, [prefs, docId]);
  useEffect(() => writeJSON(TB_KEY, tb), [tb]);
  useEffect(() => writeJSON(TB_PRESENTATION_KEY, toolbarPresentation), [toolbarPresentation]);
  useEffect(() => writeJSON(SMART_DOCK_KEY, smartDock), [smartDock]);
  useEffect(() => {
    if (isFs) setTb((current) => current.hidden ? { ...current, hidden: false } : current);
  }, [isFs]);
  useEffect(() => {
    if (isFs && !previousFullscreen.current) {
      fullscreenRestoreView.current = { zoom, fit };
      setFullscreenFitMode('auto');
      setFullscreenZoom(1);
      recenterFullscreenAfterLayout.current = true;
      setFullscreenRecenterRequest((request) => request + 1);
    } else if (!isFs && previousFullscreen.current && fullscreenRestoreView.current) {
      const previousView = fullscreenRestoreView.current;
      fullscreenRestoreView.current = null;
      setFit(previousView.fit);
      setZoom(previousView.zoom);
      setFullscreenFitMode('auto');
      setFullscreenZoom(1);
      recenterFullscreenAfterLayout.current = false;
      fitApplied.current = false;
    }
    previousFullscreen.current = isFs;
  }, [isFs]);
  useEffect(() => writeJSON(PEN_PRESETS_KEY, penPresets), [penPresets]);
  useEffect(() => writeJSON(ACTIVE_PEN_PRESET_KEY, activePenPreset), [activePenPreset]);
  useEffect(() => writeJSON(QUICK_COLORS_KEY, quickColors), [quickColors]);
  useEffect(() => writeJSON(PEN_SETTINGS_KEY, penSettings), [penSettings]);
  useEffect(() => writeJSON(pptxAnnotationsKey, pptxAnnotationsVisible), [pptxAnnotationsKey, pptxAnnotationsVisible]);
  useEffect(() => {
    let active = true;
    setHasPptxRecovery(false);
    if (meta?.kind !== 'pptx') return () => { active = false; };
    void hasPresentationAnnotationRecovery(docId).then((available) => {
      if (active) setHasPptxRecovery(available);
    }).catch(() => {
      if (active) setHasPptxRecovery(false);
    });
    return () => { active = false; };
  }, [docId, meta?.kind]);
  useEffect(() => { scheduleViewSave(); }, [page, zoom, fit, layer, overlay, prefs, scheduleViewSave]);
  useEffect(() => {
    onScrollContainerRef.current?.(pane, containerRef.current);
    return () => onScrollContainerRef.current?.(pane, null);
  }, [docId, pane]);
  useEffect(() => () => {
    if (viewSaveTimer.current != null) window.clearTimeout(viewSaveTimer.current);
    if (!viewReadyRef.current) return;
    const scrollTop = containerRef.current?.scrollTop ?? viewDataRef.current.scrollTop;
    const scrollLeft = containerRef.current?.scrollLeft ?? viewDataRef.current.scrollLeft ?? 0;
    writeJSON(viewKey(docId), { ...viewDataRef.current, scrollTop, scrollLeft, ...(layoutRef.current ? viewAnchor(layoutRef.current, scrollTop, scrollLeft) : {}) });
  }, [docId]);

  const startPage = useRef(initialPage);
  const initialScrollTop = useRef(Number.isFinite(initialView.scrollTop) ? Math.max(0, initialView.scrollTop!) : 0);
  const known = useRef<Uint8Array>(new Uint8Array(0));

  /* ---------- load document ---------- */
  useEffect(() => {
    let alive = true;
    let lease: PdfDocumentLease | null = null;
    let loadedPptx: PptxRenderer | null = null;
    let loadedImageUrl: string | null = null;
    let documentKind: DocMeta['kind'] | 'unknown' = 'unknown';
    const controller = new AbortController();
    setImageNoteUrl(null);
    (async () => {
      try {
        const m = await getDoc(docId);
        if (!alive) return;
        if (!m) {
          cancelPdfTiming('open', docId);
          setLoadError('لم يتم العثور على هذا الملف في المكتبة المحلية');
          return;
        }
        documentKind = m.kind;
        if (m.kind === 'pdf') beginPdfTiming('open', docId);
        setMeta(m);
        setLoadError(null);
        const savedPage = Number.isFinite(initialView.page) ? initialView.page! : (m.lastPage || 1);
        const sp = Math.min(Math.max(1, savedPage), m.pageCount);
        startPage.current = sp;
        initialScrollTop.current = Number.isFinite(initialView.scrollTop) ? Math.max(0, initialView.scrollTop!) : 0;
        setPage(sp);
        updateDoc(docId, { openedAt: Date.now() }, true).catch(() => undefined);
        if (m.kind === 'note') {
          cancelPdfTiming('open', docId);
          setPptxRenderer(null);
          setPdf(null);
          if (m.imageNote) {
            const imageBlob = await getBlob(docId);
            if (!imageBlob) throw new Error('بيانات الصورة غير موجودة في التخزين المحلي');
            if (!alive) return;
            loadedImageUrl = URL.createObjectURL(imageBlob);
            setImageNoteUrl(loadedImageUrl);
            const imageSize = Number.isFinite(m.pageWidth) && Number.isFinite(m.pageHeight)
              && m.pageWidth! > 0 && m.pageHeight! > 0
              ? { w: m.pageWidth!, h: m.pageHeight! }
              : NOTE_SIZE;
            setSizes(Array.from({ length: m.pageCount }, () => imageSize));
          } else {
            setImageNoteUrl(null);
            setSizes(Array.from({ length: m.pageCount }, () => NOTE_SIZE));
          }
          return;
        }
        setImageNoteUrl(null);
        const blob = await getBlob(docId);
        if (!blob) throw new Error(m.kind === 'pptx' ? 'بيانات ملف PPTX مفقودة من التخزين المحلي' : 'بيانات ملف PDF مفقودة من التخزين المحلي');
        if (!alive) return;
        if (m.kind === 'pptx') {
          cancelPdfTiming('open', docId);
          loadedPptx = await openPptxRenderer(blob);
          if (!alive) {
            loadedPptx.destroy();
            loadedPptx = null;
            return;
          }
          const info = loadedPptx.getInfo();
          const dimensions = pptxPageDimensions(info.widthEmu, info.heightEmu);
          const count = loadedPptx.slideCount;
          const pptxPage = Math.min(Math.max(1, savedPage), count);
          const pptxMeta = {
            ...m,
            pageCount: count,
            pageWidth: dimensions.width,
            pageHeight: dimensions.height,
          };
          known.current = new Uint8Array(count).fill(1);
          startPage.current = pptxPage;
          setMeta(pptxMeta);
          setPage(pptxPage);
          setPageInput(String(pptxPage));
          setPptxRenderer(loadedPptx);
          setPdf(null);
          setSizes(Array.from({ length: count }, () => ({ w: dimensions.width, h: dimensions.height })));
          updateDoc(docId, {
            pageCount: count,
            pageWidth: dimensions.width,
            pageHeight: dimensions.height,
          }, true).catch(() => undefined);
          return;
        }
        lease = await acquirePdfDocument(docId, blob, controller.signal);
        if (!alive) { lease.release(); lease = null; return; }
        const doc = lease.pdf;
        if (!alive) return;
        const n = doc.numPages;
        const meta2 = n !== m.pageCount ? { ...m, pageCount: n } : m;
        startPage.current = Math.min(sp, n);
        // Restore known page geometries, but never walk every page on open.
        const cached = readJSON<Array<[number, number] | null> | null>(sizeKey(docId), null);
        const cachedSizes = cached?.length === n ? cached.map((entry) => {
          if (!Array.isArray(entry) || entry.length < 2) return null;
          const [w, h] = entry;
          return Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0 ? { w, h } : null;
        }) : null;
        known.current = new Uint8Array(n);
        const fallback = cachedSizes?.[startPage.current - 1] ?? cachedSizes?.find((entry): entry is Size => entry !== null) ?? { w: 595, h: 842 };
        const initial = Array.from({ length: n }, (_, index) => {
          const s = cachedSizes?.[index];
          if (s) known.current[index] = 1;
          return s ?? fallback;
        });
        if (!cachedSizes?.[startPage.current - 1]) {
          const firstVisible = await doc.getPage(startPage.current);
          const viewport = firstVisible.getViewport({ scale: 1 });
          firstVisible.cleanup();
          initial[startPage.current - 1] = { w: Math.round(viewport.width * 100) / 100, h: Math.round(viewport.height * 100) / 100 };
          known.current[startPage.current - 1] = 1;
        }
        if (!alive) return;
        setMeta(meta2);
        setPptxRenderer(null);
        setPdf(doc);
        setSizes(initial);
        beginPdfTiming('firstPage', docId, startPage.current);
        finishPdfTiming('open', docId);
      } catch (e) {
        if (alive && (e as { name?: string })?.name !== 'AbortError') {
          cancelPdfTiming('open', docId);
          cancelPdfTiming('firstPage', docId);
          if (documentKind === 'pdf') {
            recordPdfImportFailure(e, 'workspace-open', getPdfRuntimeInfo());
            setLoadError(friendlyPdfError(e));
          } else {
            setLoadError(documentKind === 'pptx' ? friendlyPptxError(e) : (e as Error)?.message || 'تعذر فتح المستند');
          }
        }
      }
    })();
    return () => {
      alive = false;
      controller.abort();
      lease?.release();
      loadedPptx?.destroy();
      if (loadedImageUrl) URL.revokeObjectURL(loadedImageUrl);
      cancelPdfTiming('open', docId);
      cancelPdfTiming('firstPage', docId);
    };
  }, [docId, initialView]);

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
    if (sizeCacheTimer.current != null) window.clearTimeout(sizeCacheTimer.current);
    sizeCacheTimer.current = window.setTimeout(() => {
      sizeCacheTimer.current = null;
      const currentSizes = sizesRef.current;
      if (currentSizes) writeJSON(sizeKey(docId), currentSizes.map((size, index) => known.current[index] ? [size.w, size.h] : null));
    }, 900);
  }, [applySizes, docId]);

  const onPageRendered = useCallback((renderedPage: number) => {
    if (meta?.kind !== 'pdf') return;
    finishPdfTiming('firstPage', docId, renderedPage);
    finishPdfTiming('pageJump', docId, renderedPage);
    if (renderedPage === page) finishPdfTiming('documentSwitch', docId, renderedPage);
  }, [docId, meta?.kind, page]);

  useEffect(() => {
    return () => {
      if (sizeCacheTimer.current != null) window.clearTimeout(sizeCacheTimer.current);
      const currentSizes = sizesRef.current;
      if (currentSizes) {
        const snapshot = currentSizes.map((size, index) => {
          const pending = pendingSizes.current.get(index);
          const value = pending ?? size;
          return known.current[index] ? [value.w, value.h] as [number, number] : null;
        });
        writeJSON(sizeKey(docId), snapshot);
      }
    };
  }, [docId]);

  /* ---------- layout ---------- */
  const layout = useMemo<Layout | null>(() => {
    if (!sizes) return null;
    const rotated = pageSettings.rotation === 90 || pageSettings.rotation === 270;
    const pages = sizes.map((size) => rotated ? { w: size.h, h: size.w } : size);
    const spread = pageSettings.turnMode === 'spread';
    const ws = pages.map((size, index) => Math.round(fullscreenFrame?.pageWidths[index] ?? size.w * zoom));
    const hs = pages.map((size, index) => Math.round(fullscreenFrame?.pageHeights[index] ?? size.h * zoom));
    const tops = Array.from({ length: sizes.length }, () => 0);
    const lefts = Array.from({ length: sizes.length }, () => 0);
    const horizontal = !spread && (
      pageSettings.scrollDirection === 'horizontal' ||
      (pageSettings.scrollDirection === 'auto' && pages[0].w > pages[0].h)
    );
    let maxW = 0, maxPtW = 0, total = 0, totalWidth = 0;
    if (horizontal) {
      const maxH = Math.max(...hs, fullscreenFit && fullscreenViewMode === 'page' ? box.h : 1);
      let x = pageInset;
      for (let i = 0; i < sizes.length; i++) {
        lefts[i] = x;
        tops[i] = pagePad + Math.round((maxH - hs[i]) / 2);
        x += ws[i] + pageGap;
        maxPtW = Math.max(maxPtW, pages[i].w);
      }
      maxW = x - pageGap - pageInset;
      totalWidth = maxW + pageInset * 2;
      total = maxH + pagePad + bottomPad;
    } else if (spread) {
      let y = pagePad;
      const rows: Array<{ start: number; end: number; width: number; height: number }> = [];
      for (let start = 0; start < sizes.length; start += 2) {
        const end = Math.min(start + 1, sizes.length - 1);
        const width = ws[start] + (end !== start ? pageGap + ws[end] : 0);
        const height = Math.max(hs[start], hs[end]);
        rows.push({ start, end, width, height: fullscreenFit && fullscreenViewMode === 'page' ? Math.max(box.h, height) : height });
        maxW = Math.max(maxW, width);
        maxPtW = Math.max(maxPtW, pages[start].w + (end !== start ? pages[end].w : 0));
      }
      for (const row of rows) {
        let x = pageInset + Math.round((maxW - row.width) / 2);
        const pageHeight = Math.max(hs[row.start], hs[row.end]);
        const pageTop = y + Math.round((row.height - pageHeight) / 2);
        for (let i = row.start; i <= row.end; i++) {
          tops[i] = pageTop;
          lefts[i] = x;
          x += ws[i] + pageGap;
        }
        y += row.height + pageGap;
      }
      total = y - pageGap + bottomPad;
      maxW += pageInset * 2;
      totalWidth = maxW;
    } else {
      let y = pagePad;
      for (let i = 0; i < sizes.length; i++) {
        const slotHeight = fullscreenFit && fullscreenViewMode === 'page' ? Math.max(box.h, hs[i]) : hs[i];
        tops[i] = y + Math.round((slotHeight - hs[i]) / 2);
        y += slotHeight + pageGap;
        maxW = Math.max(maxW, ws[i]);
        maxPtW = Math.max(maxPtW, pages[i].w);
      }
      total = y - pageGap + bottomPad;
      totalWidth = maxW + pageInset * 2;
    }
    return { tops, lefts, hs, ws, total, totalWidth, maxW, maxPtW, horizontal };
  }, [sizes, zoom, fullscreenFrame, pageInset, pageGap, pagePad, bottomPad, pageSettings.rotation, pageSettings.turnMode, pageSettings.scrollDirection, fullscreenFit, fullscreenViewMode, box.h]);
  layoutRef.current = layout;
  const centerFullscreenPage = useCallback(() => {
    const el = containerRef.current;
    const currentLayout = layoutRef.current;
    if (!el || !currentLayout || !currentLayout.ws.length) return;
    const currentIndex = Math.min(currentLayout.ws.length - 1, Math.max(0, page - 1));
    const spreadStart = pageSettings.turnMode === 'spread' ? Math.floor(currentIndex / 2) * 2 : currentIndex;
    const spreadEnd = pageSettings.turnMode === 'spread'
      ? Math.min(spreadStart + 1, currentLayout.ws.length - 1)
      : spreadStart;
    const contentWidth = Math.max(box.w, currentLayout.totalWidth);
    const left = currentLayout.horizontal
      ? currentLayout.lefts[spreadStart]
      : pageSettings.turnMode === 'spread'
        ? (contentWidth - currentLayout.maxW) / 2 + currentLayout.lefts[spreadStart]
        : (contentWidth - currentLayout.ws[spreadStart]) / 2;
    const rowWidth = currentLayout.ws.slice(spreadStart, spreadEnd + 1).reduce((sum, width) => sum + width, 0)
      + Math.max(0, spreadEnd - spreadStart) * pageGap;
    const rowHeight = Math.max(...currentLayout.hs.slice(spreadStart, spreadEnd + 1));
    const nextLeft = Math.max(0, left + (rowWidth - el.clientWidth) / 2);
    const nextTop = Math.max(0, currentLayout.tops[spreadStart] + (rowHeight - el.clientHeight) / 2);
    el.scrollTo({
      left: Math.min(nextLeft, Math.max(0, el.scrollWidth - el.clientWidth)),
      top: Math.min(nextTop, Math.max(0, el.scrollHeight - el.clientHeight)),
      behavior: 'smooth',
    });
  }, [box.w, page, pageGap, pageSettings.turnMode]);
  const pageCount = sizes?.length ?? meta?.pageCount ?? 1;
  const spreadStartPage = Math.floor((page - 1) / 2) * 2 + 1;
  const canGoPrevious = pageSettings.turnMode === 'spread' ? spreadStartPage > 1 : page > 1;
  const canGoNext = pageSettings.turnMode === 'spread' ? spreadStartPage + 2 <= pageCount : page < pageCount;
  useEffect(() => {
    if (pageSettings.turnMode === 'spread') {
      setScrollAxis('vertical');
      return;
    }
    if (pageSettings.scrollDirection !== 'auto') {
      setScrollAxis(pageSettings.scrollDirection);
      return;
    }
    const size = sizes?.[0];
    if (!size) { setScrollAxis('vertical'); return; }
    const rotated = pageSettings.rotation === 90 || pageSettings.rotation === 270;
    const width = rotated ? size.h : size.w;
    const height = rotated ? size.w : size.h;
    setScrollAxis(width > height ? 'horizontal' : 'vertical');
  }, [pageSettings.scrollDirection, pageSettings.turnMode, pageSettings.rotation, sizes, setScrollAxis]);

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
    if (isFs || !fit || !sizes || !box.w) return;
    const explicitlyRequested = lastFitRequest.current !== fitRequest;
    // In a multi-document workspace, apply Fit on open or on command, not on every divider/window resize.
    if (pageSettings.preserveViewOnResize && fitApplied.current && !explicitlyRequested) return;
    if (fit === 'width') {
      const horizontalInset = isFs ? 0 : 24;
      setZoom(Math.max(0.25, Math.min(4, (box.w - horizontalInset) / maxPtW)));
    } else {
      const s = sizes[pageRef.current - 1] ?? sizes[0];
      setZoom(Math.max(0.2, Math.min(4, Math.min((box.w - 24) / s.w, (box.h - pagePad - bottomPad) / s.h))));
    }
    fitApplied.current = true;
    lastFitRequest.current = fitRequest;
  }, [fit, fitRequest, isFs, preserveZoomOnResize, pageSettings.preserveViewOnResize, sizes, box, maxPtW, pagePad, bottomPad]);

  const zoomBy = useCallback((f: number) => {
    if (isFs) {
      setFullscreenZoom((value) => Math.max(0.25, Math.min(4, Math.round(value * f * 100) / 100)));
      return;
    }
    setFit(null);
    setZoom((value) => Math.max(0.25, Math.min(4, Math.round(value * f * 100) / 100)));
  }, [isFs]);
  pinchZoomRef.current = zoomBy;

  /* ---------- scroll tracking: visible range + active page ---------- */
  const anchor = useRef({ i: 0, off: 0 });
  const pendingLayoutPage = useRef<number | null>(null);
  const navLock = useRef(0);
  const navTarget = useRef<number | null>(null);
  const didInit = useRef(false);
  const rafId = useRef(0);

  const measure = useCallback(() => {
    const el = containerRef.current, Lo = layoutRef.current;
    if (!el || !Lo || !Lo.tops.length) return;
    const position = Lo.horizontal ? el.scrollLeft : el.scrollTop;
    const viewport = Lo.horizontal ? el.clientWidth || 1 : el.clientHeight || 1;
    const starts = Lo.horizontal ? Lo.lefts : Lo.tops;
    const extents = Lo.horizontal ? Lo.ws : Lo.hs;
    const last = starts.length - 1;
    let vf = lastStart(starts, position);
    if (starts[vf] + extents[vf] <= position && vf < last) vf++;
    if (pageSettings.turnMode === 'spread') while (vf > 0 && starts[vf - 1] === starts[vf]) vf--;
    let vl = lastStart(starts, position + viewport);
    while (vl < last && starts[vl] + extents[vl] < position + viewport) vl++;
    const target = position + viewport * 0.38;
    let cur = lastStart(starts, target);
    if (starts[cur] + extents[cur] < target && cur < last) cur++;
    if (pageSettings.turnMode === 'spread') {
      const rowStart = Math.floor(cur / 2) * 2;
      const currentRowStart = Math.floor((page - 1) / 2) * 2;
      cur = rowStart === currentRowStart ? page - 1 : rowStart;
    }
    anchor.current = { i: vf, off: (position - starts[vf]) / Math.max(1, extents[vf]) };
    setRange((r) => (r.vf === vf && r.vl === vl ? r : { vf, vl }));
    if (performance.now() > navLock.current) { navTarget.current = null; setPage(cur + 1); }
  }, [pageSettings.turnMode, page]);
  const onScroll = useCallback(() => {
    if (containerRef.current) {
      viewDataRef.current.scrollTop = containerRef.current.scrollTop;
      viewDataRef.current.scrollLeft = containerRef.current.scrollLeft;
    }
    scheduleViewSave();
    if (rafId.current) return;
    rafId.current = requestAnimationFrame(() => {
      rafId.current = 0;
      measure();
      const el = containerRef.current;
      const currentLayout = layoutRef.current;
      if (el && currentLayout) {
        viewDataRef.current = { ...viewDataRef.current, scrollTop: el.scrollTop, scrollLeft: el.scrollLeft, ...viewAnchor(currentLayout, el.scrollTop, el.scrollLeft) };
      }
    });
  }, [measure, scheduleViewSave]);
  useEffect(() => () => cancelAnimationFrame(rafId.current), []);

  // Keep the reading position stable across zoom, fit and lazily discovered page sizes.
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el || !layout) return;
    if (!didInit.current) {
      if (!box.h) return;
      didInit.current = true;
      const savedAnchorPage = Number.isFinite(initialView.anchorPage)
        ? Math.max(1, Math.min(layout.tops.length, Math.floor(initialView.anchorPage!))) - 1
        : -1;
      const savedAnchorOffset = Number.isFinite(initialView.anchorOffset)
        ? Math.max(0, Math.min(1, initialView.anchorOffset!))
        : 0;
      const starts = layout.horizontal ? layout.lefts : layout.tops;
      const extents = layout.horizontal ? layout.ws : layout.hs;
      const savedPosition = savedAnchorPage >= 0
        ? starts[savedAnchorPage] + savedAnchorOffset * extents[savedAnchorPage]
        : layout.horizontal
          ? initialView.scrollLeft ?? Math.max(0, layout.lefts[startPage.current - 1] - 12)
          : initialScrollTop.current > 0 ? initialScrollTop.current : Math.max(0, layout.tops[startPage.current - 1] - 12);
      if (savedAnchorPage >= 0) anchor.current = { i: savedAnchorPage, off: savedAnchorOffset };
      if (layout.horizontal) el.scrollLeft = Math.max(0, Math.min(savedPosition, layout.totalWidth - el.clientWidth));
      else el.scrollTop = Math.max(0, Math.min(savedPosition, layout.total - el.clientHeight));
      viewReadyRef.current = true;
      viewDataRef.current.scrollTop = el.scrollTop;
      viewDataRef.current.scrollLeft = el.scrollLeft;
      setViewReady(true);
    } else if (navTarget.current != null && performance.now() < navLock.current) {
      if (layout.horizontal) el.scrollLeft = Math.max(0, layout.lefts[navTarget.current] - 12);
      else el.scrollTop = Math.max(0, layout.tops[navTarget.current] - 12);
    } else {
      const a = anchor.current;
      const pending = pendingLayoutPage.current;
      const i = pending == null ? Math.min(a.i, layout.tops.length - 1) : Math.min(Math.max(0, pending), layout.tops.length - 1);
      const offset = pending == null ? a.off : 0;
      pendingLayoutPage.current = null;
      const starts = layout.horizontal ? layout.lefts : layout.tops;
      const extents = layout.horizontal ? layout.ws : layout.hs;
      const position = starts[i] + offset * extents[i];
      if (layout.horizontal) el.scrollLeft = position;
      else el.scrollTop = position;
    }
    measure();
    const position = viewAnchor(layout, el.scrollTop, el.scrollLeft);
    viewDataRef.current = { ...viewDataRef.current, scrollTop: el.scrollTop, scrollLeft: el.scrollLeft, ...position };
  }, [layout, box.h, box.w, measure, initialView.anchorPage, initialView.anchorOffset, initialView.scrollLeft]);
  useLayoutEffect(() => {
    if (!isFs || !recenterFullscreenAfterLayout.current || !layout) return;
    recenterFullscreenAfterLayout.current = false;
    centerFullscreenPage();
  }, [centerFullscreenPage, fullscreenRecenterRequest, isFs, layout]);

  const goPage = useCallback((n: number) => {
    const el = containerRef.current, Lo = layoutRef.current;
    if (!Lo) return;
    const next = Math.min(Math.max(1, Math.floor(n)), Lo.tops.length);
    if (meta?.kind === 'pdf') beginPdfTiming('pageJump', docId, next);
    const horizontal = Lo.horizontal;
    const position = horizontal ? Lo.lefts[next - 1] : Lo.tops[next - 1];
    const extent = horizontal ? Lo.totalWidth : Lo.total;
    const viewport = horizontal ? el?.clientWidth ?? 0 : el?.clientHeight ?? 0;
    const target = Math.min(Math.max(0, position - 12), Math.max(0, extent - viewport));
    setPage(next);
    navTarget.current = next - 1;
    cancelWheelMotion();
    const currentPosition = horizontal ? el?.scrollLeft ?? 0 : el?.scrollTop ?? 0;
    const far = el ? Math.abs(currentPosition - target) > viewport * 3 : true;
    navLock.current = performance.now() + (far ? 250 : 750);
    el?.scrollTo({ [horizontal ? 'left' : 'top']: target, behavior: scrollSettingsRef.current.smooth && !far ? 'smooth' : 'auto' });
    anchor.current = { i: next - 1, off: 0 };
    viewDataRef.current = { ...viewDataRef.current, page: next, scrollTop: horizontal ? el?.scrollTop ?? 0 : target, scrollLeft: horizontal ? target : el?.scrollLeft ?? 0, anchorPage: next, anchorOffset: 0 };
    requestAnimationFrame(() => {
      const canvas = document.querySelector<HTMLCanvasElement>(`[data-testid="page-slot-${next}"] canvas`);
      if (canvas && canvas.width > 0 && canvas.height > 0) finishPdfTiming('pageJump', docId, next);
    });
  }, [cancelWheelMotion, docId, meta?.kind]);
  const stepPage = useCallback((direction: -1 | 1) => {
    if (pageSettings.turnMode === 'spread') {
      const groupStart = Math.floor((page - 1) / 2) * 2 + 1;
      const target = groupStart + direction * 2;
      if (target < 1 || target > pageCount) return;
      goPage(target);
      return;
    }
    goPage(page + direction * (pageSettings.navigationStep || 1));
  }, [goPage, page, pageCount, pageSettings.navigationStep, pageSettings.turnMode]);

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
        .then((o) => {
          const invalidTypes = new Set(o.filter((item) => !isSupportedStoredColor(item.color)).map((item) => colorValueType(item.color)));
          for (const valueType of invalidTypes) {
            recordPdfRuntimeEvent({
              source: 'annotations', outcome: 'warning', code: 'stored-annotation-color-fallback',
              valueType, runtime: getPdfRuntimeInfo(),
            });
          }
          if (!cache.current.has(k)) cache.current.set(k, o);
        })
        .catch((e) => setSaveError(`تعذر تحميل التعليقات: ${(e as Error).message}`))
        .finally(() => { loading.current.delete(k); setAnnTick((n) => n + 1); });
    }
  }, []);

  const renderPadding = renderNeighborPages ? 1 : 0;
  const rf = Math.max(0, range.vf - renderPadding);
  const rl = Math.min(pageCount - 1, range.vl + renderPadding);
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

  const loadAnnotationRecord = useCallback(async (key: string) => {
    if (cache.current.has(key)) return cache.current.get(key) ?? [];
    const objects = await getAnnotations(key);
    cache.current.set(key, objects);
    loading.current.delete(key);
    setAnnTick((n) => n + 1);
    return objects;
  }, []);
  const commitGeometryObject = useCallback((object: AnnObj) => {
    const key = annKey(docId, 'page', page);
    void loadAnnotationRecord(key).then((objects) => commit(key, [...objects, object]))
      .catch((error) => setSaveError(`تعذر حفظ الشكل: ${(error as Error).message}`));
  }, [commit, docId, loadAnnotationRecord, page]);

  const clearPptxSlideAnnotations = useCallback(async () => {
    if (meta?.kind !== 'pptx') return;
    await flush();
    const keys = [annKey(docId, 'page', page), annKey(docId, 'board', page)];
    for (const key of keys) {
      const current = await loadAnnotationRecord(key);
      if (current.length) commit(key, []);
    }
    toast({ title: t('تم مسح تعليقات الشريحة الحالية', 'Current slide annotations cleared') });
  }, [commit, docId, flush, loadAnnotationRecord, meta?.kind, page, t, toast]);

  const clearAllPptxAnnotations = useCallback(async () => {
    if (meta?.kind !== 'pptx') return;
    await flush();
    try {
      const result = await clearPresentationAnnotations(docId);
      const keySet = new Set(result.clearedKeys);
      for (const key of result.clearedKeys) {
        cache.current.set(key, []);
        pending.current.delete(key);
        loading.current.delete(key);
      }
      undoStack.current = undoStack.current.filter((entry) => !keySet.has(entry.key));
      redoStack.current = redoStack.current.filter((entry) => !keySet.has(entry.key));
      setHasPptxRecovery(result.recoveryCount > 0);
      setSaveState('saved');
      setSaveError(null);
      setAnnTick((n) => n + 1);
      setHistTick((n) => n + 1);
      toast({
        title: t('تم مسح تعليقات العرض', 'Presentation annotations cleared'),
        description: result.clearedCount
          ? t('يمكن استعادتها من لوحة العرض.', 'You can restore them from presentation actions.')
          : t('لم تكن هناك تعليقات محفوظة.', 'There were no saved annotations.'),
      });
    } catch (error) {
      toast({ title: t('تعذر مسح التعليقات', 'Could not clear annotations'), description: (error as Error)?.message, variant: 'destructive' });
    }
  }, [docId, flush, meta?.kind, t, toast]);

  const restorePptxAnnotations = useCallback(async () => {
    if (meta?.kind !== 'pptx') return;
    await flush();
    try {
      const result = await restorePresentationAnnotations(docId);
      for (const [key, objects] of result.entries) {
        const before = cache.current.get(key) ?? [];
        if (before !== objects) {
          undoStack.current.push({ key, before, after: objects });
          if (undoStack.current.length > 200) undoStack.current.shift();
          cache.current.set(key, objects);
        }
      }
      redoStack.current = [];
      setHasPptxRecovery(result.recoveryCount > 0);
      setAnnTick((n) => n + 1);
      setHistTick((n) => n + 1);
      toast({
        title: t('تمت استعادة التعليقات', 'Annotations restored'),
        description: t(`استُعيدت بيانات ${result.restoredCount} شريحة.`, `Restored annotation data for ${result.restoredCount} slide(s).`),
      });
    } catch (error) {
      toast({ title: t('تعذرت استعادة التعليقات', 'Could not restore annotations'), description: (error as Error)?.message, variant: 'destructive' });
    }
  }, [docId, flush, meta?.kind, t, toast]);

  const exportPptxDocument = useCallback(async (format: 'pdf' | 'pptx') => {
    if (meta?.kind !== 'pptx' || !pptxRenderer) return;
    setPptxExportBusy(format);
    try {
      await flush();
      const { exportPresentationPdf, exportPresentationPptx } = await import('@/lib/pptx-export');
      const readPageAnnotations = (slide: number) => getAnnotations(annKey(docId, 'page', slide));
      const bytes = format === 'pdf'
        ? await exportPresentationPdf(pptxRenderer, readPageAnnotations)
        : await exportPresentationPptx(pptxRenderer, readPageAnnotations);
      const ext = format === 'pdf' ? 'pdf' : 'pptx';
      const stableBytes = new Uint8Array(bytes.length);
      stableBytes.set(bytes);
      downloadLocalFile(stableBytes.buffer, format === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.presentationml.presentation', safePptxDownloadName(meta.title, ext));
      toast({
        title: t('اكتمل التصدير المحلي', 'Local export complete'),
        description: format === 'pdf'
          ? t('تم إنشاء PDF مع التعليقات دون تعديل العرض الأصلي.', 'Annotated PDF created; the original presentation was not changed.')
          : t('تم إنشاء نسخة PPTX بالتعليقات دون تعديل العرض الأصلي.', 'Annotated PPTX copy created; the original presentation was not changed.'),
      });
    } catch (error) {
      toast({ title: t('تعذر التصدير', 'Export failed'), description: friendlyPptxError(error), variant: 'destructive' });
    } finally {
      setPptxExportBusy(null);
    }
  }, [docId, flush, meta, pptxRenderer, t, toast]);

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
    const n = pageSettings.insertPage === 'after-current' ? Math.min(meta.pageCount + 1, page + 1) : meta.pageCount + 1;
    try {
      await flush();
      if (n <= meta.pageCount) {
        const moved: Array<{ layer: Layer; page: number; objects: AnnObj[] }> = [];
        for (const annotationLayer of ['page', 'board'] as Layer[]) {
          for (let oldPage = n; oldPage <= meta.pageCount; oldPage++) {
            moved.push({ layer: annotationLayer, page: oldPage, objects: await getAnnotations(annKey(docId, annotationLayer, oldPage)) });
          }
        }
        const final = new Map<string, AnnObj[]>();
        for (const item of moved) {
          final.set(annKey(docId, item.layer, item.page), []);
          final.set(annKey(docId, item.layer, item.page + 1), item.objects);
        }
        await saveAnnotationBatch(docId, [...final.entries()]);
        for (const key of final.keys()) cache.current.delete(key);
        undoStack.current = [];
        redoStack.current = [];
        setAnnTick((tick) => tick + 1);
      }
      await updateDoc(docId, { pageCount: n });
      setMeta({ ...meta, pageCount: n });
      navTarget.current = n - 1;
      navLock.current = performance.now() + 700;
      setPage(n);
      setSizes((s) => {
        if (!s) return s;
        const next = [...s];
        next.splice(n - 1, 0, NOTE_SIZE);
        return next;
      });
    } catch (e) {
      setSaveError((e as Error).message);
    }
  };

  /* ---------- tool props ---------- */
  const isShape = SHAPE_TOOLS.includes(prefs.tool);
  const activeColor = prefs.tool === 'highlight' ? prefs.toolColors.highlight
    : isShape ? prefs.toolColors.shape
      : prefs.tool === 'text' ? prefs.toolColors.text
        : prefs.ink;
  const widths = prefs.tool === 'highlight' ? SIZE_LEVELS.highlight
    : prefs.tool === 'text' ? SIZE_LEVELS.text
      : isShape ? SIZE_LEVELS.shape
        : prefs.tool === 'eraser' ? [6, 12, 20, 32]
          : BRUSH_WIDTHS[prefs.brush];
  const preciseWidth = prefs.tool === 'highlight' ? prefs.toolSizes.highlight
    : prefs.tool === 'eraser' ? prefs.toolSizes.eraser
      : isShape ? prefs.toolSizes.shape
        : prefs.tool === 'text' ? prefs.toolSizes.text
          : penPresets[activePenPreset]?.width ?? BRUSH_WIDTHS[prefs.brush][prefs.level];
  const [widthMin, widthMax] = prefs.tool === 'highlight' ? [1, 80]
    : prefs.tool === 'eraser' ? [2, 128]
      : prefs.tool === 'text' ? [6, 96]
        : isShape ? [0.25, 24]
          : prefs.brush === 'marker' ? [1, 48] : [0.3, 24];
  const strokeWidth = preciseWidth;
  const textSize = prefs.toolSizes.text;
  const palette = prefs.tool === 'highlight' ? HIGHLIGHT_COLORS : INK_COLORS;
  const updateActivePenPreset = (patch: Partial<PenPreset>) => setPenPresets((current) => current.map((preset, index) => index === activePenPreset ? { ...preset, ...patch } : preset));

  const setTool = useCallback((tool: Tool) => {
    setPrefs((p) => ({ ...p, tool, ...(SHAPE_TOOLS.includes(tool) ? { shape: tool as ShapeTool } : {}) }));
    if (tool !== 'select') setSel({ key: '', ids: [] });
  }, []);
  tactGestureActionRef.current = (action) => {
    if (!shortcutOwner) return;
    switch (action) {
      case 'toggleMode': changeMode(inputMode === 'write' ? 'scroll' : 'write'); break;
      case 'eraser': setTool('eraser'); break;
      case 'togglePenEraser': setTool(prefs.tool === 'eraser' ? 'pen' : 'eraser'); break;
      case 'undo': undo(); break;
      case 'redo': redo(); break;
      case 'calculator': calc.toggle(); break;
    }
  };
  const updateGeometryTools = (next: GeometryToolState | null) => {
    if (next?.tool && inputMode !== 'write') changeMode('write');
    setGeometryTools(next);
  };
  const pickColor = (c: string) => {
    if (sel.ids.length) {
      const s = new Set(sel.ids);
      commit(sel.key, (cache.current.get(sel.key) ?? []).map((o) => (s.has(o.id) ? { ...o, color: c } : o)));
    }
    setPrefs((p) => p.tool === 'highlight'
      ? { ...p, hl: c, toolColors: { ...p.toolColors, highlight: c } }
      : SHAPE_TOOLS.includes(p.tool)
        ? { ...p, ink: c, toolColors: { ...p.toolColors, shape: c } }
        : p.tool === 'text'
          ? { ...p, ink: c, toolColors: { ...p.toolColors, text: c } }
          : { ...p, ink: c });
    if (prefs.tool === 'pen') updateActivePenPreset({ color: c });
  };
  const pickQuickColor = (c: string) => {
    setPrefs((p) => p.tool === 'highlight'
      ? { ...p, hl: c, toolColors: { ...p.toolColors, highlight: c } }
      : SHAPE_TOOLS.includes(p.tool)
        ? { ...p, ink: c, toolColors: { ...p.toolColors, shape: c } }
        : p.tool === 'text'
          ? { ...p, ink: c, toolColors: { ...p.toolColors, text: c } }
          : { ...p, ink: c });
    if (prefs.tool === 'pen') updateActivePenPreset({ color: c });
  };
  const pickPenColor = (c: string) => {
    setPrefs((current) => ({ ...current, ink: c }));
    updateActivePenPreset({ color: c });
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
    setPrefs((p) => {
      const toolSizes = { ...p.toolSizes };
      if (p.tool === 'highlight') toolSizes.highlight = SIZE_LEVELS.highlight[lv]!;
      else if (p.tool === 'eraser') toolSizes.eraser = [6, 12, 20, 32][lv]!;
      else if (SHAPE_TOOLS.includes(p.tool)) toolSizes.shape = SIZE_LEVELS.shape[lv]!;
      else if (p.tool === 'text') toolSizes.text = SIZE_LEVELS.text[lv]!;
      return { ...p, level: lv, toolSizes };
    });
    if (prefs.tool === 'pen') updateActivePenPreset({ level: lv, width: BRUSH_WIDTHS[prefs.brush][lv] });
  };
  const pickPreciseWidth = (rawWidth: number) => {
    const nextWidth = Math.round(Math.max(widthMin, Math.min(widthMax, rawWidth)) * 10) / 10;
    if (sel.ids.length && (prefs.tool === 'pen' || prefs.tool === 'highlight' || isShape || prefs.tool === 'text')) {
      const selected = new Set(sel.ids);
      commit(sel.key, (cache.current.get(sel.key) ?? []).map((object) => {
        if (!selected.has(object.id)) return object;
        if (prefs.tool === 'pen' && object.type === 'pen') return { ...object, width: nextWidth };
        if (prefs.tool === 'highlight' && object.type === 'highlight') return { ...object, width: nextWidth };
        if (isShape && ['line', 'arrow', 'rect', 'ellipse', 'polyline'].includes(object.type)) return { ...object, width: nextWidth };
        if (prefs.tool === 'text' && object.type === 'text') return { ...object, size: nextWidth };
        return object;
      }));
    }
    if (prefs.tool === 'pen') {
      const level = BRUSH_WIDTHS[prefs.brush].reduce((best, width, index, list) =>
        Math.abs(width - nextWidth) < Math.abs(list[best]! - nextWidth) ? index : best, 0);
      setPrefs((current) => ({ ...current, level }));
      updateActivePenPreset({ width: nextWidth, level });
      return;
    }
    const sizeLevels = prefs.tool === 'highlight' ? SIZE_LEVELS.highlight
      : prefs.tool === 'eraser' ? [6, 12, 20, 32]
        : prefs.tool === 'text' ? SIZE_LEVELS.text
          : SIZE_LEVELS.shape;
    const level = sizeLevels.reduce((best, width, index, list) =>
      Math.abs(width - nextWidth) < Math.abs(list[best]! - nextWidth) ? index : best, 0);
    setPrefs((current) => ({
      ...current,
      level,
      toolSizes: {
        ...current.toolSizes,
        ...(current.tool === 'highlight' ? { highlight: nextWidth }
          : current.tool === 'eraser' ? { eraser: nextWidth }
            : current.tool === 'text' ? { text: nextWidth }
              : { shape: nextWidth }),
      },
    }));
  };
  const pickBrush = (b: Brush) => {
    const nextWidth = penPresets[activePenPreset]?.width ?? BRUSH_WIDTHS[b][prefs.level];
    const level = BRUSH_WIDTHS[b].reduce((best, width, index, list) =>
      Math.abs(width - nextWidth) < Math.abs(list[best]! - nextWidth) ? index : best, 0);
    setPrefs((p) => ({ ...p, brush: b, tool: 'pen', level }));
    updateActivePenPreset({ brush: b, level, width: nextWidth });
  };
  const choosePenPreset = (index: number) => {
    const preset = penPresets[index];
    if (!preset) return;
    setActivePenPreset(index);
    setPrefs((p) => ({ ...p, tool: 'pen', brush: preset.brush, ink: preset.color, level: preset.level }));
    setSel({ key: '', ids: [] });
  };

  const scrollByRemote = (axis: 'vertical' | 'horizontal', direction: -1 | 1, event?: KeyboardEvent, followSelectedAxis = true) => {
    const el = containerRef.current;
    if (!el) return;
    const settings = scrollSettingsRef.current;
    // Remapped scroll actions retain the selected-axis behavior. Smart arrow
    // navigation passes false so arrows move on their physical screen axis.
    const resolvedAxis = followSelectedAxis && axis === 'vertical' ? scrollAxis : axis;
    const extent = resolvedAxis === 'vertical' ? el.clientHeight : el.clientWidth;
    const presentationBoost = remote.presenter.presentationMode ? 1.2 : 1;
    const repeatBoost = event?.repeat ? 1.12 : 1;
    const distance = Math.max(90, Math.min(320, extent * 0.18)) * scrollGain(settings) * presentationBoost * repeatBoost;
    const top = resolvedAxis === 'vertical' ? direction * distance : 0;
    const left = resolvedAxis === 'horizontal' ? direction * distance : 0;
    const maxTop = Math.max(0, el.scrollHeight - el.clientHeight);
    const maxLeft = Math.max(0, el.scrollWidth - el.clientWidth);
    if (!settings.smooth || event?.repeat) {
      // Native smooth-scroll restarts on every key-repeat and feels like the
      // remote is lagging. Repeats advance immediately instead.
      cancelWheelMotion();
      el.scrollTop = Math.max(0, Math.min(maxTop, el.scrollTop + top));
      el.scrollLeft = Math.max(0, Math.min(maxLeft, el.scrollLeft + left));
      return;
    }
    const current = wheelTargetRef.current ?? { top: el.scrollTop, left: el.scrollLeft };
    wheelTargetRef.current = {
      top: Math.max(0, Math.min(maxTop, current.top + top)),
      left: Math.max(0, Math.min(maxLeft, current.left + left)),
    };
    animateScrollTarget();
  };

  /* ---------- keyboard: mapped actions via the unified dispatcher ---------- */
  const handleArrowNavigation = (event: KeyboardEvent, fallbackAxis: 'vertical' | 'horizontal', fallbackDirection: -1 | 1) => {
    const flow = layoutRef.current?.horizontal ? 'horizontal' : 'vertical';
    const action = resolveArrowNavigation(event.key, remote.arrowNavigationMode, flow);
    if (!action) {
      scrollByRemote(fallbackAxis, fallbackDirection, event);
      return;
    }
    if (action === 'previousPage') { stepPage(-1); return; }
    if (action === 'nextPage') { stepPage(1); return; }
    const axis = action === 'scrollUp' || action === 'scrollDown' ? 'vertical' : 'horizontal';
    const direction = action === 'scrollUp' || action === 'scrollLeft' ? -1 : 1;
    scrollByRemote(axis, direction, event, false);
  };
  const openIndependentWhiteboard = useCallback(async (openSettings = false) => {
    if (openSettings) setBoardSettingsPending(true);
    if (!meta) {
      if (openSettings) setBoardSettingsPending(false);
      toast({ title: t('المستند غير جاهز لفتح السبورة', 'The document is not ready for the board') });
      return;
    }
    try {
      const { project } = await openOrCreatePdfWhiteboard(meta, page, (sizes ?? []).map((size) => ({ width: size.w, height: size.h })));
      setBoardOverlay((current) => current?.projectId === project.id ? current : { projectId: project.id });
      setBoardActive(true);
      if (openSettings && boardReadyProjectId === project.id) {
        boardOverlayFrameRef.current?.contentWindow?.postMessage({ type: 'aew:whiteboard-open-settings' }, window.location.origin);
      }
      setBoardReadyProjectId((current) => current === project.id ? current : null);
    } catch (error) {
      if (openSettings) setBoardSettingsPending(false);
      toast({ title: t('تعذر فتح السبورة', 'Could not open the board'), description: error instanceof Error ? error.message : undefined });
    }
  }, [boardOverlay, meta, page, sizes, t, toast]);

  const toggleIndependentWhiteboard = useCallback(() => {
    if (boardActive) {
      setBoardActive(false);
      return;
    }
    void openIndependentWhiteboard();
  }, [boardActive, openIndependentWhiteboard]);

  const openWhiteboardSettings = useCallback(() => {
    setBoardActive(true);
    void openIndependentWhiteboard(true);
  }, [openIndependentWhiteboard]);

  useEffect(() => {
    if (!boardOverlay) return;
    const onBoardMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== boardOverlayFrameRef.current?.contentWindow) return;
      if (!event.data || typeof event.data !== 'object') return;
      const message = event.data as { type?: unknown; projectId?: unknown; docId?: unknown; page?: unknown };
      if (message.type === 'aew:whiteboard-ready' && typeof message.projectId === 'string') {
        const projectId = message.projectId;
        if (projectId !== boardOverlay.projectId) setBoardOverlay({ projectId });
        setBoardReadyProjectId(projectId);
        if (boardSettingsPending) {
          boardOverlayFrameRef.current?.contentWindow?.postMessage({ type: 'aew:whiteboard-open-settings' }, window.location.origin);
          setBoardSettingsPending(false);
        }
        return;
      }
      if (message.type === 'aew:whiteboard-settings-opened') {
        setBoardSettingsPending(false);
        return;
      }
      if (message.type === 'aew:whiteboard-close' && typeof message.projectId === 'string') {
        setBoardActive(false);
        return;
      }
      if (message.type !== 'aew:whiteboard-source-jump' || typeof message.docId !== 'string' || typeof message.page !== 'number' || !Number.isFinite(message.page)) return;
      const sourcePage = Math.max(1, Math.floor(message.page as number));
      setBoardActive(false);
      if (message.docId === docId) goPage(sourcePage);
      else navigate(`/document/${encodeURIComponent(message.docId)}?page=${sourcePage}`);
    };
    window.addEventListener('message', onBoardMessage);
    return () => window.removeEventListener('message', onBoardMessage);
  }, [boardOverlay, boardSettingsPending, docId, goPage, navigate]);

  const ensureLessonPage = useCallback(async () => {
    if (!meta || meta.kind !== 'pdf') throw new Error('الأدوات التعليمية متاحة حاليًا لملفات PDF');
    const opened = await openPdfLessonPage(
      meta,
      page,
      (sizes ?? []).map((size) => ({ width: size.w, height: size.h })),
    );
    setMeta((current) => current ? { ...current, whiteboardProjectId: opened.project.id } : current);
    setLessonPage(opened.page);
    lessonPageRef.current = opened.page;
    return opened;
  }, [meta, page, sizes]);

  const saveLessonPageChange = useCallback(async (update: (current: WhiteboardPage) => WhiteboardPage) => {
    const opened = await ensureLessonPage();
    const before = opened.page;
    const next = update(before);
    if (next === before) return;
    teachingUndoRef.current = [...teachingUndoRef.current, before].slice(-50);
    teachingRedoRef.current = [];
    setTeachingHistoryTick((tick) => tick + 1);
    await saveWhiteboardPage(next);
    const allPages = opened.pages.map((item) => item.id === next.id ? next : item);
    const nextProject = { ...opened.project, activePageId: next.id, updatedAt: Date.now() };
    await saveWhiteboardSnapshot(nextProject, allPages);
    setLessonPage(next);
    lessonPageRef.current = next;
  }, [ensureLessonPage]);

  const undoTeachingChange = useCallback(async () => {
    const previous = teachingUndoRef.current.at(-1);
    const current = lessonPageRef.current;
    if (!previous || !current || previous.id !== current.id) return;
    teachingUndoRef.current = teachingUndoRef.current.slice(0, -1);
    teachingRedoRef.current = [...teachingRedoRef.current, current].slice(-50);
    await saveWhiteboardPage(previous);
    const project = await getWhiteboardProject(previous.projectId);
    const allPages = await getWhiteboardPages(previous.projectId);
    if (project) await saveWhiteboardSnapshot(project, allPages.map((item) => item.id === previous.id ? previous : item));
    setLessonPage(previous);
    lessonPageRef.current = previous;
    setTeachingHistoryTick((tick) => tick + 1);
  }, []);

  const redoTeachingChange = useCallback(async () => {
    const next = teachingRedoRef.current.at(-1);
    const current = lessonPageRef.current;
    if (!next || !current || next.id !== current.id) return;
    teachingRedoRef.current = teachingRedoRef.current.slice(0, -1);
    teachingUndoRef.current = [...teachingUndoRef.current, current].slice(-50);
    await saveWhiteboardPage(next);
    const project = await getWhiteboardProject(next.projectId);
    const allPages = await getWhiteboardPages(next.projectId);
    if (project) await saveWhiteboardSnapshot(project, allPages.map((item) => item.id === next.id ? next : item));
    setLessonPage(next);
    lessonPageRef.current = next;
    setTeachingHistoryTick((tick) => tick + 1);
  }, []);

  const beginTeachingSelection = useCallback(async (mode: TeachingSelectionMode) => {
    if (!mode) return;
    try {
      await ensureLessonPage();
      if (mode.startsWith('crop') && !pdf) throw new Error('انتظر حتى تظهر صفحة PDF ثم أعد تحديد القصاصة');
      setTeachingMode(mode);
      setGeometryTools(null);
    } catch (error) {
      toast({ title: t('تعذر تشغيل الأداة التعليمية', 'Could not start the teaching tool'), description: error instanceof Error ? error.message : undefined, variant: 'destructive' });
    }
  }, [ensureLessonPage, pdf, t, toast]);

  const captureQuestionCrop = useCallback(async (selection: TeachingSelection) => {
    if (!pdf || !meta || meta.kind !== 'pdf') throw new Error('ملف PDF غير جاهز للقص');
    const sourcePage = await pdf.getPage(page);
    let sourceCanvas: HTMLCanvasElement | null = document.createElement('canvas');
    try {
      const sourceSize = sizes?.[page - 1] ?? { w: selection.x + selection.width, h: selection.y + selection.height };
      const targetScale = Math.min(3, Math.sqrt(8_000_000 / Math.max(1, sourceSize.w * sourceSize.h)));
      const viewport = sourcePage.getViewport({ scale: Math.min(3, Math.max(0.75, targetScale)) });
      sourceCanvas.width = Math.max(1, Math.floor(viewport.width));
      sourceCanvas.height = Math.max(1, Math.floor(viewport.height));
      await sourcePage.render({ canvas: sourceCanvas, viewport }).promise;
      const crop = cropRectFromSelection({
        x: selection.x, y: selection.y, width: selection.width, height: selection.height,
        pageWidth: sourceSize.w, pageHeight: sourceSize.h,
      }, sourceCanvas.width, sourceCanvas.height);
      const cropCanvas = document.createElement('canvas');
      cropCanvas.width = crop.width;
      cropCanvas.height = crop.height;
      const context = cropCanvas.getContext('2d');
      if (!context) throw new Error('تعذر تجهيز صورة القصاصة');
      if (selection.kind === 'freeform' && selection.points?.length) {
        const sx = sourceCanvas.width / sourceSize.w;
        const sy = sourceCanvas.height / sourceSize.h;
        context.beginPath();
        context.moveTo(selection.points[0]! * sx - crop.x, selection.points[1]! * sy - crop.y);
        for (let index = 2; index < selection.points.length; index += 2) {
          context.lineTo(selection.points[index]! * sx - crop.x, selection.points[index + 1]! * sy - crop.y);
        }
        context.closePath();
        context.clip();
      }
      context.drawImage(sourceCanvas, crop.x, crop.y, crop.width, crop.height, 0, 0, crop.width, crop.height);
      const blob = await new Promise<Blob>((resolve, reject) => cropCanvas.toBlob((result) => result ? resolve(result) : reject(new Error('تعذر حفظ صورة القصاصة')), 'image/png'));
      cropCanvas.width = 0;
      cropCanvas.height = 0;

      const opened = await ensureLessonPage();
      const assetId = uid();
      await saveWhiteboardAsset(opened.project.id, assetId, blob);
      const imageScale = Math.min(0.58 * opened.page.width / crop.width, 0.46 * opened.page.height / crop.height);
      const imageWidth = Math.max(40, crop.width * imageScale);
      const imageHeight = Math.max(28, crop.height * imageScale);
      const image: BoardImage = {
        id: uid(), assetId,
        x: Math.max(0, (opened.page.width - imageWidth) / 2),
        y: Math.max(0, (opened.page.height - imageHeight) / 2),
        width: imageWidth, height: imageHeight,
      };
      const nextPage = { ...opened.page, images: [...(opened.page.images ?? []), image] };
      await saveWhiteboardPage(nextPage);
      const allPages = opened.pages.map((item) => item.id === nextPage.id ? nextPage : item);
      const project = { ...opened.project, activePageId: nextPage.id, updatedAt: Date.now() };
      await saveWhiteboardSnapshot(project, allPages);
      setLessonPage(nextPage);
      lessonPageRef.current = nextPage;
      setBoardReadyProjectId(null);
      setBoardOverlay({ projectId: project.id, undoImageId: image.id });
      setBoardActive(true);
      toast({ title: t('أُرسلت القصاصة إلى صفحة الشرح', 'Question crop sent to the lesson board') });
    } finally {
      sourcePage.cleanup();
      if (sourceCanvas) { sourceCanvas.width = 0; sourceCanvas.height = 0; sourceCanvas = null; }
    }
  }, [ensureLessonPage, meta, page, pdf, sizes, t, toast]);

  const completeTeachingSelection = useCallback((selection: TeachingSelection) => {
    const mode = teachingMode;
    setTeachingMode(null);
    if (!mode) return;
    if (mode.startsWith('cover')) {
      const cover: SolutionCover = {
        id: uid(), kind: selection.kind, x: selection.x, y: selection.y,
        width: selection.width, height: selection.height, points: selection.points, revealed: false,
      };
      void saveLessonPageChange((current) => ({ ...current, solutionCovers: [...(current.solutionCovers ?? []), cover] }))
        .then(() => toast({ title: t('تمت إضافة غطاء الحل إلى مشروع الشرح', 'Solution cover saved in the lesson project') }))
        .catch((error: unknown) => toast({ title: t('تعذر حفظ غطاء الحل', 'Could not save the solution cover'), description: error instanceof Error ? error.message : undefined }));
    } else {
      void captureQuestionCrop(selection).catch((error: unknown) => toast({ title: t('تعذر التقاط السؤال', 'Could not capture the question'), description: error instanceof Error ? error.message : undefined, variant: 'destructive' }));
    }
  }, [captureQuestionCrop, saveLessonPageChange, t, toast, teachingMode]);

  const updateSolutionCover = useCallback((cover: SolutionCover) => {
    void saveLessonPageChange((current) => ({
      ...current,
      solutionCovers: (current.solutionCovers ?? []).map((item) => item.id === cover.id ? cover : item),
    })).catch((error: unknown) => toast({ title: t('تعذر حفظ الغطاء', 'Could not save cover'), description: error instanceof Error ? error.message : undefined }));
  }, [saveLessonPageChange, t, toast]);

  const deleteSolutionCover = useCallback((coverId: string) => {
    void saveLessonPageChange((current) => ({ ...current, solutionCovers: (current.solutionCovers ?? []).filter((item) => item.id !== coverId) }))
      .catch((error: unknown) => toast({ title: t('تعذر حذف الغطاء', 'Could not remove cover'), description: error instanceof Error ? error.message : undefined }));
  }, [saveLessonPageChange, t, toast]);

  const openExamEditor = useCallback(async () => {
    try {
      const opened = await ensureLessonPage();
      const card = opened.page.examCard;
      setExamQuestionDraft(card?.question ?? '');
      setExamChoicesDraft(card?.choices.length ? [...card.choices, '', '', '', ''].slice(0, 4) : ['', '', '', '']);
      setExamCorrectDraft(card?.correctIndex ?? null);
      setExamEditorOpen(true);
    } catch (error) {
      toast({ title: t('تعذر فتح وضع الامتحان', 'Could not open exam mode'), description: error instanceof Error ? error.message : undefined });
    }
  }, [ensureLessonPage, t, toast]);

  const saveExamCard = useCallback(() => {
    const card = normalizeExamCard({
      question: examQuestionDraft,
      choices: examChoicesDraft,
      correctIndex: examCorrectDraft,
      revealed: false,
      selectedIndex: null,
    }) as BoardExamCard;
    if (!card.question || card.choices.length < 2) {
      toast({ title: t('أدخل السؤال واختيارين على الأقل', 'Enter a question and at least two choices') });
      return;
    }
    void saveLessonPageChange((current) => ({ ...current, examCard: card }))
      .then(() => { setExamEditorOpen(false); toast({ title: t('تم حفظ سؤال الامتحان في مشروع الشرح', 'Exam question saved in the lesson project') }); })
      .catch((error: unknown) => toast({ title: t('تعذر حفظ السؤال', 'Could not save the question'), description: error instanceof Error ? error.message : undefined }));
  }, [examChoicesDraft, examCorrectDraft, examQuestionDraft, saveLessonPageChange, t, toast]);

  const updateExamCard = useCallback((card: BoardExamCard) => {
    void saveLessonPageChange((current) => ({ ...current, examCard: normalizeExamCard(card) as BoardExamCard }))
      .catch((error: unknown) => toast({ title: t('تعذر تحديث وضع الامتحان', 'Could not update exam mode'), description: error instanceof Error ? error.message : undefined }));
  }, [saveLessonPageChange, t, toast]);
  useActionHandlers(shortcutOwner ? {
    toggleMode: () => changeMode(inputMode === 'write' ? 'scroll' : 'write'),
    toolPen: () => {
      if (prefs.tool === 'pen') {
        const brush = BRUSHES[(BRUSHES.indexOf(prefs.brush) + 1) % BRUSHES.length];
        setPrefs((p) => ({ ...p, brush }));
        updateActivePenPreset({ brush });
      } else setTool('pen');
    },
    toolHighlight: () => setTool('highlight'),
    toolEraser: () => setTool('eraser'),
    toolSelect: () => setTool('select'),
    undo: () => undo(),
    redo: () => redo(),
    nextPage: () => stepPage(1),
    prevPage: () => stepPage(-1),
    scrollUp: (event) => handleArrowNavigation(event, 'vertical', -1),
    scrollDown: (event) => handleArrowNavigation(event, 'vertical', 1),
    scrollLeft: (event) => handleArrowNavigation(event, 'horizontal', -1),
    scrollRight: (event) => handleArrowNavigation(event, 'horizontal', 1),
    firstPage: () => goPage(1),
    lastPage: () => goPage(pageCount),
    presentationMode: () => remote.setPresenter({ presentationMode: !remote.presenter.presentationMode }),
    calculator: () => calc.toggle(),
    toolbar: () => setTb((st) => ({ ...st, hidden: !st.hidden })),
    toggleLaser: () => togglePresenter(),
    clearLaser: () => { if (presenterOn) clearPointer(); setSel({ key: '', ids: [] }); },
    toggleBoard: () => toggleIndependentWhiteboard(),
    fullscreen: () => toggleFullscreen(),
    toggleFiles: () => setFilesOpen((open) => !open),
    toolText: () => setTool('text'),
    shapeLine: () => setTool('line'),
    shapeArrow: () => setTool('arrow'),
    shapeRect: () => setTool('rect'),
    shapeEllipse: () => setTool('ellipse'),
    clearPage: () => { commit(currentKey, []); setSel({ key: '', ids: [] }); },
    deleteSelection: () => deleteSelected(),
    openToolbarSettings: () => goSettings('toolbar-customize'),
    openPenSettings: () => goSettings('tact'),
    openScrollSettings: () => goSettings('pdf'),
  } : {});

  useEffect(() => {
    if (!shortcutOwner || meta?.kind !== 'pdf' || !teachingShortcutsEnabled) return;
    const onTeachingShortcut = (event: KeyboardEvent) => {
      if (!event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey || event.repeat
        || event.isComposing || event.defaultPrevented || isTypingTarget(event.target)
        || remote.isBound(event) || document.querySelector('[role="dialog"][data-state="open"]')
        || (event.target instanceof HTMLElement && event.target.closest('[data-testid="calculator"]'))) return;
      const key = event.code.toLowerCase();
      if (!['keyh', 'keyc', 'keye'].includes(key)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (key === 'keyh') void beginTeachingSelection('cover-rect');
      else if (key === 'keyc') void beginTeachingSelection('crop-rect');
      else void openExamEditor();
    };
    window.addEventListener('keydown', onTeachingShortcut, true);
    return () => window.removeEventListener('keydown', onTeachingShortcut, true);
  }, [beginTeachingSelection, meta?.kind, openExamEditor, remote, shortcutOwner, teachingShortcutsEnabled]);

  /* ---------- keyboard: fixed built-ins (yield to any user binding) ---------- */
  useEffect(() => {
    const SHAPE_CODES: Record<string, Tool> = { KeyT: 'text', KeyL: 'line', KeyA: 'arrow', KeyR: 'rect', KeyO: 'ellipse' };
    const onKey = (e: KeyboardEvent) => {
      if (!shortcutOwner) return;
      const target = e.target as HTMLElement | null;
      if (shouldIgnoreGlobalDocumentKeys({
        defaultPrevented: e.defaultPrevented,
        isComposing: e.isComposing,
        editableTarget: isTypingTarget(e.target),
        interactiveTarget: !!target?.closest?.('button,a,input,textarea,select,[contenteditable="true"],[role="button"],[role="menuitem"],[role="slider"],[tabindex]:not([tabindex="-1"])'),
        calculatorTarget: !!target?.closest?.('[data-testid="calculator"]'),
        dialogOpen: !!document.querySelector('[role="dialog"][data-state="open"]'),
        capturingShortcut: remote.capturingRef.current,
        userShortcutMatches: remote.isBound(e),
      })) return;
      const mod = e.ctrlKey || e.metaKey;
      const code = e.code;
      if (mod && code === 'KeyZ' && e.shiftKey) { e.preventDefault(); redo(); return; }
      if (mod && (code === 'Equal' || code === 'NumpadAdd')) { e.preventDefault(); zoomBy(1.15); return; }
      if (mod && (code === 'Minus' || code === 'NumpadSubtract')) { e.preventDefault(); zoomBy(1 / 1.15); return; }
      if (mod && code === 'Digit0') { e.preventDefault(); applyFitMode('width'); return; }
      if (mod && code === 'KeyS') { e.preventDefault(); flushRef.current(); return; }
      if (mod || e.altKey) return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel.ids.length) { e.preventDefault(); deleteSelected(); return; }
      if (e.key === 'Escape') { setSel({ key: '', ids: [] }); return; }
      if (e.repeat || e.shiftKey) return;
      const tl = SHAPE_CODES[code];
      if (tl) setTool(tl);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [redo, zoomBy, sel, deleteSelected, goPage, page, pageCount, setTool, remote, shortcutOwner, applyFitMode]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest('input,textarea,button,select,[role="dialog"],[data-testid="calculator"]')) return;
      const settings = scrollSettingsRef.current;
      if (event.ctrlKey) {
        event.preventDefault();
        cancelWheelMotion();
        zoomBy(event.deltaY < 0 ? 1.08 : 1 / 1.08);
        return;
      }

      const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16
        : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? el.clientHeight : 1;
      let dx = event.deltaX * unit;
      let dy = event.deltaY * unit;
      if (event.shiftKey && dx === 0) { dx = dy; dy = 0; }
      else if (scrollAxis === 'horizontal' && dy !== 0) { dx += dy; dy = 0; }
      if (!dx && !dy) return;
      event.preventDefault();

      const now = performance.now();
      const elapsed = lastWheelAtRef.current ? now - lastWheelAtRef.current : 16;
      lastWheelAtRef.current = now;
      wheelBurstRef.current = gestureBurst(wheelBurstRef.current, Math.hypot(dx, dy), elapsed);
      const gain = scrollGain(settings);
      const moveX = dx * gain * gestureBoost(dx, elapsed, settings.acceleration, wheelBurstRef.current);
      const moveY = dy * gain * gestureBoost(dy, elapsed, settings.acceleration, wheelBurstRef.current);
      const maxTop = Math.max(0, el.scrollHeight - el.clientHeight);
      const maxLeft = Math.max(0, el.scrollWidth - el.clientWidth);

      if (!settings.smooth) {
        cancelWheelMotion();
        el.scrollTop = Math.max(0, Math.min(maxTop, el.scrollTop + moveY));
        el.scrollLeft = Math.max(0, Math.min(maxLeft, el.scrollLeft + moveX));
        return;
      }

      const current = wheelTargetRef.current ?? { top: el.scrollTop, left: el.scrollLeft };
      wheelTargetRef.current = {
        top: Math.max(0, Math.min(maxTop, current.top + moveY)),
        left: Math.max(0, Math.min(maxLeft, current.left + moveX)),
      };
      animateScrollTarget();
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      cancelWheelMotion();
    };
  }, [animateScrollTarget, cancelWheelMotion, meta, scrollAxis, zoomBy]);

  useEffect(() => {
    if (scrollSettings.smooth || !wheelTargetRef.current) return;
    const el = containerRef.current;
    if (el) {
      el.scrollTop = wheelTargetRef.current.top;
      el.scrollLeft = wheelTargetRef.current.left;
    }
    cancelWheelMotion();
  }, [scrollSettings.smooth, cancelWheelMotion]);

  const back = async () => { await flush(); navigate('/'); };

  // Pointer mode: swallow every press/click on the surface so nothing selects, erases, inks or types.
  const stopPress = (e: React.SyntheticEvent) => {
    if ((e.target as HTMLElement).closest?.('input,textarea,button,select')) return;
    e.preventDefault(); e.stopPropagation();
  };
  const onModeButtonPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!event.isPrimary || event.button !== 0) return;
    modeButtonDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origin: modeButtonPosition,
      moved: false,
    };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Synthetic devices may not support capture. */ }
  };
  const onModeButtonPointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = modeButtonDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    drag.moved = true;
    event.preventDefault();
    setModeButtonPosition(clampModeButtonPosition({ x: drag.origin.x + dx, y: drag.origin.y + dy }));
  };
  const finishModeButtonPointer = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = modeButtonDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    modeButtonDragRef.current = null;
    if (drag.moved) {
      const position = clampModeButtonPosition({
        x: drag.origin.x + event.clientX - drag.startX,
        y: drag.origin.y + event.clientY - drag.startY,
      });
      setModeButtonPosition(position);
      writeInputModeButtonPosition(window.localStorage, position);
      window.dispatchEvent(new Event('aew:input-mode-button-position-change'));
      suppressModeButtonClickRef.current = true;
      if (clearModeButtonClickTimerRef.current != null) window.clearTimeout(clearModeButtonClickTimerRef.current);
      clearModeButtonClickTimerRef.current = window.setTimeout(() => {
        suppressModeButtonClickRef.current = false;
        clearModeButtonClickTimerRef.current = null;
      }, 500);
    }
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    } catch { /* The browser may already have released this pointer. */ }
  };
  const surfaceHandlers = presenterOn ? {
    onPointerDownCapture: stopPress, onPointerUpCapture: stopPress, onClickCapture: stopPress,
    onDoubleClickCapture: stopPress, onContextMenuCapture: stopPress, onMouseDownCapture: stopPress,
  } : {
    ...pointerHandlers,
    onPointerDownCapture: (event: ReactPointerEvent<HTMLDivElement>) => {
      cancelWheelMotion();
      if ((event.target as Element | null)?.closest?.('[data-testid="teaching-selection-overlay"]')) return;
      pointerHandlers.onPointerDownCapture(event);
    },
    onPointerMoveCapture: (event: ReactPointerEvent<HTMLDivElement>) => {
      if ((event.target as Element | null)?.closest?.('[data-testid="teaching-selection-overlay"]')) return;
      pointerHandlers.onPointerMoveCapture(event);
    },
    onPointerUpCapture: (event: ReactPointerEvent<HTMLDivElement>) => {
      if ((event.target as Element | null)?.closest?.('[data-testid="teaching-selection-overlay"]')) return;
      pointerHandlers.onPointerUpCapture(event);
    },
    onPointerCancelCapture: (event: ReactPointerEvent<HTMLDivElement>) => {
      if ((event.target as Element | null)?.closest?.('[data-testid="teaching-selection-overlay"]')) return;
      pointerHandlers.onPointerCancelCapture(event);
    },
    onLostPointerCapture: (event: ReactPointerEvent<HTMLDivElement>) => {
      if ((event.target as Element | null)?.closest?.('[data-testid="teaching-selection-overlay"]')) return;
      pointerHandlers.onLostPointerCapture(event);
    },
  };
  const surfaceCursor = presenterOn ? (dotVisible ? 'none' : 'default') : inputMode === 'scroll' ? 'grab' : undefined;

  /* ---------- render ---------- */
  if (loadError) {
    return (
      <div className={cn('grid place-items-center p-6', embedded ? 'h-full min-h-0' : 'min-h-[100dvh]')}>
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

  const innerW = Math.max(box.w, layout?.totalWidth ?? 0);
  const fullscreenZoomPercent = fullscreenFit && fullscreenFrame && fullscreenPageSizes[page - 1]
    ? Math.round(fullscreenFrame.pageWidths[page - 1] / fullscreenPageSizes[page - 1].width * 100)
    : Math.round(zoom * 100);
  const framePadding = renderNeighborPages ? 3 : 0;
  const frameFrom = Math.max(0, range.vf - framePadding);
  const frameTo = Math.min(pageCount - 1, range.vl + framePadding);
  const slots: number[] = [];
  if (layout) for (let i = frameFrom; i <= frameTo; i++) slots.push(i);
  const canUndo = undoStack.current.length > 0;
  const canRedo = redoStack.current.length > 0;
  const currentObjs = cache.current.get(currentKey) ?? [];
  void annTick;
  const toolbarActionIds = mainToolbarItems.filter((item) =>
    item !== 'library' && item !== 'page-nav' && item !== 'zoom-controls' && item !== 'quick-controls',
  );
  const directActionLimit = toolbarViewportWidth < 760 ? 0 : toolbarViewportWidth < 940 ? 1 : toolbarViewportWidth < 1160 ? 2 : toolbarViewportWidth < 1380 ? 3 : 5;
  const directActionSet = new Set(
    toolbarActionIds.filter((item) => ['whiteboard', 'calculator', 'presenter', 'files', 'fullscreen'].includes(item)).slice(0, directActionLimit),
  );
  const overflowActionItems = toolbarActionIds.filter((item) => !directActionSet.has(item));
  const invokeMainToolbarAction = (item: MainToolbarItem) => {
    switch (item) {
      case 'library': back(); break;
      case 'whiteboard': toggleIndependentWhiteboard(); break;
      case 'calculator': calc.toggle(); break;
      case 'presenter': togglePresenter(); break;
      case 'files': setFilesOpen((current) => !current); break;
      case 'fullscreen': toggleFullscreen(); break;
      case 'scroll-settings': goSettings('pdf'); break;
      case 'toolbar-settings': goSettings('radial'); break;
      case 'pen-settings': goSettings('tact'); break;
      case 'shortcuts': goSettings('shortcuts'); break;
      case 'quick-controls': break;
      case 'page-nav': case 'zoom-controls': break;
    }
  };
  const mainToolbarLabels: Record<MainToolbarItem, string> = {
    library: t('المكتبة', 'Library'),
    'page-nav': t('التنقل بين الصفحات', 'Page navigation'),
    'zoom-controls': t('التكبير وملاءمة العرض', 'Zoom and fit'),
    whiteboard: t('سبورة شرح مستقلة', 'Independent lesson board'),
    calculator: t('الآلة الحاسبة', 'Calculator'),
    presenter: t('مؤشر العرض', 'Presenter pointer'),
    files: t('ملفات المكتبة', 'Library files'),
    fullscreen: t('ملء الشاشة', 'Fullscreen'),
    'quick-controls': t('التحكم السريع', 'Quick controls'),
    'scroll-settings': t('إعدادات التمرير', 'Scroll settings'),
    'pen-settings': t('إعدادات القلم', 'Pen settings'),
    shortcuts: t('الاختصارات والريموت', 'Shortcuts & remote'),
    'toolbar-settings': t('إعدادات شريط التعليق العائم', 'Floating annotation toolbar settings'),
  };
  const mainToolbarIcons: Record<MainToolbarItem, React.ReactNode> = {
    library: <ArrowRight className="size-4" />,
    'page-nav': <FileText className="size-4" />,
    'zoom-controls': <StretchHorizontal className="size-4" />,
    whiteboard: <Presentation className="size-4" />,
    calculator: <CalcIcon className="size-4" />,
    presenter: <Crosshair className="size-4" />,
    files: <PanelRight className="size-4" />,
    fullscreen: <Maximize2 className="size-4" />,
    'quick-controls': <SlidersHorizontal className="size-4" />,
    'scroll-settings': <MoveVertical className="size-4" />,
    'pen-settings': <PenLine className="size-4" />,
    shortcuts: <Keyboard className="size-4" />,
    'toolbar-settings': <Settings2 className="size-4" />,
  };
  const mainToolbarTestIds: Record<MainToolbarItem, string> = {
    library: 'button-back',
    'page-nav': 'workspace-page-navigation',
    'zoom-controls': 'workspace-zoom-controls',
    whiteboard: 'button-toggle-whiteboard',
    calculator: 'button-open-calculator',
    presenter: 'button-header-presenter',
    files: 'button-header-toggle-files',
    fullscreen: 'button-header-fullscreen',
    'quick-controls': 'button-quick-controls',
    'scroll-settings': 'button-open-scroll-settings',
    'toolbar-settings': 'button-open-toolbar-settings',
    'pen-settings': 'button-open-pen-settings',
    shortcuts: 'button-open-shortcuts',
  };

  return (
      <div className={cn('relative flex min-h-0 flex-col bg-background', embedded ? 'h-full' : 'h-[100dvh]')}>
      {/* Header */}
      {!isFs && <header ref={mainToolbarRef} data-testid="main-document-toolbar" className="theme-chrome z-50 flex h-12 shrink-0 items-center gap-1.5 overflow-hidden border-b border-border/90 bg-[hsl(221_46%_7%)] px-2 sm:gap-2 sm:px-3">
        {mainToolbarItems.includes('library') && <div style={{ order: mainToolbarItems.indexOf('library') + 1 }} className="shrink-0"><IconBtn testId="button-back" label={t('العودة إلى المكتبة', 'Back to library')} onClick={back}><ArrowRight className="size-4" /></IconBtn></div>}
        <div style={{ order: 0 }} className="flex min-w-0 flex-[1_1_180px] items-center gap-2 border-e border-border/80 pe-2 sm:pe-3">
          <span className={cn('grid size-7 shrink-0 place-items-center rounded-lg',
            meta?.kind === 'pdf' ? 'document-kind-pdf' : meta?.kind === 'pptx' ? 'bg-[hsl(var(--petrol)/0.16)] text-[hsl(var(--petrol))]' : 'document-kind-note')}>
            {meta?.kind === 'note' ? <PenLine className="size-3.5" /> : meta?.kind === 'pptx' ? <Presentation className="size-3.5" /> : <FileText className="size-3.5" />}
          </span>
          <div className="min-w-0">
            <h1 data-testid="text-doc-title" title={meta?.title ?? ''} className="max-w-[22vw] truncate text-xs font-semibold leading-4 sm:text-sm">{meta?.title ?? '…'}</h1>
            <SaveBadge state={saveState} error={saveError} onRetry={() => flush()} />
          </div>
        </div>

        {mainToolbarItems.includes('page-nav') && <div style={{ order: mainToolbarItems.indexOf('page-nav') + 1 }} className="flex shrink-0 items-center gap-0.5 rounded-lg border border-border/80 bg-secondary/35 p-0.5" role="navigation" aria-label={t('التنقل بين الصفحات', 'Page navigation')}>
          <IconBtn testId="button-prev-page" label={t('الصفحة السابقة', 'Previous page') + hint('prevPage')} onClick={() => stepPage(-1)} disabled={!canGoPrevious}><ChevronRight className="size-4" /></IconBtn>
          <form onSubmit={(e) => { e.preventDefault(); const n = parseInt(pageInput, 10); if (!Number.isNaN(n)) goPage(n); else setPageInput(String(page)); (e.currentTarget.querySelector('input') as HTMLInputElement | null)?.blur(); }} className="flex items-center gap-0.5 text-xs font-mono-num">
            <input data-testid="input-page-number" aria-label={t('رقم الصفحة', 'Page number')} inputMode="numeric" value={pageInput} onChange={(e) => setPageInput(e.target.value.replace(/[^0-9]/g, ''))} onFocus={(e) => e.currentTarget.select()} onBlur={() => setPageInput(String(page))} className="h-7 w-9 rounded-md border border-input bg-background text-center outline-none focus:border-ring sm:w-10" />
            <span data-testid="text-page-count" className="whitespace-nowrap px-0.5 text-[10px] text-muted-foreground sm:text-xs">/ {pageCount}</span>
          </form>
          <IconBtn testId="button-next-page" label={t('الصفحة التالية', 'Next page') + hint('nextPage')} onClick={() => stepPage(1)} disabled={!canGoNext}><ChevronLeft className="size-4" /></IconBtn>
          {meta?.kind === 'note' && <IconBtn testId="button-add-page" label={t('إضافة صفحة', 'Add page')} onClick={addNotePage}><FilePlus2 className="size-4" /></IconBtn>}
        </div>}
        <div className="shrink-0">
          <IconBtn testId="button-open-page-settings" label={t('إعدادات الصفحة', 'Page settings')} onClick={() => setPageSettingsOpen(true)}>
            <Settings2 className="size-4" />
          </IconBtn>
        </div>
        {meta?.kind === 'pdf' && <div className="shrink-0">
          <IconBtn testId="button-geometry-tools" label={t('أدوات المسطرة والمنقلة والفرجار', 'Ruler, protractor and compass')}
            active={geometryPanelOpen || !!geometryTools?.tool} onClick={() => setGeometryPanelOpen((open) => !open)}>
            <Ruler className="size-4" />
          </IconBtn>
        </div>}
        {meta?.kind === 'pdf' && geometryTools?.tool && <div className="shrink-0">
          <IconBtn testId="button-geometry-toggle-visible" label={geometryTools.visible ? t('إخفاء أداة القياس', 'Hide geometry guide') : t('إظهار أداة القياس', 'Show geometry guide')}
            active={geometryTools.visible} onClick={() => setGeometryTools((current) => current ? { ...current, visible: !current.visible } : current)}>
            {geometryTools.visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </IconBtn>
        </div>}
        {shortcutOwner && meta?.kind === 'pdf' && <div className="shrink-0">
          <PdfTeachingToolsMenu
            t={t}
            mode={teachingMode}
            hasExam={!!lessonPage?.examCard?.question}
            canUndo={teachingUndoRef.current.at(-1)?.id === lessonPage?.id}
            canRedo={teachingRedoRef.current.at(-1)?.id === lessonPage?.id}
            shortcutsEnabled={teachingShortcutsEnabled}
            onShortcutsEnabled={setTeachingShortcutsEnabled}
            onCover={() => void beginTeachingSelection('cover-rect')}
            onFreeCover={() => void beginTeachingSelection('cover-freeform')}
            onCrop={() => void beginTeachingSelection('crop-rect')}
            onFreeCrop={() => void beginTeachingSelection('crop-freeform')}
            onExam={() => void openExamEditor()}
            onUndo={() => void undoTeachingChange()}
            onRedo={() => void redoTeachingChange()}
            onCancel={() => setTeachingMode(null)}
          />
        </div>}

        {mainToolbarItems.includes('zoom-controls') && <div style={{ order: mainToolbarItems.indexOf('zoom-controls') + 1 }} className="flex shrink-0 items-center gap-0.5 rounded-lg border border-border/80 bg-secondary/35 p-0.5">
          <IconBtn testId="button-zoom-out" label={t('تصغير (Ctrl -)', 'Zoom out')} onClick={() => zoomBy(1 / 1.15)}><Minus className="size-4" /></IconBtn>
          <span data-testid="text-zoom" className="w-9 text-center text-[11px] font-mono-num sm:w-10 sm:text-xs">{Math.round(zoom * 100)}%</span>
          <IconBtn testId="button-zoom-in" label={t('تكبير (Ctrl +)', 'Zoom in')} onClick={() => zoomBy(1.15)}><Plus className="size-4" /></IconBtn>
          <div className="hidden items-center gap-0.5 sm:flex">
            <IconBtn testId="button-fit-width" label={t('ملاءمة العرض (Ctrl 0)', 'Fit width')} active={fit === 'width'} onClick={() => applyFitMode('width')}><StretchHorizontal className="size-4" /></IconBtn>
            <IconBtn testId="button-fit-page" label={t('ملاءمة الصفحة', 'Fit page')} active={fit === 'page'} onClick={() => applyFitMode('page')}><Maximize className="size-4" /></IconBtn>
          </div>
        </div>}

        {toolbarActionIds.filter((item) => directActionSet.has(item)).map((item) => {
            const ordered = (content: React.ReactNode) => <div key={item} style={{ order: mainToolbarItems.indexOf(item) + 1 }} className="shrink-0">{content}</div>;
            if (item === 'whiteboard') return ordered(<button type="button" data-testid="button-toggle-whiteboard" onClick={() => invokeMainToolbarAction(item)} title={mainToolbarLabels[item] + hint('toggleBoard')} className="grid h-9 shrink-0 place-items-center gap-1.5 rounded-lg border border-border/80 px-2.5 text-xs transition-colors hover:bg-secondary sm:flex"><Presentation className="size-4" /><span className="hidden xl:inline">{mainToolbarLabels[item]}</span></button>);
            if (item === 'calculator') return ordered(<IconBtn testId="button-open-calculator" label={mainToolbarLabels[item] + hint('calculator')} active={calc.open} onClick={() => invokeMainToolbarAction(item)}><CalcIcon className="size-4" /></IconBtn>);
            if (item === 'presenter') return ordered(<IconBtn testId="button-header-presenter" label={mainToolbarLabels[item] + hint('toggleLaser')} active={presenterOn} onClick={() => invokeMainToolbarAction(item)}><Crosshair className="size-4" /></IconBtn>);
            if (item === 'files') return ordered(<IconBtn testId="button-header-toggle-files" label={t('إظهار / إخفاء ملفات المكتبة', 'Show / hide file sidebar') + hint('toggleFiles')} active={filesOpen} expanded={filesOpen} onClick={() => invokeMainToolbarAction(item)}><PanelRight className="size-4" /></IconBtn>);
            if (item === 'fullscreen') return ordered(<IconBtn testId="button-header-fullscreen" label={mainToolbarLabels[item] + hint('fullscreen')} onClick={() => invokeMainToolbarAction(item)}><Maximize2 className="size-4" /></IconBtn>);
            return null;
          })}
        {mainToolbarItems.includes('quick-controls') && shortcutOwner && <div style={{ order: mainToolbarItems.indexOf('quick-controls') + 1 }} className="shrink-0"><QuickControlCenter
            inputMode={inputMode}
            onInputMode={changeMode}
            scrollPreset={scrollSettings.preset}
            onScrollPreset={(preset) => setScrollSettings({ ...scrollSettings, preset })}
            penSize={prefs.level}
            onPenSize={(level) => setPrefs((current) => ({ ...current, level }))}
            toolbarOpacity={toolbarPresentation.opacity}
            onToolbarOpacity={(opacity) => setToolbarPresentation((current) => ({ ...current, opacity }))}
            calculatorVisible={calc.open}
            onToggleCalculator={calc.toggle}
            laserVisible={presenterOn}
            onToggleLaser={togglePresenter}
            onOpenSettings={goSettings}
          /></div>}
        <div style={{ order: 1000 }} className="flex shrink-0 items-center gap-1">
          {(overflowActionItems.length > 0 || (toolbarViewportWidth < 640 && mainToolbarItems.includes('zoom-controls')) || layer === 'board') && <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" data-testid="button-main-toolbar-overflow" aria-label={t('المزيد من أدوات مساحة العمل', 'More workspace controls')} title={t('المزيد', 'More')} className="grid size-9 shrink-0 place-items-center rounded-lg border border-border/70 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
                <MoreHorizontal className="size-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="theme-chrome max-h-[75dvh] w-64 overflow-y-auto border-border bg-[hsl(220_38%_10%)] text-foreground">
              <DropdownMenuLabel className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{t('أدوات وإعدادات أخرى', 'More tools and settings')}</DropdownMenuLabel>
              {overflowActionItems.map((item) => <DropdownMenuItem key={item} data-testid={mainToolbarTestIds[item]} onSelect={() => invokeMainToolbarAction(item)} className="min-h-9 cursor-pointer gap-2.5 text-xs focus:bg-[hsl(var(--petrol)/0.2)] focus:text-foreground">
                {mainToolbarIcons[item]}<span>{mainToolbarLabels[item]}</span>
                {item === 'files' && filesOpen && <Check className="ms-auto size-3.5 text-[hsl(var(--gold))]" />}
                {item === 'calculator' && calc.open && <Check className="ms-auto size-3.5 text-[hsl(var(--gold))]" />}
              </DropdownMenuItem>)}
              <DropdownMenuItem data-testid="menu-open-page-settings" onSelect={() => setPageSettingsOpen(true)} className="min-h-9 cursor-pointer gap-2.5 text-xs focus:bg-[hsl(var(--petrol)/0.2)] focus:text-foreground">
                <Settings2 className="size-4" /><span>{t('إعدادات الصفحة', 'Page settings')}</span>
              </DropdownMenuItem>
              {toolbarViewportWidth < 640 && mainToolbarItems.includes('zoom-controls') && <>
                <DropdownMenuSeparator />
                <DropdownMenuItem data-testid="button-fit-width" onSelect={() => applyFitMode('width')} className="min-h-9 cursor-pointer gap-2.5 text-xs focus:bg-[hsl(var(--petrol)/0.2)] focus:text-foreground"><StretchHorizontal className="size-4" /><span>{t('ملاءمة العرض', 'Fit width')}</span>{fit === 'width' && <Check className="ms-auto size-3.5 text-[hsl(var(--gold))]" />}</DropdownMenuItem>
                <DropdownMenuItem data-testid="button-fit-page" onSelect={() => applyFitMode('page')} className="min-h-9 cursor-pointer gap-2.5 text-xs focus:bg-[hsl(var(--petrol)/0.2)] focus:text-foreground"><Maximize className="size-4" /><span>{t('ملاءمة الصفحة', 'Fit page')}</span>{fit === 'page' && <Check className="ms-auto size-3.5 text-[hsl(var(--gold))]" />}</DropdownMenuItem>
              </>}
              {layer === 'board' && <><DropdownMenuSeparator /><DropdownMenuItem data-testid="menu-toggle-board-overlay" onSelect={() => setOverlay((value) => !value)} className="min-h-9 cursor-pointer gap-2.5 text-xs focus:bg-[hsl(var(--petrol)/0.2)] focus:text-foreground"><Layers className="size-4" /><span>{t('إظهار الصفحة خلف السبورة', 'Toggle page overlay')}</span>{overlay && <Check className="ms-auto size-3.5 text-[hsl(var(--gold))]" />}</DropdownMenuItem></>}
            </DropdownMenuContent>
          </DropdownMenu>}
          <button type="button" data-testid="button-customize-main-toolbar" aria-label={t('تخصيص شريط التحكم الرئيسي', 'Customize main toolbar')} title={t('تخصيص شريط التحكم الرئيسي', 'Customize main toolbar')} onClick={() => setMainToolbarCustomizeOpen(true)} className="grid size-9 shrink-0 place-items-center rounded-lg border border-[hsl(var(--gold)/0.35)] bg-[hsl(var(--gold)/0.08)] text-[hsl(var(--gold))] transition-colors hover:bg-[hsl(var(--gold)/0.15)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"><SlidersHorizontal className="size-4" /></button>
          <MainToolbarCustomizer open={mainToolbarCustomizeOpen} onOpenChange={setMainToolbarCustomizeOpen} items={mainToolbarItems} onItemsChange={onMainToolbarItemsChange} t={t} />
        </div>
      </header>}

      {renderError && !isFs && (
        <div className="shrink-0 flex items-center gap-2 px-4 py-2 text-sm bg-[hsl(5_45%_16%)] text-[hsl(5_70%_80%)]">
          <AlertTriangle className="size-4" /> <span data-testid="text-render-error">{t('خطأ في عرض الصفحة', 'Render error')}: {renderError}</span>
          <button className="ms-auto underline" onClick={() => setRenderError(null)}>{t('إخفاء', 'Dismiss')}</button>
        </div>
      )}

      {/* Continuous canvas area */}
      <div className="relative flex-1 min-h-0">
        {isFs && shortcutOwner && !boardActive && (
          <div data-testid="fullscreen-reader-controls" className="absolute bottom-3 left-3 z-[110] pointer-events-auto">
            <div data-testid="fullscreen-page-controls" className="theme-chrome flex flex-wrap items-center gap-0.5 rounded-xl border border-border/65 bg-[hsl(221_46%_7%/0.78)] p-1 shadow-[var(--shadow-md)] backdrop-blur-md" dir="ltr">
              <div className="flex items-center gap-0.5" dir="rtl">
                <IconBtn testId="button-reader-controls-toggle" label={readerControls.collapsed ? t('إظهار التحكم بالصفحة والتكبير', 'Show page and zoom controls') : t('طي التحكم بالصفحة والتكبير', 'Collapse page and zoom controls')} active={!readerControls.collapsed} expanded={!readerControls.collapsed}
                  onClick={() => setReaderControls((state) => ({ ...state, collapsed: !state.collapsed }))}>
                  {readerControls.collapsed ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />}
                </IconBtn>
                {!readerControls.collapsed && (
                  <>
                    <IconBtn testId="button-prev-page" label={t('الصفحة السابقة', 'Previous page')} onClick={() => stepPage(-1)} disabled={!canGoPrevious}><ChevronRight className="size-4" /></IconBtn>
                    <form onSubmit={(e) => { e.preventDefault(); const n = parseInt(pageInput, 10); if (!Number.isNaN(n)) goPage(n); else setPageInput(String(page)); (e.currentTarget.querySelector('input') as HTMLInputElement | null)?.blur(); }} className="flex items-center gap-1 text-sm font-mono-num">
                      <input data-testid="input-page-number" aria-label={t('رقم الصفحة', 'Page number')} inputMode="numeric" value={pageInput} onChange={(e) => setPageInput(e.target.value.replace(/[^0-9]/g, ''))} onFocus={(e) => e.currentTarget.select()} onBlur={() => setPageInput(String(page))} className="w-10 h-7 text-center rounded bg-background border border-input outline-none focus:border-ring" />
                      <span data-testid="text-page-count" className="text-muted-foreground px-0.5">/ {pageCount}</span>
                    </form>
                    <IconBtn testId="button-next-page" label={t('الصفحة التالية', 'Next page')} onClick={() => stepPage(1)} disabled={!canGoNext}><ChevronLeft className="size-4" /></IconBtn>
                    <span className="mx-0.5 h-6 w-px bg-border" />
                    <IconBtn testId="button-zoom-out" label={t('تصغير', 'Zoom out')} onClick={() => zoomBy(1 / 1.15)}><Minus className="size-4" /></IconBtn>
                    <span data-testid="text-zoom" className="w-10 text-center text-xs font-mono-num">{fullscreenZoomPercent}%</span>
                    <IconBtn testId="button-zoom-in" label={t('تكبير', 'Zoom in')} onClick={() => zoomBy(1.15)}><Plus className="size-4" /></IconBtn>
                    <IconBtn testId="button-fit-fill" label={t('ملء الشاشة؛ اسحب في وضع التمرير للتحريك', 'Fill screen; drag in Scroll mode to pan')} active={fullscreenViewMode === 'fill'} onClick={() => applyFullscreenFitMode('fill')}><Expand className="size-4" /></IconBtn>
                    <IconBtn testId="button-fit-width" label={t('ملاءمة العرض', 'Fit width')} active={fullscreenViewMode === 'width'} onClick={() => applyFitMode('width')}><StretchHorizontal className="size-4" /></IconBtn>
                    <IconBtn testId="button-fit-page" label={t('ملاءمة الصفحة كاملة', 'Fit full page')} active={fullscreenViewMode === 'page'} onClick={() => applyFitMode('page')}><Maximize className="size-4" /></IconBtn>
                    <IconBtn testId="button-center-page" label={t('إعادة تمركز الصفحة المكبرة', 'Recenter zoomed page')} onClick={centerFullscreenPage}><Crosshair className="size-4" /></IconBtn>
                  </>
                )}
                <span className="mx-0.5 h-6 w-px bg-border" />
                <IconBtn testId="button-header-fullscreen" label={t('الخروج من ملء الشاشة', 'Exit fullscreen')} active onClick={toggleFullscreen}><Minimize2 className="size-4" /></IconBtn>
                  <IconBtn testId="button-open-page-settings-fullscreen" label={t('إعدادات الصفحة', 'Page settings')} onClick={() => setPageSettingsOpen(true)}><Settings2 className="size-4" /></IconBtn>
                <IconBtn testId="button-toggle-whiteboard" label={boardActive ? t('العودة إلى ملف PDF', 'Return to PDF') : t('فتح السبورة', 'Open whiteboard')} active={boardActive} onClick={toggleIndependentWhiteboard}><Presentation className="size-4" /></IconBtn>
                <IconBtn testId="button-whiteboard-settings" label={t('إعدادات السبورة', 'Whiteboard settings')} onClick={openWhiteboardSettings}><Settings2 className="size-4" /></IconBtn>
                {layer === 'board' && <IconBtn testId="button-toggle-overlay" label={t('إظهار الصفحة بشفافية خلف السبورة', 'Translucent page overlay')} active={overlay} onClick={() => setOverlay((value) => !value)}><Layers className="size-4" /></IconBtn>}
                <IconBtn testId="button-open-calculator" label={t('الآلة الحاسبة', 'Calculator')} active={calc.open} onClick={calc.toggle}><CalcIcon className="size-4" /></IconBtn>
                <QuickControlCenter
                  inputMode={inputMode}
                  onInputMode={changeMode}
                  scrollPreset={scrollSettings.preset}
                  onScrollPreset={(preset) => setScrollSettings({ ...scrollSettings, preset })}
                  penSize={prefs.level}
                  onPenSize={(level) => setPrefs((current) => ({ ...current, level }))}
                  toolbarOpacity={toolbarPresentation.opacity}
                  onToolbarOpacity={(opacity) => setToolbarPresentation((current) => ({ ...current, opacity }))}
                  calculatorVisible={calc.open}
                  onToggleCalculator={calc.toggle}
                  laserVisible={presenterOn}
                  onToggleLaser={togglePresenter}
                  onOpenSettings={goSettings}
                />
              </div>
            </div>
          </div>
        )}
        {isFs && shortcutOwner && (
          <button type="button" data-testid="button-fullscreen-files" aria-label={t('فتح الملفات والتنقل بينها', 'Open files and switch documents')}
            aria-expanded={filesOpen} onClick={() => setFilesOpen((open) => !open)}
            className="theme-chrome absolute left-3 top-3 z-[45] grid size-9 place-items-center rounded-xl border border-border/70 bg-[hsl(221_46%_7%/0.76)] text-foreground shadow-md backdrop-blur-md hover:bg-secondary"
            title={t('الملفات السابقة', 'Previous files')}>
            <FolderOpen className="size-4" />
          </button>
        )}
        {isFs && shortcutOwner && (
          <button type="button" data-testid="button-fullscreen-back-library" aria-label={t('العودة إلى المكتبة', 'Back to library')}
            onClick={backToLibrary}
            className="theme-chrome absolute left-14 top-3 z-[45] grid size-9 place-items-center rounded-xl border border-border/70 bg-[hsl(221_46%_7%/0.76)] text-foreground shadow-md backdrop-blur-md hover:bg-secondary"
            title={t('العودة إلى المكتبة', 'Back to library')}>
            <ArrowLeft className="size-4 rtl:rotate-180" />
          </button>
        )}
        {isFs && shortcutOwner && meta?.kind === 'pdf' && (
          <button type="button" data-testid="button-geometry-tools-fullscreen" aria-label={t('أدوات المسطرة والمنقلة والفرجار', 'Ruler, protractor and compass')}
            aria-pressed={geometryPanelOpen} onClick={() => setGeometryPanelOpen((open) => !open)}
            className="theme-chrome absolute end-3 top-3 z-[45] grid size-9 place-items-center rounded-xl border border-border/70 bg-[hsl(221_46%_7%/0.82)] text-foreground shadow-md backdrop-blur-md hover:bg-secondary"
            title={t('أدوات القياس الهندسية', 'Geometry tools')}>
            <Ruler className="size-4" />
          </button>
        )}
        {isFs && shortcutOwner && meta?.kind === 'pdf' && (
          <div className="theme-chrome absolute end-14 top-3 z-[45]">
            <PdfTeachingToolsMenu
              t={t}
              mode={teachingMode}
              hasExam={!!lessonPage?.examCard?.question}
              canUndo={teachingUndoRef.current.at(-1)?.id === lessonPage?.id}
              canRedo={teachingRedoRef.current.at(-1)?.id === lessonPage?.id}
              shortcutsEnabled={teachingShortcutsEnabled}
              onShortcutsEnabled={setTeachingShortcutsEnabled}
              onCover={() => void beginTeachingSelection('cover-rect')}
              onFreeCover={() => void beginTeachingSelection('cover-freeform')}
              onCrop={() => void beginTeachingSelection('crop-rect')}
              onFreeCrop={() => void beginTeachingSelection('crop-freeform')}
              onExam={() => void openExamEditor()}
              onUndo={() => void undoTeachingChange()}
              onRedo={() => void redoTeachingChange()}
              onCancel={() => setTeachingMode(null)}
            />
          </div>
        )}
        {meta?.kind === 'pptx' && pptxRenderer && (
          <Dialog open={pptxActionsOpen} onOpenChange={setPptxActionsOpen}>
            <DialogTrigger asChild>
              <button type="button" data-testid="button-pptx-actions" aria-label={t('إجراءات العرض التقديمي', 'Presentation actions')}
                title={t('إجراءات العرض والتعليقات', 'Presentation and annotation actions')}
                className="theme-chrome absolute right-3 top-3 z-[45] grid size-9 place-items-center rounded-xl border border-border/70 bg-[hsl(221_46%_7%/0.82)] text-foreground shadow-md backdrop-blur-md hover:bg-secondary">
                <Presentation className="size-4" />
              </button>
            </DialogTrigger>
            <DialogContent dir="rtl" className="max-h-[90vh] w-[min(94vw,30rem)] overflow-y-auto p-4">
              <DialogHeader className="sr-only">
                <DialogTitle>{t('إجراءات العرض التقديمي', 'Presentation actions')}</DialogTitle>
              </DialogHeader>
              <PptxDocumentActions
                t={t}
                currentSlide={page}
                slideCount={pageCount}
                annotationsVisible={pptxAnnotationsVisible}
                onToggleAnnotations={() => setPptxAnnotationsVisible((visible) => !visible)}
                hasRecoverySnapshot={hasPptxRecovery}
                onRestoreAnnotations={() => { void restorePptxAnnotations(); }}
                exportBusy={pptxExportBusy}
                onExportPdf={() => { void exportPptxDocument('pdf'); }}
                onExportPptx={() => { void exportPptxDocument('pptx'); }}
                onClearSlide={() => { void clearPptxSlideAnnotations(); }}
                onClearAll={() => { void clearAllPptxAnnotations(); }}
              />
            </DialogContent>
          </Dialog>
        )}
        {meta?.kind === 'pdf' && (
          <Dialog open={examEditorOpen} onOpenChange={setExamEditorOpen}>
            <DialogContent dir="rtl" className="max-h-[90dvh] w-[min(94vw,38rem)] overflow-y-auto p-5">
              <DialogHeader>
                <DialogTitle className="font-display text-xl">{t('وضع الامتحان التفاعلي', 'Interactive exam mode')}</DialogTitle>
              </DialogHeader>
              <p className="text-sm text-muted-foreground">{t('أدخل السؤال والاختيارات. ستظل الإجابة مخفية حتى تضغط «إظهار الإجابة» على البطاقة.', 'Enter the question and choices. The answer stays hidden until Reveal is pressed on the card.')}</p>
              <label className="mt-3 block space-y-1.5 text-sm font-medium">
                <span>{t('السؤال', 'Question')}</span>
                <textarea data-testid="input-exam-question" value={examQuestionDraft} onChange={(event) => setExamQuestionDraft(event.target.value)}
                  rows={3} className="w-full resize-y rounded-lg border border-input bg-background p-3 text-sm outline-none focus:border-ring" />
              </label>
              <div className="mt-3 space-y-2">
                {examChoicesDraft.map((choice, index) => <div key={index} className="flex items-center gap-2">
                  <button type="button" data-testid={`button-set-correct-choice-${index}`} aria-pressed={examCorrectDraft === index}
                    title={t('تحديد الإجابة الصحيحة', 'Set correct answer')} onClick={() => setExamCorrectDraft(examCorrectDraft === index ? null : index)}
                    className={cn('grid size-8 shrink-0 place-items-center rounded-full border text-xs font-bold', examCorrectDraft === index ? 'border-green-600 bg-green-600 text-white' : 'border-border text-muted-foreground')}>
                    {String.fromCharCode(65 + index)}
                  </button>
                  <input data-testid={`input-exam-choice-${index}`} value={choice} onChange={(event) => setExamChoicesDraft((old) => old.map((item, itemIndex) => itemIndex === index ? event.target.value : item))}
                    placeholder={t(`الاختيار ${index + 1}`, `Choice ${index + 1}`)} className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-ring" />
                </div>)}
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <button type="button" data-testid="button-clear-correct-choice" onClick={() => setExamCorrectDraft(null)} className="text-xs text-muted-foreground underline">{t('لم أحدد إجابة صحيحة', 'No correct answer selected')}</button>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setExamEditorOpen(false)} className="h-9 rounded-lg border border-border px-4 text-sm">{t('إلغاء', 'Cancel')}</button>
                  <button type="button" data-testid="button-save-exam-card" onClick={saveExamCard} className="h-9 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground">{t('حفظ وإظهار السؤال', 'Save and show question')}</button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        )}
        {shortcutOwner && meta?.kind === 'pdf' && (
          <GeometryToolPanel
            open={geometryPanelOpen}
            onOpenChange={setGeometryPanelOpen}
            state={geometryTools}
            onChange={updateGeometryTools}
            pageW={sizes?.[page - 1]?.w ?? NOTE_SIZE.w}
            pageH={sizes?.[page - 1]?.h ?? NOTE_SIZE.h}
            t={t}
            canUndo={canUndo}
            canRedo={canRedo}
            onUndo={undo}
            onRedo={redo}
          />
        )}
        <div ref={containerRef} dir="ltr" onScroll={(event) => { onScroll(); onSyncScroll?.(pane, event.currentTarget); }} {...surfaceHandlers}
          style={{ top: 0, bottom: 0, left: 0, right: 0, touchAction: 'none', cursor: surfaceCursor, scrollSnapType: pageSettings.turnMode === 'continuous' ? 'none' : `${layout?.horizontal ? 'x' : 'y'} mandatory` }}
           className={cn(
             'absolute overflow-auto',
              fullscreenFit && 'fullscreen-reader-surface [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
              fullscreenFit && layer === 'page' && (meta?.kind === 'pdf' || meta?.kind === 'pptx') && 'bg-[hsl(220_16%_8%)]',
             presenterOn && 'select-none [&_*]:!cursor-[inherit]',
           )}
          data-testid="workspace-scroll" data-view-ready={viewReady ? 'true' : 'false'} data-input-mode={inputMode} data-presenter={presenterOn ? (dotVisible ? 'on' : 'hidden') : 'off'}>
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
                const rotatedPage = pageSettings.rotation === 90 || pageSettings.rotation === 270;
                const pageRenderScale = fullscreenFit
                  ? Math.min(4, Math.max(0.25, Math.max(
                    (rotatedPage ? layout.hs[i] : layout.ws[i]) / Math.max(1, sz.w),
                    (rotatedPage ? layout.ws[i] : layout.hs[i]) / Math.max(1, sz.h),
                  )))
                  : zoom;
                return (
                  <PageSlot
                    key={`${layer}-${n}`}
                    docId={docId}
                    renderPriority={n === page ? 0 : live ? 1 : 2}
                    onPageRendered={onPageRendered}
                    n={n}
                    annK={k}
                    renderMaxDpr={renderMaxDpr}
                    top={layout.tops[i]}
                    left={Math.round(layout.horizontal || pageSettings.turnMode === 'spread'
                      ? (innerW - layout.maxW) / 2 + layout.lefts[i]
                      : (innerW - layout.ws[i]) / 2)}
                    cssW={layout.ws[i]}
                    cssH={layout.hs[i]}
                    fullscreenFit={fullscreenFit}
                    rotation={pageSettings.rotation}
                    snap={pageSettings.turnMode !== 'continuous'}
                    pageW={sz.w}
                    pageH={sz.h}
                    zoom={pageRenderScale}
                    layer={layer}
                    kind={meta!.kind}
                    imageNoteUrl={meta!.imageNote ? imageNoteUrl : null}
                    fullscreen={isFs}
                    paper={meta!.paper ?? 'grid'}
                    boardBackground={boardBackground}
                    pdf={pdf}
                    pptxRenderer={pptxRenderer}
                    pptxAnnotationsVisible={pptxAnnotationsVisible}
                    live={live}
                    current={n === page}
                    overlay={overlay}
                    objects={objs}
                    overlayObjs={layer === 'board' && overlay ? cache.current.get(annKey(docId, 'page', n)) : undefined}
                    tool={prefs.tool}
                    inputMode={inputMode}
                    eraserMode={prefs.eraserMode}
                    presenter={presenterOn}
                    penSettings={penSettings}
                    smartShapeSettings={smartShapeSettings}
                    onPressureCapability={setPressureCapability}
                    brush={prefs.brush}
                    color={activeColor}
                    width={strokeWidth}
                    highlightOpacity={prefs.highlightOpacity}
                    textSize={textSize}
                    selected={sel.key === k ? sel.ids : EMPTY}
                    onCommit={commit}
                    onSelect={onSelect}
                    onError={setRenderError}
                    onSize={reportSize}
                    boardLabel={t(`سبورة الصفحة ${n}`, `Board for page ${n}`)}
                    teachingMode={n === page && layer === 'page' && meta!.kind === 'pdf' ? teachingMode : null}
                    lessonPage={n === page && layer === 'page' ? lessonPage : null}
                    onTeachingSelection={completeTeachingSelection}
                    onTeachingCancel={() => setTeachingMode(null)}
                    onSolutionCoverChange={updateSolutionCover}
                    onSolutionCoverDelete={deleteSolutionCover}
                    onExamCardChange={updateExamCard}
                    onExamCardEdit={() => void openExamEditor()}
                    geometryTools={n === page && layer === 'page' && meta!.kind === 'pdf' ? geometryTools : null}
                    onGeometryChange={updateGeometryTools}
                    onGeometryCommit={commitGeometryObject}
                  />
                );
              })}
            </div>
          )}
        </div>

        {shortcutOwner && meta && (
          <button
            ref={modeButtonRef}
            type="button"
            data-testid="button-pen-scroll-write-toggle"
            data-input-mode={inputMode}
            aria-pressed={inputMode === 'write'}
            aria-label={inputMode === 'write'
              ? t('التبديل إلى تمرير الصفحة بالقلم', 'Switch to scroll the page with the pen')
              : t('التبديل إلى الكتابة بالقلم', 'Switch to writing with the pen')}
            title={inputMode === 'write'
              ? t('وضع الكتابة بالقلم نشط — اضغط لتحريك الصفحة بالقلم', 'Pen writing is active — tap to scroll with the pen')
              : t('وضع التمرير نشط — اضغط للكتابة بالقلم', 'Pen scrolling is active — tap to write with the pen')}
            onPointerDown={onModeButtonPointerDown}
            onPointerMove={onModeButtonPointerMove}
            onPointerUp={finishModeButtonPointer}
            onPointerCancel={finishModeButtonPointer}
            onLostPointerCapture={finishModeButtonPointer}
            onClick={() => {
              if (suppressModeButtonClickRef.current) {
                suppressModeButtonClickRef.current = false;
                if (clearModeButtonClickTimerRef.current != null) window.clearTimeout(clearModeButtonClickTimerRef.current);
                clearModeButtonClickTimerRef.current = null;
                return;
              }
              changeMode(inputMode === 'write' ? 'scroll' : 'write');
            }}
            className={cn(
              'theme-chrome workspace-mode fixed z-[46] flex h-10 items-center gap-2 rounded-full border px-3 shadow-lg backdrop-blur-md transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[hsl(var(--gold))]',
              inputMode === 'write'
                ? 'border-[hsl(var(--petrol)/.65)] bg-[hsl(221_46%_7%/.9)] text-[hsl(184_55%_75%)]'
                : 'border-border/80 bg-[hsl(221_46%_7%/.88)] text-foreground hover:bg-secondary',
            )}
            style={{ left: modeButtonPosition.x, top: modeButtonPosition.y, touchAction: 'none', cursor: modeButtonDragRef.current?.moved ? 'grabbing' : 'grab' }}
          >
            {inputMode === 'write' ? <PenLine className="size-4" /> : <Hand className="size-4" />}
            <span className="text-[11px] font-semibold">{inputMode === 'write' ? 'WRITE · كتابة' : 'SCROLL · تمرير'}</span>
            <span aria-hidden="true" className={cn('size-1.5 rounded-full', inputMode === 'write' ? 'bg-[hsl(var(--petrol))]' : 'bg-[hsl(var(--gold))]')} />
          </button>
        )}

        {filesOpen && (
          <aside data-testid="files-sidebar" aria-label={t('ملفات المكتبة', 'Library files')} className="theme-chrome absolute inset-y-0 end-0 z-[35] w-[min(20rem,calc(100vw-1rem))] flex flex-col border-s border-border bg-[hsl(221_44%_9%/0.98)] shadow-2xl backdrop-blur-md">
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
                  <span className={cn('size-8 shrink-0 grid place-items-center rounded-md',
                    d.kind === 'pdf' ? 'document-kind-pdf' : d.kind === 'pptx' ? 'bg-[hsl(var(--petrol)/0.16)] text-[hsl(var(--petrol))]' : 'document-kind-note')}>
                    {d.kind === 'pdf' ? <FileText className="size-4" /> : d.kind === 'pptx' ? <Presentation className="size-4" /> : <PenLine className="size-4" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{d.title}</span>
                    <span className="block text-[11px] text-muted-foreground">{d.kind === 'pdf' ? 'PDF' : d.kind === 'pptx' ? 'PPTX' : t('ملاحظة', 'Note')} · {d.pageCount} {t('صفحات', 'pages')}</span>
                  </span>
                </button>
              ))}
              {libraryDocs.filter((d) => d.title.toLocaleLowerCase().includes(fileQuery.trim().toLocaleLowerCase())).length === 0 && (
                <p data-testid="empty-files-sidebar" className="p-5 text-center text-sm text-muted-foreground">{libraryDocs.length ? t('لا توجد ملفات مطابقة للبحث.', 'No matching files.') : t('مكتبتك فارغة. ارجع للمكتبة لاستيراد ملف PDF.', 'Your library is empty. Return to the library to import a PDF.')}</p>
              )}
            </div>
            {!isFs && <button type="button" data-testid="button-sidebar-library" onClick={() => navigate('/')} className="m-3 mt-1 h-9 rounded-lg bg-secondary text-sm hover:bg-secondary/80">{t('فتح المكتبة كاملة', 'Open full library')}</button>}
          </aside>
        )}

        {meta && shortcutOwner && !boardActive && (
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
            preciseWidth={preciseWidth}
            widthMin={widthMin}
            widthMax={widthMax}
            onPreciseWidth={pickPreciseWidth}
            quickColors={quickColors}
            onQuickColors={setQuickColors}
            onQuickColor={pickQuickColor}
            highlightOpacity={prefs.highlightOpacity}
            onHighlightOpacity={(highlightOpacity) => setPrefs((current) => ({ ...current, highlightOpacity }))}
            selCount={sel.ids.length}
            canUndo={canUndo}
            canRedo={canRedo}
            canClear={currentObjs.length > 0}
            clearLabel={layer === 'board' ? t(`مسح سبورة الصفحة ${page}`, `Clear board ${page}`) : t(`مسح تعليقات الصفحة ${page}`, `Clear marks on page ${page}`)}
            state={tb}
            onState={setTb}
            presentation={toolbarPresentation}
            onPresentation={setToolbarPresentation}
            smartDock={smartDock}
            onSmartDock={setSmartDock}
            onOpenCustomizeToolbar={() => goSettings('toolbar-customize')}
            penPresets={penPresets}
            activePenPreset={activePenPreset}
            penColor={prefs.ink}
            onPenPreset={choosePenPreset}
            eraserMode={prefs.eraserMode}
            onEraserMode={(mode) => setPrefs((current) => ({ ...current, eraserMode: mode }))}
            onTool={setTool}
            onBrush={pickBrush}
            onShape={(s) => setTool(s)}
            onColor={pickColor}
            onPenColor={pickPenColor}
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
            onOpenSettings={() => goSettings('shortcuts')}
            onOpenPenSettings={() => goSettings('tact')}
            onOpenToolbarSettings={() => goSettings('radial')}
            filesOpen={filesOpen}
            onToggleFiles={() => setFilesOpen((v) => !v)}
            calculatorOpen={calc.open}
            onToggleCalculator={calc.toggle}
            onToggleBoard={toggleIndependentWhiteboard}
            onOpenScrollSettings={() => goSettings('pdf')}
            currentPage={page}
            totalPages={pageCount}
            onNextPage={() => stepPage(1)}
            onPrevPage={() => stepPage(-1)}
            onHideToolbar={() => setTb((current) => ({ ...current, hidden: true }))}
          />
        )}
        {!boardActive && <PresenterPointer surfaceRef={containerRef} cfg={remote.presenter} active={presenterOn} />}

        {pageSettings.pageNumberPosition !== 'hidden' && layout && (
          <div data-testid="page-number-indicator" aria-live="polite"
            className={cn('pointer-events-none absolute start-4 z-20 rounded-full border border-border/70 bg-[hsl(221_46%_8%/0.82)] px-3 py-1.5 text-xs font-mono-num text-foreground shadow-md backdrop-blur-sm',
              pageSettings.pageNumberPosition === 'top' ? 'top-14' : 'bottom-14')}>
            {page} / {pageCount}
          </div>
        )}

        {shortcutOwner && <PageSettingsPanel
          open={pageSettingsOpen}
          onOpenChange={setPageSettingsOpen}
          settings={pageSettings}
          onChange={(next) => {
            const effective = normalizePageSettings(next);
            if (
              effective.scrollDirection !== pageSettings.scrollDirection ||
              effective.turnMode !== pageSettings.turnMode ||
              effective.rotation !== pageSettings.rotation
            ) pendingLayoutPage.current = page - 1;
            setPageSettings(next);
            if (effective.fitMode !== pageSettings.fitMode) applyFitMode(effective.fitMode);
            if (effective.turnMode !== pageSettings.turnMode) {
              if (effective.turnMode === 'single') applyFitMode('page');
              else if (effective.turnMode === 'spread') applyFitMode('width');
            }
          }}
          onQuickAction={(action) => {
            if (action === 'single') {
              pendingLayoutPage.current = page - 1;
              setPageSettings({ ...pageSettings, turnMode: 'single' });
              applyFitMode('page');
            } else if (action === 'spread') {
              pendingLayoutPage.current = page - 1;
              setPageSettings({ ...pageSettings, turnMode: 'spread' });
              applyFitMode('width');
            }
            else if (action === 'rotate') {
              pendingLayoutPage.current = page - 1;
              setPageSettings({ ...pageSettings, rotation: ((pageSettings.rotation + 90) % 360) as PageSettings['rotation'] });
            }
            else if (action === 'fit') applyFitMode(pageSettings.fitMode);
          }}
          onReset={() => {
            pendingLayoutPage.current = page - 1;
            setPageSettings({ ...DEFAULT_PAGE_SETTINGS });
            applyFitMode(DEFAULT_PAGE_SETTINGS.fitMode);
          }}
          onSaveDefault={() => {
            saveDefaultPageSettings(pageSettings);
            toast({ title: t('تم حفظ الإعدادات الافتراضية للمستندات الجديدة', 'Saved as defaults for new documents') });
          }}
        />}

        {layout && !isFs && !boardActive && (
          <div aria-label={t('حالة القراءة', 'Reading status')} aria-live="polite" data-testid="text-current-page" className="theme-chrome pointer-events-none absolute bottom-4 start-4 z-[110] h-9 px-2 rounded-full flex items-center gap-1.5 text-xs bg-[hsl(221_46%_8%/0.94)] border border-[hsl(218_30%_22%)] text-muted-foreground shadow-[var(--shadow-md)]">
            <span className={cn('size-1.5 rounded-full', layer === 'board' ? 'bg-[hsl(var(--gold))]' : 'bg-[hsl(var(--petrol))]')} />
            {layer === 'board' && <span className="font-semibold">{t('سبورة', 'Board')}</span>}
            {meta?.kind === 'pdf' && <>
              <button type="button" data-testid="button-whiteboard-toggle-bottom" aria-pressed={boardActive}
                aria-label={boardActive ? t('العودة إلى ملف PDF', 'Return to PDF') : t('فتح السبورة البيضاء', 'Open whiteboard')}
                title={boardActive ? t('العودة إلى ملف PDF', 'Return to PDF') : t('فتح السبورة البيضاء', 'Open whiteboard')}
                onClick={(event) => { toggleIndependentWhiteboard(); event.currentTarget.blur(); }}
                className={cn('pointer-events-auto grid size-7 place-items-center rounded-full hover:bg-secondary', boardActive ? 'bg-[hsl(var(--petrol)/.2)] text-[hsl(var(--gold))]' : 'text-foreground')}>
                <Presentation className="size-3.5" />
              </button>
              <button type="button" data-testid="button-whiteboard-settings-bottom" aria-label={t('إعدادات الصفحة', 'Page settings')}
                title={t('لون الخلفية واتجاه وطريقة عرض الصفحة', 'Page background, orientation and view')}
                onClick={(event) => { openWhiteboardSettings(); event.currentTarget.blur(); }}
                className="pointer-events-auto inline-flex h-7 items-center gap-1 rounded-full px-2 text-muted-foreground hover:bg-secondary hover:text-foreground">
                <Settings2 className="size-3.5 shrink-0" /><span className="text-[9px]">{t('إعدادات الصفحة', 'Page settings')}</span>
              </button>
            </>}
            <button type="button" data-testid="button-quick-input-mode" data-input-mode={inputMode} aria-pressed={inputMode === 'write'}
              aria-label={inputMode === 'scroll' ? t('تبديل إلى وضع الكتابة', 'Switch to write mode') : t('تبديل إلى وضع التمرير', 'Switch to scroll mode')}
              onClick={(event) => {
                changeMode(inputMode === 'write' ? 'scroll' : 'write');
                event.currentTarget.blur();
              }}
              className="pointer-events-auto inline-flex items-center gap-1.5 border-s border-border ps-2 font-semibold text-[hsl(var(--gold))] hover:text-[hsl(var(--petrol))]">
              {inputMode === 'scroll' ? <Hand className="size-3.5" /> : <PenLine className="size-3.5" />}
              <span data-testid="status-input-mode">{inputMode === 'scroll' ? 'SCROLL · تمرير' : 'WRITE · كتابة'}{keys.toggleMode && <span className="opacity-60 font-mono-num"> [{keys.toggleMode}]</span>}</span>
            </button>
            <button type="button" data-testid="button-scroll-axis-toggle" aria-label={t(
              scrollAxis === 'vertical' ? 'التمرير رأسي، اضغط للتبديل إلى أفقي' : 'التمرير أفقي، اضغط للتبديل إلى رأسي',
              scrollAxis === 'vertical' ? 'Vertical scrolling; click to switch to horizontal' : 'Horizontal scrolling; click to switch to vertical',
            )} title={scrollAxis === 'vertical'
              ? t('المحور الرأسي للقلم والريموت والعجلة', 'Vertical axis for pen, remote and wheel')
              : t('المحور الأفقي للقلم والريموت والعجلة', 'Horizontal axis for pen, remote and wheel')}
              onClick={(event) => {
                if (inputMode !== 'scroll') changeMode('scroll');
                setScrollAxis(scrollAxis === 'vertical' ? 'horizontal' : 'vertical');
                event.currentTarget.blur();
              }}
              className="pointer-events-auto inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-foreground hover:bg-secondary">
              {scrollAxis === 'vertical' ? <ArrowUpDown className="size-3.5" /> : <ArrowLeftRight className="size-3.5" />}
              {scrollAxis === 'vertical' ? t('رأسي', 'Vertical') : t('أفقي', 'Horizontal')}
            </button>
            <button type="button" data-testid="button-quick-presentation-mode" aria-pressed={remote.presenter.presentationMode}
              aria-label={remote.presenter.presentationMode ? t('إيقاف وضع العرض بالريموت', 'Turn off presentation remote mode') : t('تشغيل وضع العرض بالريموت', 'Turn on presentation remote mode')}
              title={remote.presenter.presentationMode ? t('وضع العرض بالريموت مفعل', 'Presentation remote mode is on') : t('تفعيل وضع العرض بالريموت', 'Enable presentation remote mode')}
              onClick={() => remote.setPresenter({ presentationMode: !remote.presenter.presentationMode })}
              className={cn('pointer-events-auto grid size-6 place-items-center rounded-md hover:bg-secondary', remote.presenter.presentationMode && 'text-[hsl(var(--petrol))]')}>
              <Presentation className="size-3.5" />
            </button>
            {presenterOn && (
              <span data-testid="status-presenter" className="border-s border-border ps-2 font-semibold text-[hsl(5_75%_68%)] flex items-center gap-1">
                <Crosshair className="size-3" />{dotVisible ? t('مؤشر العرض', 'Pointer') : t('المؤشر مخفي', 'Pointer hidden')}
                {keys.toggleLaser && <span className="opacity-60 font-mono-num">[{keys.toggleLaser}]</span>}
              </span>
            )}
          </div>
        )}
        {boardOverlay && (
          <div data-testid="whiteboard-overlay-host" aria-hidden={!boardActive}
            className="fixed inset-0 z-[90] bg-transparent"
            style={{ visibility: boardActive ? 'visible' : 'hidden', pointerEvents: boardActive ? 'auto' : 'none' }}>
            <iframe
              key={`${boardOverlay.projectId}-${boardOverlay.undoImageId ?? ''}`}
              ref={boardOverlayFrameRef}
              data-testid="whiteboard-overlay-frame"
              title={t('سبورة الشرح بملء مساحة العارض', 'Whiteboard filling the document viewer')}
              src={`${import.meta.env.BASE_URL.replace(/\/?$/, '/')}board/${encodeURIComponent(boardOverlay.projectId)}?overlay=1${boardOverlay.undoImageId ? `&undo-image=${encodeURIComponent(boardOverlay.undoImageId)}` : ''}`}
              className="absolute inset-0 size-full border-0 bg-transparent"
            />
          </div>
        )}
        {layout && meta?.kind === 'pdf' && boardActive && <div data-testid="whiteboard-mode-bottom-controls" dir="rtl"
          className="fixed bottom-3 left-1/2 z-[140] flex -translate-x-1/2 items-center gap-2 rounded-2xl border border-border/75 bg-[hsl(221_46%_7%/.96)] p-1.5 text-foreground shadow-2xl backdrop-blur-md">
          <button type="button" data-testid="button-whiteboard-toggle-bottom" aria-label={t('العودة إلى ملف PDF', 'Return to PDF')}
            onClick={toggleIndependentWhiteboard}
            className="flex min-h-10 items-center gap-2 rounded-xl px-3 text-xs font-medium text-foreground hover:bg-secondary">
            <ArrowRight className="size-4" /><span>{t('العودة إلى الملف', 'Return to PDF')}</span>
          </button>
          <button type="button" data-testid="button-whiteboard-settings-bottom" aria-label={t('إعدادات الصفحة', 'Page settings')}
            onClick={openWhiteboardSettings}
            className="flex min-h-10 items-center gap-2 rounded-xl bg-[hsl(var(--petrol)/.2)] px-3 text-xs font-semibold text-[hsl(var(--petrol))] hover:bg-[hsl(var(--petrol)/.3)]">
            <Settings2 className="size-4" /><span>{t('إعدادات الصفحة', 'Page settings')}</span>
          </button>
        </div>}
      </div>
    </div>
  );
}

function PdfTeachingToolsMenu({
  t, mode, hasExam, canUndo, canRedo, shortcutsEnabled, onShortcutsEnabled, onCover, onFreeCover, onCrop, onFreeCrop, onExam, onUndo, onRedo, onCancel,
}: {
  t: (arabic: string, english: string) => string;
  mode: TeachingSelectionMode;
  hasExam: boolean;
  canUndo: boolean;
  canRedo: boolean;
  shortcutsEnabled: boolean;
  onShortcutsEnabled: (enabled: boolean) => void;
  onCover: () => void;
  onFreeCover: () => void;
  onCrop: () => void;
  onFreeCrop: () => void;
  onExam: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onCancel: () => void;
}) {
  return <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <button type="button" data-testid="button-pdf-teaching-tools" aria-label={t('أدوات التدريس', 'Teaching tools')} aria-pressed={!!mode}
        className={cn('flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-2 text-xs font-semibold', mode ? 'border-[hsl(var(--gold))] bg-[hsl(var(--gold)/.15)] text-[hsl(var(--gold))]' : 'border-border/80 text-foreground hover:bg-secondary')}>
        <ShieldCheck className="size-4" /><span className="hidden xl:inline">{t('تدريس', 'Teach')}</span>
      </button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="theme-chrome z-[100] w-64 border-border bg-[hsl(220_38%_10%)] text-foreground">
      <DropdownMenuLabel className="text-[11px] text-[hsl(var(--gold))]">{t('محفوظة محليًا في مشروع الشرح ولا تعدّل ملف PDF الأصلي', 'Saved locally in the lesson project; the original PDF is not changed')}</DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuItem data-testid="menu-cover-solution-rect" onSelect={onCover} className="min-h-9 cursor-pointer gap-2 text-xs">
        <EyeOff className="size-4" />{t('إخفاء الحل · مستطيل', 'Hide solution · rectangle')}
      </DropdownMenuItem>
      <DropdownMenuItem data-testid="menu-cover-solution-freeform" onSelect={onFreeCover} className="min-h-9 cursor-pointer gap-2 text-xs">
        <PenLine className="size-4" />{t('إخفاء الحل · تحديد حر', 'Hide solution · freehand')}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem data-testid="menu-crop-question-rect" onSelect={onCrop} className="min-h-9 cursor-pointer gap-2 text-xs">
        <Crop className="size-4" />{t('قص السؤال إلى السبورة · مستطيل', 'Crop question to board · rectangle')}
      </DropdownMenuItem>
      <DropdownMenuItem data-testid="menu-crop-question-freeform" onSelect={onFreeCrop} className="min-h-9 cursor-pointer gap-2 text-xs">
        <Move className="size-4" />{t('قص السؤال إلى السبورة · حر', 'Crop question to board · freehand')}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem data-testid="menu-interactive-exam" onSelect={onExam} className="min-h-9 cursor-pointer gap-2 text-xs">
        <BookOpen className="size-4" />{hasExam ? t('تعديل سؤال الامتحان', 'Edit exam question') : t('إنشاء سؤال تفاعلي', 'Create interactive question')}
      </DropdownMenuItem>
      <div className="mx-2 my-1 flex items-start gap-2 rounded-md border border-border/70 p-2 text-[10px]">
        <input id="toggle-teaching-shortcuts" data-testid="toggle-teaching-shortcuts" aria-label={t('تفعيل اختصارات أدوات التدريس', 'Enable teaching shortcuts')}
          type="checkbox" checked={shortcutsEnabled} onChange={(event) => onShortcutsEnabled(event.target.checked)} className="mt-0.5 accent-[hsl(var(--petrol))]" />
        <label htmlFor="toggle-teaching-shortcuts" className="leading-4 text-muted-foreground">
          {t('اختصارات اختيارية: Alt+Shift+H للغطاء، Alt+Shift+C للقص، Alt+Shift+E للامتحان. لا تعمل داخل حقول الكتابة.', 'Optional: Alt+Shift+H cover, Alt+Shift+C crop, Alt+Shift+E exam. Disabled in text fields.')}
        </label>
      </div>
      {mode && <DropdownMenuItem data-testid="menu-cancel-teaching-selection" onSelect={onCancel} className="min-h-9 cursor-pointer gap-2 text-xs text-amber-200">
        <X className="size-4" />{t('إلغاء التحديد الحالي', 'Cancel current selection')}
      </DropdownMenuItem>}
      <DropdownMenuSeparator />
      <div className="flex items-center gap-2 px-2 py-1">
        <button type="button" data-testid="button-undo-teaching" onClick={onUndo} disabled={!canUndo} className="flex h-8 flex-1 items-center justify-center gap-1 rounded-md border border-border text-xs disabled:opacity-40"><RotateCcw className="size-3.5" />{t('تراجع', 'Undo')}</button>
        <button type="button" data-testid="button-redo-teaching" onClick={onRedo} disabled={!canRedo} className="flex h-8 flex-1 items-center justify-center gap-1 rounded-md border border-border text-xs disabled:opacity-40"><RotateCcw className="size-3.5 scale-x-[-1]" />{t('إعادة', 'Redo')}</button>
      </div>
    </DropdownMenuContent>
  </DropdownMenu>;
}

const EMPTY: string[] = [];

interface SlotProps {
  docId: string; renderPriority: number; onPageRendered: (page: number) => void;
  inputMode: InputMode; presenter: boolean;
  eraserMode: EraserMode;
  boardBackground: BoardBackground;
  pptxRenderer: PptxRenderer | null; pptxAnnotationsVisible: boolean;
  penSettings: PenSettings; onPressureCapability: (capability: PressureCapability) => void;
  smartShapeSettings: SmartShapeSettings;
  fullscreen: boolean; fullscreenFit: boolean; renderMaxDpr: number;
  n: number; annK: string; top: number; left: number; cssW: number; cssH: number; pageW: number; pageH: number; zoom: number;
  rotation: PageSettings['rotation']; snap: boolean;
  layer: Layer; kind: DocMeta['kind']; paper: string; imageNoteUrl: string | null; pdf: PDFDocumentProxy | null; live: boolean; current: boolean; overlay: boolean;
  objects: AnnObj[] | undefined; overlayObjs: AnnObj[] | undefined;
  teachingMode: TeachingSelectionMode; lessonPage: WhiteboardPage | null;
  onTeachingSelection: (selection: TeachingSelection) => void; onTeachingCancel: () => void;
  onSolutionCoverChange: (cover: SolutionCover) => void; onSolutionCoverDelete: (id: string) => void;
  onExamCardChange: (card: BoardExamCard) => void; onExamCardEdit: () => void;
  geometryTools: GeometryToolState | null; onGeometryChange: (state: GeometryToolState | null) => void; onGeometryCommit: (object: AnnObj) => void;
  tool: Tool; brush: Brush; color: string; width: number; highlightOpacity: number; textSize: number; selected: string[];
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
    ? p.imageNoteUrl
      ? <img src={p.imageNoteUrl} alt="" draggable={false} className="absolute inset-0 size-full object-fill" />
      : <div className={cn('absolute inset-0', `paper-${p.paper}`)} style={{ ['--rule' as string]: `${(p.paper === 'lined' ? 26 : 18) * p.zoom}px` }} />
    : p.live && p.pdf
      ? <PdfCanvas pdf={p.pdf} docId={p.docId} pageNumber={p.n} scale={p.zoom} priority={p.renderPriority} maxDpr={p.renderMaxDpr} onError={p.onError} onSize={p.onSize} onRendered={p.onPageRendered} />
      : p.live && p.pptxRenderer
        ? <PptxSlideCanvas renderer={p.pptxRenderer} pageNumber={p.n} pageWidth={p.pageW} zoom={p.zoom} maxDpr={p.renderMaxDpr} onError={p.onError} onRendered={p.onPageRendered} />
      : <div className="absolute inset-0 bg-[hsl(40_20%_93%)]" />;
  const showPptxAnnotations = p.kind !== 'pptx' || p.pptxAnnotationsVisible;

  return (
    <div
      data-testid={`page-slot-${p.n}`}
      data-page={p.n}
      data-current-page={p.current ? 'true' : undefined}
      data-document-id={p.docId}
      data-document-kind={p.kind}
      data-page-rotation={p.rotation}
      aria-label={`${p.layer === 'board' ? 'سبورة' : 'صفحة'} ${p.n}`}
      className={cn('absolute',
        p.fullscreenFit ? 'rounded-none shadow-none' : 'rounded-[2px] shadow-[0_18px_50px_-18px_hsl(222_60%_2%/0.9),0_0_0_1px_hsl(220_30%_30%/0.4)]',
        p.layer === 'board' && !p.fullscreenFit && 'ring-1 ring-[hsl(var(--gold)/0.6)]',
        p.current && !p.fullscreenFit && 'shadow-[0_18px_50px_-18px_hsl(222_60%_2%/0.9),0_0_0_1px_hsl(var(--petrol)/0.7)]')}
      style={{ top: p.top, left: p.left, width: p.cssW, height: p.cssH, contain: 'layout', scrollSnapAlign: p.snap ? 'start' : undefined, scrollSnapStop: p.snap && p.kind !== 'note' ? 'always' : undefined }}
    >
      <div
        className={cn('absolute overflow-hidden', p.rotation === 0 ? 'inset-0' : '')}
        style={p.rotation === 0 ? undefined : {
          width: p.rotation === 90 || p.rotation === 270 ? p.cssH : p.cssW,
          height: p.rotation === 90 || p.rotation === 270 ? p.cssW : p.cssH,
          left: '50%', top: '50%', transform: `translate(-50%, -50%) rotate(${p.rotation}deg)`,
        }}
        data-testid={p.current ? 'page-surface' : undefined}>
        {p.layer === 'page' ? background : (
          <>
            <div data-testid={p.current ? 'whiteboard-canvas-background' : undefined} data-board-background={p.boardBackground}
              className="absolute inset-0" style={{ backgroundColor: p.boardBackground === 'dark' ? 'hsl(221 46% 7%)' : 'hsl(40 30% 99%)' }} />
            {p.overlay && (
              <div className="absolute inset-0 opacity-[0.22] pointer-events-none">
                {background}
                {showPptxAnnotations && p.overlayObjs && <StaticAnnotations objects={p.overlayObjs} w={p.pageW} h={p.pageH} />}
              </div>
            )}
          </>
        )}
        {p.kind === 'pdf' && p.layer === 'page' && p.current && p.live && p.lessonPage?.solutionCovers?.length ? (
          <SolutionCoverOverlay
            covers={p.lessonPage.solutionCovers}
            pageWidth={p.pageW}
            pageHeight={p.pageH}
            scale={p.cssW / Math.max(1, p.pageW)}
            onChange={p.onSolutionCoverChange}
            onDelete={p.onSolutionCoverDelete}
          />
        ) : null}
        {showPptxAnnotations && p.live && p.objects ? (
          <div className="absolute inset-0 z-20">
          <AnnotationLayer
            key={`${annK}-${p.inputMode}-${p.presenter ? 'ptr' : 'ink'}`}
            objects={p.objects}
            pageW={p.pageW}
            pageH={p.pageH}
            scale={p.zoom}
            tool={p.tool}
            eraserMode={p.eraserMode}
            brush={p.brush}
            color={p.color}
            width={p.width}
            highlightOpacity={p.highlightOpacity}
            textSize={p.textSize}
            selected={p.selected}
            interactive={p.inputMode === 'write' && !p.presenter && !(p.geometryTools?.tool && p.geometryTools.visible)}
            onSelect={selectHere}
            onCommit={commitHere}
            penSettings={p.penSettings}
            smartShapeSettings={p.smartShapeSettings}
            onPressureCapability={p.onPressureCapability}
          />
          </div>
        ) : showPptxAnnotations && p.objects ? <StaticAnnotations objects={p.objects} w={p.pageW} h={p.pageH} /> : null}
        {p.kind === 'pdf' && p.layer === 'page' && p.current && p.live && p.lessonPage?.examCard && (
          <ExamCardOverlay card={p.lessonPage.examCard} onChange={p.onExamCardChange} onEdit={p.onExamCardEdit} />
        )}
        {p.kind === 'pdf' && p.layer === 'page' && p.current && p.live && p.teachingMode && (
          <TeachingSelectionOverlay mode={p.teachingMode} pageWidth={p.pageW} pageHeight={p.pageH} onComplete={p.onTeachingSelection} onCancel={p.onTeachingCancel} />
        )}
        {p.kind === 'pdf' && p.layer === 'page' && p.current && p.live && p.geometryTools?.tool && (
          <GeometryToolOverlay
            state={p.geometryTools}
            onChange={p.onGeometryChange}
            pageW={p.pageW}
            pageH={p.pageH}
            scale={p.zoom}
            color={p.color}
            width={p.width}
            onCommit={p.onGeometryCommit}
          />
        )}
        {showPptxAnnotations && p.live && !p.objects && (
          <div className="absolute top-2 start-2 text-[11px] px-2 py-1 rounded bg-card/95 text-foreground border border-border flex items-center gap-1"><Loader2 className="size-3 animate-spin" />تحميل التعليقات</div>
        )}
      </div>
      <div data-testid="page-footer-indicator" dir="rtl" className={cn('absolute -bottom-6 inset-x-0 flex justify-center text-[11px] font-mono-num pointer-events-none', p.fullscreen && 'hidden', p.current ? 'text-[hsl(var(--gold))]' : 'text-[hsl(216_16%_45%)]')}>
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
        : <><Check className="size-3 theme-accent-icon" />{state === 'saved' ? t('حُفظ على هذا الجهاز', 'Saved on this device') : t('محفوظ محلياً', 'Stored locally')}</>}
    </div>
  );
}
