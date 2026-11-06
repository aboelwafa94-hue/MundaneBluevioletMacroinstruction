import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, BookOpen, Check, Copy, Download,
  FileImage, FileText, Grid2X2, ImagePlus, LayoutTemplate, MoreHorizontal, Upload,
  Move, MoveHorizontal, Plus, Redo2, RotateCcw, Save, Settings2, Trash2, Type, Undo2, X,
} from 'lucide-react';
import { AnnotationLayer } from '@/components/annotation-layer';
import { ExamCardOverlay, SolutionCoverOverlay } from '@/components/pdf-teaching-overlays';
import type { AnnObj, Brush, EraserMode, Tool } from '@/lib/annotations';
import type { PenSettings, PressureCapability } from '@/lib/pen-settings';
import type { SmartShapeSettings } from '@/lib/smart-shape-settings';
import { useSettings } from '@/lib/settings';
import { WHITEBOARD_TEMPLATES, resolveWhiteboardOrientation, resolveWhiteboardViewMode, type BoardExamCard, type BoardImage, type SolutionCover, type WhiteboardCanvasMode, type WhiteboardLayout, type WhiteboardOrientation, type WhiteboardPage, type WhiteboardProject, type WhiteboardTemplate, type WhiteboardViewMode } from '@/lib/whiteboard-model';
import { clientPointToWhiteboard, updateBoardImageFromGesture, type BoardImageResizeHandle, type WhiteboardPoint } from '@/lib/whiteboard-image-geometry';
import { calculateWhiteboardViewFrame } from '@/lib/whiteboard-view';

export interface WhiteboardExportOptions {
  pageIds: string[];
  scope: 'all' | 'selected';
  format: 'pdf' | 'png' | 'jpg';
  quality: 'standard' | 'high' | 'print';
  lessonTitle: string;
  teacherName: string;
  pageNumbers: boolean;
  includeSourceReferences: boolean;
}

export interface WhiteboardToolChanges {
  tool?: Tool;
  eraserMode?: EraserMode;
  brush?: Brush;
  color?: string;
  width?: number;
  opacity?: number;
  textSize?: number;
  selectedIds?: string[];
  penSettings?: PenSettings;
  smartShapeSettings?: SmartShapeSettings;
}

export interface IndependentWhiteboardProps {
  compactMode?: boolean;
  overlayMode?: boolean;
  project: WhiteboardProject;
  pages: WhiteboardPage[];
  currentPage: WhiteboardPage;
  annotations: AnnObj[];
  images: BoardImage[];
  pageWidth: number;
  pageHeight: number;
  tool: Tool;
  eraserMode: EraserMode;
  brush: Brush;
  color: string;
  width: number;
  opacity: number;
  textSize: number;
  selectedIds: string[];
  penSettings: PenSettings;
  smartShapeSettings: SmartShapeSettings;
  onClose: (position?: { scrollTop: number; scrollLeft: number }) => void;
  onProjectUpdate: (changes: Partial<WhiteboardProject>) => void;
  onPagePaperColorChange: (pageId: string, paperColor: string) => void;
  onPageOrientationChange: (pageId: string, orientation: WhiteboardOrientation) => void;
  onPageViewModeChange: (pageId: string, viewMode: WhiteboardViewMode) => void;
  onPageSelect: (pageId: string) => void;
  onPageAdd: (template?: WhiteboardTemplate) => void;
  onPageDuplicate: (pageId: string) => void;
  onPageDelete: (pageId: string) => void;
  onPageReorder: (pageId: string, direction: 'up' | 'down') => void;
  onAnnotationCommit: (next: AnnObj[]) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onAnnotationSelect: (ids: string[]) => void;
  onTemplateSave: (template: WhiteboardTemplate) => void;
  onTemplateApply: (pageId: string, template: WhiteboardTemplate) => void;
  onPageSourceChange: (pageId: string, sourcePage: number | null) => void;
  onImageImport: (files: File[], pageId: string) => void;
  onImageUpdate: (imageId: string, changes: Partial<BoardImage>) => void;
  onImageDuplicate: (imageId: string) => void;
  onImageDelete: (imageId: string) => void;
  onSolutionCoverChange: (cover: SolutionCover) => void;
  onSolutionCoverDelete: (coverId: string) => void;
  onExamCardChange: (card: BoardExamCard) => void;
  onExamCardEdit: () => void;
  onSourceJump: (docId: string, page: number, position?: { scrollTop: number; scrollLeft: number }) => void;
  onExport: (options: WhiteboardExportOptions) => void;
  onEditableExport: () => void;
  onEditableImport: (file: File) => void;
  onAnnotationToolChange: (changes: WhiteboardToolChanges) => void;
  onPressureCapability: (capability: PressureCapability) => void;
  getImageSrc?: (assetId: string) => string | undefined;
}

const BUILT_IN_TEMPLATES = WHITEBOARD_TEMPLATES;

const SWATCHES = ['#fffefa', '#f4f0e6', '#edf4f2', '#f3eef4', '#eef1f5', '#17212d', '#090d14'];
const INK_SWATCHES = ['#b9d2dc', '#d7c7a8', '#b7c9b7', '#c8bdd2', '#e4a7a0'];
const cls = (...parts: Array<string | false | undefined>) => parts.filter(Boolean).join(' ');
function isDarkColor(hex: string) {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match) return false;
  const value = Number.parseInt(match[1]!, 16);
  const channels = [(value >> 16) & 255, (value >> 8) & 255, value & 255].map((channel) => {
    const normalized = channel / 255;
    return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  });
  return (0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!) < 0.18;
}
type ImageGesture = {
  pointerId: number;
  image: BoardImage;
  initialImage: BoardImage;
  startPoint: WhiteboardPoint;
  handle: 'move' | BoardImageResizeHandle;
  moved: boolean;
};
const IMAGE_RESIZE_HANDLES: Array<{ id: BoardImageResizeHandle; className: string; cursor: string }> = [
  { id: 'left', className: 'left-0 top-1/2 -translate-x-1/2 -translate-y-1/2', cursor: 'ew-resize' },
  { id: 'right', className: 'right-0 top-1/2 translate-x-1/2 -translate-y-1/2', cursor: 'ew-resize' },
  { id: 'top', className: 'left-1/2 top-0 -translate-x-1/2 -translate-y-1/2', cursor: 'ns-resize' },
  { id: 'bottom', className: 'bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2', cursor: 'ns-resize' },
  { id: 'top-left', className: 'left-0 top-0 -translate-x-1/2 -translate-y-1/2', cursor: 'nwse-resize' },
  { id: 'top-right', className: 'right-0 top-0 translate-x-1/2 -translate-y-1/2', cursor: 'nesw-resize' },
  { id: 'bottom-left', className: 'bottom-0 left-0 -translate-x-1/2 translate-y-1/2', cursor: 'nesw-resize' },
  { id: 'bottom-right', className: 'bottom-0 right-0 translate-x-1/2 translate-y-1/2', cursor: 'nwse-resize' },
];

function TemplatePreview({ template, compact = false }: { template: WhiteboardTemplate; compact?: boolean }) {
  const ruled = template.layout === 'line' || template.layout === 'cornell' || template.layout === 'science-explanation' || template.layout === 'comparison-interview';
  const dotted = template.layout === 'dotted';
  const grid = template.layout === 'grid';
  return (
    <div aria-hidden="true" className={cls('relative overflow-hidden rounded-md border border-slate-300/80', compact ? 'h-10 w-8' : 'h-24 w-full')}
      style={{ backgroundColor: template.paperColor,
        backgroundImage: dotted
          ? `radial-gradient(${template.lineColor} 0.8px, transparent 1px)`
          : grid
            ? `linear-gradient(${template.lineColor} 1px,transparent 1px),linear-gradient(90deg,${template.lineColor} 1px,transparent 1px)`
            : ruled ? `repeating-linear-gradient(to bottom,transparent 0,transparent ${Math.max(10, template.spacing - 1)}px,${template.lineColor} ${Math.max(10, template.spacing - 1)}px,${template.lineColor} ${template.spacing}px)` : undefined,
        backgroundSize: dotted ? `${template.spacing}px ${template.spacing}px` : grid ? `${template.spacing}px ${template.spacing}px` : undefined }}>
      {['two-column', 'comparison-interview'].includes(template.layout) && <span className="absolute inset-y-2 left-1/2 border-l" style={{ borderColor: template.lineColor }} />}
      {template.layout === 'cornell' && <span className="absolute inset-y-1 left-[32%] border-l" style={{ borderColor: template.lineColor }} />}
      {template.layout === 'science-explanation' && <span className="absolute inset-x-2 top-1/3 border-b" style={{ borderColor: template.lineColor }} />}
      {template.layout === 'mind-map' && <span className="absolute left-1/2 top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full border" style={{ borderColor: template.lineColor }} />}
      <span className="absolute inset-y-0 left-2 border-l" style={{ borderColor: `${template.lineColor}99` }} />
    </div>
  );
}

function ModalFrame({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="fixed inset-0 z-[120] grid place-items-center bg-slate-950/65 p-2 sm:p-5" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-label={title} dir="rtl" className="flex max-h-[96dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-2xl sm:max-h-[90dvh]">
        <header className="flex shrink-0 items-center justify-between border-b border-border px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-xl bg-[hsl(var(--gold)/.14)] text-gold-contrast"><LayoutTemplate className="size-4" /></span><h2 className="font-display text-lg font-semibold sm:text-xl">{title}</h2></div>
          <button type="button" data-testid="button-close-modal" onClick={onClose} aria-label="Close" className="grid size-9 place-items-center rounded-lg hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><X className="size-4" /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        {footer && <footer className="shrink-0 border-t border-border bg-card px-4 py-3 sm:px-6">{footer}</footer>}
      </section>
    </div>
  );
}

export function IndependentWhiteboard(props: IndependentWhiteboardProps) {
  const { t } = useSettings();
  const {
    compactMode = false, overlayMode = false,
    project, pages, currentPage, annotations, images, pageWidth, pageHeight, tool, eraserMode, brush,
    color, width, opacity, textSize, selectedIds, penSettings, smartShapeSettings, onClose,
    onProjectUpdate, onPagePaperColorChange, onPageOrientationChange, onPageViewModeChange,
    onPageSelect, onPageAdd, onPageDuplicate, onPageDelete, onPageReorder,
    onAnnotationCommit, onAnnotationSelect, onUndo, onRedo, canUndo, canRedo, onTemplateSave, onTemplateApply, onPageSourceChange, onImageImport,
    onImageUpdate, onImageDelete, onSourceJump, onExport, onAnnotationToolChange,
    onImageDuplicate,
    onSolutionCoverChange, onSolutionCoverDelete, onExamCardChange, onExamCardEdit,
    onEditableExport, onEditableImport, onPressureCapability, getImageSrc,
  } = props;
  const [panel, setPanel] = useState<'settings' | 'export' | null>(null);
  const [templateTab, setTemplateTab] = useState<'library' | 'mine'>('library');
  const [pageDraft, setPageDraft] = useState<WhiteboardPage | null>(null);
  const [confirmDeletePage, setConfirmDeletePage] = useState(false);
  const [lessonTitle, setLessonTitle] = useState(project.title);
  const [exportPageIds, setExportPageIds] = useState<string[]>([currentPage.id]);
  const [exportScope, setExportScope] = useState<'all' | 'selected'>('selected');
  const [format, setFormat] = useState<WhiteboardExportOptions['format']>('pdf');
  const [quality, setQuality] = useState<WhiteboardExportOptions['quality']>('high');
  const [teacherName, setTeacherName] = useState('');
  const [pageNumbers, setPageNumbers] = useState(true);
  const [sourceRefs, setSourceRefs] = useState(false);
  const [customTemplateName, setCustomTemplateName] = useState('');
  const [activeImageId, setActiveImageId] = useState<string | null>(null);
  const [quickSettingsOpen, setQuickSettingsOpen] = useState(false);
  const safePaperColor = typeof currentPage.paperColor === 'string' ? currentPage.paperColor : '#fffefa';
  const imageGestureRef = useRef<ImageGesture | null>(null);
  const [imageGesture, setImageGesture] = useState<ImageGesture | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const projectInputRef = useRef<HTMLInputElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  const scrollSaveTimerRef = useRef<number | null>(null);
  const swipeStartYRef = useRef<number | null>(null);
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });
  const [preserveImageAspect, setPreserveImageAspect] = useState(() => {
    try {
      const stored = localStorage.getItem('aew:whiteboard-image-aspect');
      return stored === null ? true : stored === 'true';
    } catch { return true; }
  });
  const templateList = useMemo(() => [...BUILT_IN_TEMPLATES, ...(project.customTemplates ?? [])], [project.customTemplates]);
  const myTemplates = templateList.filter((template) => template.userCreated);
  const orientation = resolveWhiteboardOrientation(currentPage);
  const viewMode = resolveWhiteboardViewMode(currentPage);
  const viewFrame = calculateWhiteboardViewFrame(
    Math.max(160, viewportSize.width || 980),
    Math.max(160, viewportSize.height || 720),
    pageWidth,
    pageHeight,
    orientation,
    viewMode,
  );
  const paperW = viewFrame.paperWidth;
  const paperH = viewFrame.paperHeight;
  const scale = viewMode === 'stretch' ? 1 : viewFrame.contentScale;
  const displayScaleX = paperW / viewFrame.pageWidth;
  const displayScaleY = paperH / viewFrame.pageHeight;
  const visibleImages = images.filter((image) => getImageSrc?.(image.assetId));
  const selectedImage = visibleImages.find((image) => activeImageId === image.id || selectedIds.includes(`image:${image.id}`));

  useEffect(() => {
    try { localStorage.setItem('aew:whiteboard-image-aspect', String(preserveImageAspect)); } catch { /* private browsing may deny local storage */ }
  }, [preserveImageAspect]);
  useEffect(() => {
    if (!overlayMode || window.parent === window) return;
    const onParentMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== window.parent) return;
      if (event.data && typeof event.data === 'object' && (event.data as { type?: unknown }).type === 'aew:whiteboard-open-settings') {
        setQuickSettingsOpen(true);
        window.parent.postMessage({ type: 'aew:whiteboard-settings-opened', projectId: project.id }, window.location.origin);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && quickSettingsOpen) {
        setQuickSettingsOpen(false);
        event.stopPropagation();
      }
    };
    window.addEventListener('message', onParentMessage);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('message', onParentMessage);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [overlayMode, project.id, quickSettingsOpen]);
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      setViewportSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [compactMode]);

  const patchPageDraft = <K extends keyof WhiteboardPage>(key: K, value: WhiteboardPage[K]) => {
    setPageDraft((draft) => draft ? { ...draft, [key]: value } : draft);
  };
  const applyTemplateToDraft = (template: WhiteboardTemplate) => {
    setPageDraft((draft) => draft ? { ...draft, ...template, id: draft.id, templateId: template.id, title: draft.title, sourceDocId: draft.sourceDocId, sourcePage: draft.sourcePage } : draft);
  };
  const openSettings = () => {
    setPageDraft({ ...currentPage });
    setLessonTitle(project.title);
    setTemplateTab('library');
    setPanel('settings');
  };
  const addImageFiles = (files: FileList | null) => {
    if (files?.length) onImageImport(Array.from(files), currentPage.id);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };
  const startImageGesture = (event: React.PointerEvent<HTMLElement>, image: BoardImage, handle: 'move' | BoardImageResizeHandle = 'move') => {
    if (!event.isPrimary || event.button !== 0) return;
    if (imageGestureRef.current) return;
    const rect = paperRef.current?.getBoundingClientRect();
    if (!rect) return;
    event.preventDefault();
    event.stopPropagation();
    setActiveImageId(image.id);
    onAnnotationSelect([`image:${image.id}`]);
    const startPoint = clientPointToWhiteboard({ x: event.clientX, y: event.clientY }, rect, pageWidth, pageHeight);
    const gesture: ImageGesture = { pointerId: event.pointerId, image, initialImage: image, startPoint, handle, moved: false };
    imageGestureRef.current = gesture;
    setImageGesture(gesture);
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const moveImageGesture = (event: React.PointerEvent<HTMLElement>) => {
    const active = imageGestureRef.current;
    if (!active || active.pointerId !== event.pointerId) return;
    const rect = paperRef.current?.getBoundingClientRect();
    if (!rect) return;
    event.preventDefault();
    event.stopPropagation();
    const currentPoint = clientPointToWhiteboard({ x: event.clientX, y: event.clientY }, rect, pageWidth, pageHeight);
    const moved = Math.hypot(currentPoint.x - active.startPoint.x, currentPoint.y - active.startPoint.y) > 0.5;
    const nextImage = updateBoardImageFromGesture(active.initialImage, active.startPoint, currentPoint, active.handle, pageWidth, pageHeight, preserveImageAspect);
    const gesture: ImageGesture = { ...active, image: nextImage, moved };
    imageGestureRef.current = gesture;
    setImageGesture(gesture);
  };
  const finishImageGesture = (event: React.PointerEvent<HTMLElement>) => {
    const active = imageGestureRef.current;
    if (!active || active.pointerId !== event.pointerId) return;
    event.stopPropagation();
    if (active.moved) onImageUpdate(active.image.id, {
      x: active.image.x,
      y: active.image.y,
      width: active.image.width,
      height: active.image.height,
    });
    imageGestureRef.current = null;
    setImageGesture(null);
  };
  const updateExportSelection = (id: string, checked: boolean) => {
    setExportPageIds((old) => checked ? [...new Set([...old, id])] : old.filter((pageId) => pageId !== id));
  };
  const getToolLabel = (next: Tool) => ({
    pen: t('قلم', 'Pen'), highlight: t('ماركر', 'Highlight'), eraser: t('ممحاة', 'Eraser'),
    select: t('تحديد', 'Select'), text: t('نص', 'Text'), line: t('خط', 'Line'),
    arrow: t('سهم', 'Arrow'), rect: t('مستطيل', 'Rectangle'), ellipse: t('بيضاوي', 'Ellipse'),
  })[next];
  const selectTool = (next: Tool) => onAnnotationToolChange({ tool: next });
  const templateForPage = templateList.find((item) => item.id === currentPage.templateId) ?? BUILT_IN_TEMPLATES[0];
  useEffect(() => {
    if (!panel) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') setPanel(null); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [panel]);
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    viewport.scrollTop = project.scrollTop;
    viewport.scrollLeft = project.scrollLeft;
  }, [project.id]);
  useEffect(() => () => {
    if (scrollSaveTimerRef.current !== null) window.clearTimeout(scrollSaveTimerRef.current);
    const viewport = viewportRef.current;
    if (viewport) onProjectUpdate({ scrollTop: viewport.scrollTop, scrollLeft: viewport.scrollLeft });
  }, [compactMode, onProjectUpdate, project.id]);
  const saveScrollPositionSoon = (viewport: HTMLDivElement) => {
    if (scrollSaveTimerRef.current !== null) window.clearTimeout(scrollSaveTimerRef.current);
    scrollSaveTimerRef.current = window.setTimeout(() => {
      onProjectUpdate({ scrollTop: viewport.scrollTop, scrollLeft: viewport.scrollLeft });
      scrollSaveTimerRef.current = null;
    }, 180);
  };
  const commitScrollPosition = () => {
    if (scrollSaveTimerRef.current !== null) window.clearTimeout(scrollSaveTimerRef.current);
    scrollSaveTimerRef.current = null;
    const viewport = viewportRef.current;
    if (viewport) onProjectUpdate({ scrollTop: viewport.scrollTop, scrollLeft: viewport.scrollLeft });
  };
  const closeBoard = () => {
    const viewport = viewportRef.current;
    const position = { scrollTop: viewport?.scrollTop ?? project.scrollTop, scrollLeft: viewport?.scrollLeft ?? project.scrollLeft };
    commitScrollPosition();
    onClose(position);
  };
  const jumpToSource = (docId: string, page: number) => {
    const viewport = viewportRef.current;
    const position = { scrollTop: viewport?.scrollTop ?? project.scrollTop, scrollLeft: viewport?.scrollLeft ?? project.scrollLeft };
    commitScrollPosition();
    onSourceJump(docId, page, position);
  };

  return (
    <main dir="rtl" className={cls(
      'relative flex h-[100dvh] min-h-0 w-full flex-col overflow-hidden text-foreground',
      compactMode && overlayMode
        ? 'fixed inset-0 z-[90] bg-background'
        : 'bg-background',
    )}>
      <div className={cls(
        'flex h-full min-h-0 w-full flex-col overflow-hidden',
        compactMode && overlayMode
          ? 'rounded-none border-0 bg-background shadow-none'
          : '',
      )}>
      {compactMode ? (!overlayMode && (
      <header className="relative z-30 flex min-h-12 shrink-0 items-center gap-1.5 border-b border-border bg-card/95 px-2 shadow-sm sm:gap-2 sm:px-3">
        <button type="button" data-testid="button-board-close" onClick={closeBoard} aria-label={t('العودة إلى الاستوديو', 'Back to studio')} title={t('إغلاق السبورة والعودة إلى الملف', 'Close board and return to document')} className="grid size-9 shrink-0 place-items-center rounded-lg border border-border text-muted-foreground hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><ArrowRight className="size-4" /></button>
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-semibold sm:text-sm">{project.title}</div>
          <div className="text-[9px] text-muted-foreground">{t('شرح محفوظ محليًا', 'Lesson saved locally')}</div>
        </div>
        <button type="button" aria-label={t('الصفحة السابقة', 'Previous page')} title={t('الصفحة السابقة', 'Previous page')} disabled={pages.findIndex((page) => page.id === currentPage.id) <= 0}
          onClick={() => { const index = pages.findIndex((page) => page.id === currentPage.id); if (index > 0) onPageSelect(pages[index - 1]!.id); }}
          className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-secondary disabled:opacity-30"><ArrowRight className="size-4" /></button>
        {pages.length > 1 && <details className="relative shrink-0">
          <summary data-testid="button-board-page-menu" aria-label={t('صفحات الشرح', 'Lesson pages')} className="flex h-9 max-w-[145px] cursor-pointer list-none items-center gap-1 rounded-lg border border-border px-2 text-[10px] hover:bg-secondary sm:max-w-[190px]">
            <span className="truncate">{pages.findIndex((page) => page.id === currentPage.id) + 1} / {pages.length} · {currentPage.title}</span><ArrowDown className="size-3 shrink-0" />
          </summary>
          <div role="menu" className="absolute end-0 top-full z-[60] mt-1 max-h-[55dvh] w-[min(84vw,20rem)] overflow-y-auto rounded-xl border border-border bg-card p-1.5 text-card-foreground shadow-xl">
            {pages.map((page, index) => <div key={page.id} className={cls('flex items-center gap-1 rounded-lg p-1', page.id === currentPage.id && 'bg-[hsl(var(--gold)/.10)]')}>
              <button type="button" role="menuitem" data-testid={`button-select-page-${page.id}`} aria-current={page.id === currentPage.id ? 'page' : undefined}
                onClick={(event) => { onPageSelect(page.id); event.currentTarget.closest('details')?.removeAttribute('open'); }}
                className="min-w-0 flex-1 truncate rounded-md px-2 py-2 text-start text-xs hover:bg-secondary">{index + 1}. {page.title}</button>
              <button type="button" data-testid={`button-page-up-${page.id}`} disabled={index === 0} aria-label={t('نقل الصفحة لأعلى', 'Move page up')} onClick={() => onPageReorder(page.id, 'up')} className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-secondary disabled:opacity-30"><ArrowUp className="size-3.5" /></button>
              <button type="button" data-testid={`button-page-duplicate-${page.id}`} aria-label={t('تكرار الصفحة', 'Duplicate page')} onClick={() => onPageDuplicate(page.id)} className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-secondary"><Copy className="size-3.5" /></button>
              <button type="button" data-testid={`button-page-down-${page.id}`} disabled={index === pages.length - 1} aria-label={t('نقل الصفحة لأسفل', 'Move page down')} onClick={() => onPageReorder(page.id, 'down')} className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-secondary disabled:opacity-30"><ArrowDown className="size-3.5" /></button>
            </div>)}
            <button type="button" data-testid="button-delete-current-page" disabled={pages.length <= 1} onClick={() => setConfirmDeletePage(true)} className="mt-1 flex min-h-9 w-full items-center gap-2 rounded-md px-2 text-xs text-destructive hover:bg-destructive/10 disabled:opacity-35"><Trash2 className="size-3.5" />{t('حذف الصفحة الحالية', 'Delete current page')}</button>
          </div>
        </details>}
        <button type="button" aria-label={t('الصفحة التالية', 'Next page')} title={t('الصفحة التالية', 'Next page')} disabled={pages.findIndex((page) => page.id === currentPage.id) >= pages.length - 1}
          onClick={() => { const index = pages.findIndex((page) => page.id === currentPage.id); if (index < pages.length - 1) onPageSelect(pages[index + 1]!.id); }}
          className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-secondary disabled:opacity-30"><ArrowLeft className="size-4" /></button>
        <button type="button" data-testid="button-add-page" aria-label={t('إضافة صفحة', 'Add page')} title={t('إضافة صفحة شرح', 'Add lesson page')} onClick={() => onPageAdd()}
          className="grid size-9 shrink-0 place-items-center rounded-lg bg-[hsl(var(--petrol)/.14)] text-[hsl(var(--petrol))] hover:bg-[hsl(var(--petrol)/.22)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Plus className="size-4" /></button>
        <details className="relative shrink-0">
          <summary data-testid="button-board-more" aria-label={t('المزيد من أدوات السبورة', 'More board tools')} className="grid size-9 cursor-pointer list-none place-items-center rounded-lg border border-border text-muted-foreground hover:bg-secondary"><MoreHorizontal className="size-4" /></summary>
          <div role="menu" className="absolute end-0 top-full z-[60] mt-1 w-56 rounded-xl border border-border bg-card p-1.5 text-card-foreground shadow-xl">
            <button type="button" data-testid="button-board-toggle-paper" onClick={() => {
              const dark = !isDarkColor(safePaperColor);
              onPagePaperColorChange(currentPage.id, dark ? '#111827' : '#fffefa');
            }} className="flex min-h-9 w-full items-center gap-2 rounded-md px-2 text-start text-xs hover:bg-secondary">
              <span className="grid size-4 place-items-center rounded border border-border" style={{ backgroundColor: isDarkColor(safePaperColor) ? '#fffefa' : '#111827' }} />
              {isDarkColor(safePaperColor) ? t('تحويل إلى سبورة بيضاء', 'Switch to whiteboard') : t('تحويل إلى سبورة سوداء', 'Switch to darkboard')}
            </button>
            <button type="button" data-testid="button-open-page-settings" onClick={() => openSettings()} className="flex min-h-9 w-full items-center gap-2 rounded-md px-2 text-start text-xs hover:bg-secondary"><Settings2 className="size-4" />{t('إعدادات الصفحة والقوالب', 'Page settings and templates')}</button>
            <button type="button" data-testid="button-open-export" onClick={() => { setExportPageIds([currentPage.id]); setPanel('export'); }} className="flex min-h-9 w-full items-center gap-2 rounded-md px-2 text-start text-xs hover:bg-secondary"><Download className="size-4" />{t('تصدير الصفحات', 'Export pages')}</button>
            <button type="button" data-testid="button-import-board-project" title={t('فتح ملف سبورة قابل للتعديل', 'Open editable board file')} onClick={() => projectInputRef.current?.click()} className="flex min-h-9 w-full items-center gap-2 rounded-md px-2 text-start text-xs hover:bg-secondary"><Upload className="size-4" />{t('فتح مشروع سبورة', 'Open board project')}</button>
            <button type="button" data-testid="button-export-board-project" title={t('حفظ نسخة قابلة للتعديل', 'Save editable project')} onClick={onEditableExport} className="flex min-h-9 w-full items-center gap-2 rounded-md px-2 text-start text-xs hover:bg-secondary"><Save className="size-4" />{t('حفظ مشروع قابل للتعديل', 'Save editable project')}</button>
          </div>
        </details>
      </header>
      )) : (
      <header className="z-20 flex min-h-14 shrink-0 items-center gap-2 border-b border-border bg-card px-2.5 shadow-sm sm:px-4">
        <button type="button" data-testid="button-board-close" onClick={closeBoard} aria-label={t('العودة إلى الاستوديو', 'Back to studio')} className="grid size-9 shrink-0 place-items-center rounded-lg border border-border text-muted-foreground hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><ArrowRight className="size-4" /></button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2"><span className="hidden size-2 rounded-full bg-[hsl(var(--petrol))] sm:block" /><h1 data-testid="text-board-title" className="truncate text-sm font-semibold sm:text-base">{project.title}</h1><span className="hidden rounded-full border border-[hsl(var(--petrol)/.3)] bg-[hsl(var(--petrol)/.08)] px-2 py-0.5 text-[10px] text-[hsl(var(--petrol))] sm:inline">{t('محفوظ محليًا', 'Saved locally')}</span></div>
          <p className="hidden text-[10px] text-muted-foreground sm:block">{t('سبورة شرح مستقلة', 'Independent lesson board')} · {pages.length} {t('صفحات', 'pages')}</p>
        </div>
        <label className="hidden items-center gap-2 rounded-lg border border-border px-2.5 py-1.5 text-[11px] text-muted-foreground sm:flex">
          <MoveHorizontal className="size-3.5" /><span>{t('السحب لأعلى يضيف صفحة', 'Swipe up adds a page')}</span>
          <input data-testid="toggle-swipe-to-add" type="checkbox" role="switch" checked={project.swipeToAdd} onChange={(e) => onProjectUpdate({ swipeToAdd: e.target.checked })} className="accent-[hsl(var(--petrol))]" />
        </label>
        <button type="button" data-testid="button-import-board-project" title={t('فتح ملف سبورة قابل للتعديل', 'Open editable board file')} onClick={() => projectInputRef.current?.click()} className="grid size-9 shrink-0 place-items-center rounded-lg border border-border text-muted-foreground hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Upload className="size-4" /><span className="sr-only">{t('فتح ملف مشروع', 'Open project file')}</span></button>
        <button type="button" data-testid="button-export-board-project" title={t('حفظ نسخة قابلة للتعديل', 'Save editable project')} onClick={onEditableExport} className="grid size-9 shrink-0 place-items-center rounded-lg border border-border text-muted-foreground hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Save className="size-4" /><span className="sr-only">{t('حفظ نسخة قابلة للتعديل', 'Save editable project')}</span></button>
        <button type="button" data-testid="button-open-page-settings" onClick={openSettings} aria-label={t('إعدادات الصفحة والقوالب', 'Page settings and templates')} className="flex h-9 items-center gap-2 rounded-lg border border-border px-2.5 text-xs hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Settings2 className="size-4" /><span className="hidden sm:inline">{t('إعدادات الصفحة', 'Page settings')}</span></button>
        <button type="button" data-testid="button-open-export" onClick={() => { setExportPageIds([currentPage.id]); setPanel('export'); }} className="flex h-9 items-center gap-2 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Download className="size-4" /><span className="hidden sm:inline">{t('تصدير', 'Export')}</span></button>
      </header>
      )}
      <input ref={projectInputRef} data-testid="input-open-board-project" type="file" accept=".aewboard" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) onEditableImport(file); event.target.value = ''; }} />

      <div className={cls('flex min-h-0 flex-1', compactMode ? 'flex-col' : '')}>
        {!compactMode && <aside aria-label={t('صفحات السبورة', 'Board pages')} className="z-10 flex w-[70px] shrink-0 flex-col border-e border-border bg-sidebar sm:w-[92px]">
          <div className="flex items-center justify-between px-2 py-2"><span className="text-[10px] font-semibold text-muted-foreground">{t('الصفحات', 'PAGES')}</span><button type="button" data-testid="button-add-page" aria-label={t('إضافة صفحة', 'Add page')} onClick={() => onPageAdd()} className="grid size-7 place-items-center rounded-md bg-[hsl(var(--petrol)/.12)] text-[hsl(var(--petrol))] hover:bg-[hsl(var(--petrol)/.2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Plus className="size-4" /></button></div>
          <nav className="min-h-0 flex-1 space-y-2 overflow-y-auto px-1.5 pb-3 sm:px-2" aria-label={t('صفحات الدرس', 'Lesson pages')}>
            {pages.map((page, index) => {
              const thumbnail = templateList.find((template) => template.id === page.templateId) ?? { ...templateForPage, ...page };
              return <div key={page.id} className="group relative">
                <button type="button" data-testid={`button-select-page-${page.id}`} aria-current={page.id === currentPage.id ? 'page' : undefined} aria-label={`${t('صفحة', 'Page')} ${index + 1}: ${page.title}`} onClick={() => onPageSelect(page.id)}
                  className={cls('w-full rounded-lg p-1 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', page.id === currentPage.id ? 'bg-[hsl(var(--gold)/.15)] ring-1 ring-[hsl(var(--gold)/.65)]' : 'hover:bg-secondary')}>
                  <TemplatePreview template={thumbnail} compact />
                  <span className="mt-1 block truncate text-center text-[9px] text-muted-foreground">{String(index + 1).padStart(2, '0')} · {page.title}</span>
                </button>
                <div className="mt-1 flex justify-center gap-0.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
                  <button type="button" data-testid={`button-page-up-${page.id}`} aria-label={t('نقل الصفحة لأعلى', 'Move page up')} disabled={index === 0} onClick={() => onPageReorder(page.id, 'up')} className="grid size-5 place-items-center rounded text-muted-foreground hover:bg-secondary disabled:opacity-30"><ArrowUp className="size-3" /></button>
                  <button type="button" data-testid={`button-page-duplicate-${page.id}`} aria-label={t('تكرار الصفحة', 'Duplicate page')} onClick={() => onPageDuplicate(page.id)} className="grid size-5 place-items-center rounded text-muted-foreground hover:bg-secondary"><Copy className="size-3" /></button>
                  <button type="button" data-testid={`button-page-down-${page.id}`} aria-label={t('نقل الصفحة لأسفل', 'Move page down')} disabled={index === pages.length - 1} onClick={() => onPageReorder(page.id, 'down')} className="grid size-5 place-items-center rounded text-muted-foreground hover:bg-secondary disabled:opacity-30"><ArrowDown className="size-3" /></button>
                </div>
              </div>;
            })}
            {!pages.length && <div className="py-8 text-center text-[10px] text-muted-foreground">{t('لا توجد صفحات بعد', 'No pages yet')}</div>}
          </nav>
          <button type="button" data-testid="button-delete-current-page" disabled={pages.length <= 1} onClick={() => setConfirmDeletePage(true)} title={t('حذف الصفحة الحالية', 'Delete current page')} className="m-2 grid h-8 place-items-center rounded-md border border-border text-muted-foreground hover:border-destructive/40 hover:text-destructive disabled:opacity-30"><Trash2 className="size-3.5" /></button>
        </aside>}

        <section className={cls('flex min-h-0 min-w-0 flex-1 flex-col', compactMode && 'overflow-hidden')}>
          {!overlayMode && <div className={cls('z-10 flex min-h-12 shrink-0 items-center justify-between gap-2 border-b border-border bg-card/95 px-2 sm:px-4', compactMode && 'min-h-9')}>
            <div className="flex min-w-0 items-center gap-2">
              <span className="grid size-7 shrink-0 place-items-center rounded-md bg-secondary text-muted-foreground"><FileText className="size-3.5" /></span>
              <div className="min-w-0"><div className="truncate text-xs font-medium">{currentPage.title}</div><div className="text-[9px] text-muted-foreground">{t('صفحة', 'Page')} {Math.max(0, pages.findIndex((p) => p.id === currentPage.id) + 1)} {t('من', 'of')} {pages.length}</div></div>
            </div>
            <div className="flex items-center gap-1">
              {!compactMode && <>
                <button type="button" data-testid="button-insert-image" onClick={() => fileInputRef.current?.click()} className="flex h-8 items-center gap-1.5 rounded-md border border-border px-2 text-[10px] hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><ImagePlus className="size-3.5 text-[hsl(var(--petrol))]" /><span className="hidden sm:inline">{t('صورة', 'Image')}</span></button>
                <button type="button" data-testid="button-quick-text" aria-label={t('اختيار أداة النص', 'Choose text tool')} onClick={() => selectTool('text')} className={cls('grid size-8 place-items-center rounded-md border border-border hover:bg-secondary', tool === 'text' && 'bg-[hsl(var(--petrol)/.15)] text-[hsl(var(--petrol))]')}><Type className="size-4" /></button>
              </>}
              <input ref={fileInputRef} data-testid="input-board-images" type="file" accept="image/*" multiple className="hidden" onChange={(e) => addImageFiles(e.target.files)} />
              {currentPage.sourceDocId && currentPage.sourcePage && <button type="button" data-testid="button-jump-source" onClick={() => jumpToSource(currentPage.sourceDocId!, currentPage.sourcePage!)} className="flex h-8 items-center gap-1.5 rounded-md border border-border px-2 text-[10px] hover:bg-secondary"><BookOpen className="size-3.5" /><span className="hidden sm:inline">{t('المصدر ص.', 'Source p.')}{currentPage.sourcePage}</span><span className="sm:hidden">{t('مرجع', 'Ref.')}</span></button>}
              {!compactMode && <button type="button" data-testid="button-page-more-actions" title={t('تكرار الصفحة', 'Duplicate page')} onClick={() => onPageDuplicate(currentPage.id)} className="grid size-8 place-items-center rounded-md hover:bg-secondary"><MoreHorizontal className="size-4" /></button>}
            </div>
          </div>}

          {compactMode && <div data-testid="whiteboard-writing-toolbar" aria-label={t('أدوات الكتابة', 'Writing tools')} className={cls(
            'z-[120] flex shrink-0 items-center gap-1 overflow-x-auto text-foreground',
            overlayMode
              ? 'absolute bottom-[4.5rem] left-1/2 max-w-[calc(100vw-1rem)] -translate-x-1/2 rounded-xl border border-border/70 bg-[hsl(221_46%_8%/.96)] px-2 py-1.5 shadow-2xl backdrop-blur-md'
              : 'border-b border-border bg-[hsl(221_46%_8%/.92)] px-2 py-1.5 shadow-sm',
          )} dir="rtl">
            <button type="button" data-testid="button-whiteboard-undo" aria-label={t('تراجع', 'Undo')} title={t('تراجع', 'Undo')} disabled={!canUndo} onClick={onUndo} className="grid size-9 shrink-0 place-items-center rounded-lg border border-border/70 text-muted-foreground hover:bg-secondary disabled:opacity-35"><Undo2 className="size-4" /></button>
            <button type="button" data-testid="button-whiteboard-redo" aria-label={t('إعادة', 'Redo')} title={t('إعادة', 'Redo')} disabled={!canRedo} onClick={onRedo} className="grid size-9 shrink-0 place-items-center rounded-lg border border-border/70 text-muted-foreground hover:bg-secondary disabled:opacity-35"><Redo2 className="size-4" /></button>
            {overlayMode && <>
              {pages.length > 1 && <details className="relative shrink-0">
                <summary data-testid="button-board-page-menu" aria-label={t('صفحات الشرح', 'Lesson pages')} className="grid h-9 cursor-pointer list-none place-items-center rounded-lg border border-border/70 px-2 text-[10px] hover:bg-secondary">
                  {pages.findIndex((page) => page.id === currentPage.id) + 1}/{pages.length}
                </summary>
                <div role="menu" className="absolute bottom-full end-0 z-[140] mb-2 max-h-[55dvh] w-[min(84vw,20rem)] overflow-y-auto rounded-xl border border-border bg-card p-1.5 text-card-foreground shadow-xl">
                  {pages.map((page, index) => <div key={page.id} className={cls('flex items-center gap-1 rounded-lg p-1', page.id === currentPage.id && 'bg-[hsl(var(--gold)/.10)]')}>
                    <button type="button" role="menuitem" data-testid={`button-select-page-${page.id}`} aria-current={page.id === currentPage.id ? 'page' : undefined}
                      onClick={(event) => { onPageSelect(page.id); event.currentTarget.closest('details')?.removeAttribute('open'); }}
                      className="min-w-0 flex-1 truncate rounded-md px-2 py-2 text-start text-xs hover:bg-secondary">{index + 1}. {page.title}</button>
                    <button type="button" data-testid={`button-page-up-${page.id}`} aria-label={t('نقل الصفحة لأعلى', 'Move page up')} disabled={index === 0} onClick={() => onPageReorder(page.id, 'up')} className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-secondary disabled:opacity-30"><ArrowUp className="size-3.5" /></button>
                    <button type="button" data-testid={`button-page-duplicate-${page.id}`} aria-label={t('تكرار الصفحة', 'Duplicate page')} onClick={() => onPageDuplicate(page.id)} className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-secondary"><Copy className="size-3.5" /></button>
                    <button type="button" data-testid={`button-page-down-${page.id}`} aria-label={t('نقل الصفحة لأسفل', 'Move page down')} disabled={index === pages.length - 1} onClick={() => onPageReorder(page.id, 'down')} className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-secondary disabled:opacity-30"><ArrowDown className="size-3.5" /></button>
                  </div>)}
                  <button type="button" data-testid="button-delete-current-page" disabled={pages.length <= 1} onClick={() => setConfirmDeletePage(true)} className="mt-1 flex min-h-9 w-full items-center gap-2 rounded-md px-2 text-xs text-destructive hover:bg-destructive/10 disabled:opacity-35"><Trash2 className="size-3.5" />{t('حذف الصفحة الحالية', 'Delete current page')}</button>
                </div>
              </details>}
              <button type="button" data-testid="button-add-page" aria-label={t('إضافة صفحة', 'Add page')} title={t('إضافة صفحة', 'Add page')} onClick={() => onPageAdd()}
                className="grid size-9 shrink-0 place-items-center rounded-lg bg-[hsl(var(--petrol)/.2)] text-[hsl(var(--petrol))] hover:bg-[hsl(var(--petrol)/.3)]"><Plus className="size-4" /></button>
              <details className="relative shrink-0">
                <summary data-testid="button-board-more" aria-label={t('المزيد من أدوات السبورة', 'More board tools')} className="grid size-9 cursor-pointer list-none place-items-center rounded-lg border border-border/70 text-muted-foreground hover:bg-secondary"><MoreHorizontal className="size-4" /></summary>
                <div role="menu" className="absolute bottom-full end-0 z-[140] mb-2 w-56 rounded-xl border border-border bg-card p-1.5 text-card-foreground shadow-xl">
                  <button type="button" data-testid="button-board-toggle-paper" onClick={() => onPagePaperColorChange(currentPage.id, isDarkColor(safePaperColor) ? '#fffefa' : '#111827')} className="flex min-h-9 w-full items-center gap-2 rounded-md px-2 text-start text-xs hover:bg-secondary">
                    <span className="size-4 rounded border border-border" style={{ backgroundColor: isDarkColor(safePaperColor) ? '#fffefa' : '#111827' }} />{isDarkColor(safePaperColor) ? t('تحويل إلى سبورة بيضاء', 'Switch to whiteboard') : t('تحويل إلى سبورة سوداء', 'Switch to darkboard')}
                  </button>
                  <button type="button" data-testid="button-open-page-settings" onClick={openSettings} className="flex min-h-9 w-full items-center gap-2 rounded-md px-2 text-start text-xs hover:bg-secondary"><Settings2 className="size-4" />{t('إعدادات القوالب المتقدمة', 'Advanced page settings')}</button>
                  <button type="button" data-testid="button-open-export" onClick={() => { setExportPageIds([currentPage.id]); setPanel('export'); }} className="flex min-h-9 w-full items-center gap-2 rounded-md px-2 text-start text-xs hover:bg-secondary"><Download className="size-4" />{t('تصدير الصفحات', 'Export pages')}</button>
                  <button type="button" data-testid="button-import-board-project" onClick={() => projectInputRef.current?.click()} className="flex min-h-9 w-full items-center gap-2 rounded-md px-2 text-start text-xs hover:bg-secondary"><Upload className="size-4" />{t('فتح مشروع سبورة', 'Open board project')}</button>
                  <button type="button" data-testid="button-export-board-project" onClick={onEditableExport} className="flex min-h-9 w-full items-center gap-2 rounded-md px-2 text-start text-xs hover:bg-secondary"><Save className="size-4" />{t('حفظ مشروع قابل للتعديل', 'Save editable project')}</button>
                </div>
              </details>
            </>}
            <span className="mx-0.5 h-6 w-px shrink-0 bg-border" />
            {([
              ['pen', t('قلم', 'Pen'), FileText], ['highlight', t('ماركر', 'Marker'), FileImage],
              ['eraser', t('ممحاة', 'Eraser'), RotateCcw], ['select', t('تحديد', 'Select'), Grid2X2],
              ['line', t('خط', 'Line'), MoveHorizontal], ['arrow', t('سهم', 'Arrow'), ArrowLeft],
              ['rect', t('مربع', 'Rectangle'), LayoutTemplate], ['ellipse', t('بيضاوي', 'Ellipse'), MoreHorizontal],
              ['text', t('نص', 'Text'), Type],
            ] as const).map(([id, label, Icon]) => <button key={id} type="button" data-testid={`button-tool-${id}`} aria-label={label} aria-pressed={tool === id} title={label} onClick={() => selectTool(id)}
              className={cls('grid size-9 shrink-0 place-items-center rounded-lg border border-transparent text-muted-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', tool === id && 'border-[hsl(var(--petrol)/.4)] bg-[hsl(var(--petrol)/.18)] text-[hsl(var(--petrol))]')}>
              <Icon className="size-4" />
            </button>)}
            <button type="button" data-testid="button-insert-image" aria-label={t('إدراج صورة', 'Insert image')} title={t('إدراج صورة', 'Insert image')} onClick={() => fileInputRef.current?.click()} className="grid size-9 shrink-0 place-items-center rounded-lg border border-border/70 text-muted-foreground hover:bg-secondary"><ImagePlus className="size-4" /></button>
            {selectedImage && <button type="button" data-testid="toggle-image-aspect-ratio" aria-pressed={preserveImageAspect}
              aria-label={preserveImageAspect ? t('نسبة الزوايا محفوظة', 'Corner aspect ratio locked') : t('نسبة الزوايا حرة', 'Corner aspect ratio free')}
              title={preserveImageAspect ? t('حفظ نسبة الأبعاد عند سحب الزوايا', 'Preserve aspect ratio when dragging corners') : t('تغيير أبعاد الزوايا بحرية', 'Resize both corner dimensions freely')}
              onClick={() => setPreserveImageAspect((value) => !value)}
              className={cls('h-9 shrink-0 rounded-lg border px-2 text-[10px]', preserveImageAspect ? 'border-[hsl(var(--gold)/.5)] bg-[hsl(var(--gold)/.12)] text-gold-contrast' : 'border-border text-muted-foreground hover:bg-secondary')}>
              {preserveImageAspect ? t('النسبة محفوظة', 'Ratio locked') : t('نسبة حرة', 'Free ratio')}
            </button>}
            <span className="mx-0.5 h-6 w-px shrink-0 bg-border" />
            <label title={t('لون القلم', 'Ink color')} className="grid size-9 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-lg border border-border/70 bg-card p-1"><input aria-label={t('لون القلم', 'Ink color')} data-testid="input-annotation-color" type="color" value={color} onChange={(e) => onAnnotationToolChange({ color: e.target.value })} className="size-7 cursor-pointer border-0 bg-transparent" /></label>
            <label title={t('سُمك الأداة', 'Tool thickness')} className="flex shrink-0 items-center gap-2 rounded-lg border border-border/70 px-2 py-1 text-[10px] text-muted-foreground">
              <span>{width.toFixed(1)}</span><input aria-label={t('سُمك الأداة', 'Tool thickness')} data-testid="input-annotation-width" type="range" min="1" max="12" step="0.5" value={width} onChange={(e) => onAnnotationToolChange({ width: Number(e.target.value) })} className="w-20 accent-[hsl(var(--petrol))]" />
            </label>
            {tool === 'pen' && <select aria-label={t('نوع القلم', 'Pen type')} data-testid="select-pen-brush" value={brush} onChange={(e) => onAnnotationToolChange({ brush: e.target.value as Brush })} className="h-9 shrink-0 rounded-lg border border-border bg-card px-2 text-[10px]"><option value="pen">{t('قلم', 'Pen')}</option><option value="pencil">{t('رصاص', 'Pencil')}</option><option value="marker">{t('ماركر', 'Marker')}</option><option value="fountain">{t('حبر', 'Fountain')}</option></select>}
            {tool === 'highlight' && <label className="flex shrink-0 items-center gap-1 rounded-lg border border-border/70 px-2 text-[10px]"><span>{opacity}%</span><input aria-label={t('شفافية الماركر', 'Highlighter opacity')} data-testid="input-highlight-opacity" type="range" min="10" max="100" step="5" value={opacity} onChange={(e) => onAnnotationToolChange({ opacity: Number(e.target.value) })} className="w-16 accent-[hsl(var(--petrol))]" /></label>}
            {tool === 'text' && <label className="flex shrink-0 items-center gap-1 rounded-lg border border-border/70 px-2 text-[10px]"><span>{textSize}px</span><input aria-label={t('حجم النص', 'Text size')} data-testid="input-text-size" type="range" min="12" max="48" step="2" value={textSize} onChange={(e) => onAnnotationToolChange({ textSize: Number(e.target.value) })} className="w-16 accent-[hsl(var(--petrol))]" /></label>}
            {tool === 'eraser' && <select aria-label={t('نوع الممحاة', 'Eraser type')} data-testid="select-eraser-mode" value={eraserMode} onChange={(e) => onAnnotationToolChange({ eraserMode: e.target.value as EraserMode })} className="h-9 shrink-0 rounded-lg border border-border bg-card px-2 text-[10px]"><option value="object">{t('عنصر', 'Object')}</option><option value="stroke">{t('ضربة', 'Stroke')}</option><option value="area">{t('مساحة', 'Area')}</option></select>}
            <button type="button" data-testid="toggle-smart-shapes" aria-pressed={smartShapeSettings.enabled} onClick={() => onAnnotationToolChange({ smartShapeSettings: { ...smartShapeSettings, enabled: !smartShapeSettings.enabled } })} className={cls('h-9 shrink-0 rounded-lg border border-border px-2 text-[10px]', smartShapeSettings.enabled ? 'bg-[hsl(var(--gold)/.2)] text-gold-contrast' : 'text-muted-foreground hover:bg-secondary')}>{t('شكل ذكي', 'Smart shape')}</button>
          </div>}

          <div className={cls('flex min-h-0 flex-1', compactMode ? 'bg-transparent' : 'bg-[hsl(var(--background))]')}>
            <div ref={viewportRef} data-testid="whiteboard-viewport" onScroll={(event) => saveScrollPositionSoon(event.currentTarget)} dir="ltr"
              className={cls('relative min-w-0 flex-1 overflow-auto', compactMode ? 'p-0' : 'p-3 sm:p-6')}
              style={{ backgroundColor: compactMode && overlayMode ? '#10151e' : undefined, backgroundImage: compactMode && overlayMode ? undefined : 'radial-gradient(hsl(var(--border)/.55) .75px, transparent .75px)', backgroundSize: '16px 16px' }}>
              <div className="relative" data-testid="whiteboard-scroll-content"
                style={{ width: Math.max(viewportSize.width, paperW), height: Math.max(viewportSize.height, paperH) }}>
                <div className={cls('absolute shrink-0 overflow-hidden shadow-[0_16px_50px_-22px_hsl(220_42%_3%/.8),0_0_0_1px_hsl(220_20%_5%/.15)]', currentPage.canvasMode === 'infinite' ? 'rounded-xl' : 'rounded-[2px]')}
                  dir="rtl" data-testid="whiteboard-paper"
                  style={{ left: viewFrame.paperLeft, top: viewFrame.paperTop, width: paperW, height: paperH, backgroundColor: safePaperColor }}>
                  <PaperLayout page={currentPage} pageWidth={viewFrame.pageWidth} pageHeight={viewFrame.pageHeight} scaleX={displayScaleX} scaleY={displayScaleY} />
                  <div ref={paperRef} data-testid="whiteboard-content-stage" className="absolute z-10"
                    style={{
                      left: viewFrame.contentLeft, top: viewFrame.contentTop,
                      width: viewFrame.contentWidth, height: viewFrame.contentHeight,
                      transform: viewMode === 'stretch' ? `scale(${viewFrame.contentScaleX}, ${viewFrame.contentScaleY})` : undefined,
                      transformOrigin: 'top left',
                    }}>
                  {visibleImages.map((image) => {
                    const src = getImageSrc?.(image.assetId);
                    if (!src) return null;
                    const selected = activeImageId === image.id || selectedIds.includes(`image:${image.id}`);
                    const displayImage = imageGesture?.image.id === image.id ? imageGesture.image : image;
                    return <div key={image.id} data-testid={`whiteboard-image-${image.id}`} onClick={() => { setActiveImageId(image.id); onAnnotationSelect([`image:${image.id}`]); }}
                      onPointerDown={tool === 'select' ? (event) => startImageGesture(event, image) : undefined} onPointerMove={moveImageGesture} onPointerUp={finishImageGesture}
                      onPointerCancel={finishImageGesture} onLostPointerCapture={finishImageGesture}
                      className={cls('absolute z-30 touch-none overflow-visible', tool === 'select' ? 'pointer-events-auto' : 'pointer-events-none', selected ? 'ring-2 ring-[hsl(var(--petrol))] ring-offset-2 ring-offset-transparent' : 'hover:ring-1 hover:ring-[hsl(var(--petrol)/.5)]')}
                      style={{ left: displayImage.x * scale, top: displayImage.y * scale, width: displayImage.width * scale, height: displayImage.height * scale }}>
                      <img src={src} alt={t('صورة على السبورة', 'Whiteboard image')} draggable={false} className="pointer-events-none size-full object-contain" />
                      {selected && <div className="pointer-events-auto absolute right-1 top-1 flex gap-1">
                        <button type="button" data-testid={`button-move-image-${image.id}`} aria-label={t('تحريك الصورة', 'Move image')}
                          onPointerDown={(event) => startImageGesture(event, image, 'move')} onPointerMove={moveImageGesture} onPointerUp={finishImageGesture}
                          onPointerCancel={finishImageGesture} onLostPointerCapture={finishImageGesture}
                          className="grid size-7 touch-none place-items-center rounded-full bg-slate-900/90 text-white"><Move className="size-3.5" /></button>
                        <button type="button" data-testid={`button-copy-image-${image.id}`} aria-label={t('تكرار الصورة', 'Duplicate image')} onPointerDown={(event) => event.stopPropagation()} onClick={(e) => { e.stopPropagation(); onImageDuplicate(image.id); }} className="grid size-7 place-items-center rounded-full bg-slate-900/90 text-white"><Copy className="size-3.5" /></button>
                        <button type="button" data-testid={`button-remove-image-${image.id}`} aria-label={t('حذف الصورة', 'Delete image')} onPointerDown={(event) => event.stopPropagation()} onClick={(e) => { e.stopPropagation(); onImageDelete(image.id); setActiveImageId(null); }} className="grid size-7 place-items-center rounded-full bg-red-700/90 text-white"><X className="size-3.5" /></button>
                      </div>}
                      {selected && IMAGE_RESIZE_HANDLES.map((handle) => <button key={handle.id} type="button"
                        data-testid={`handle-resize-image-${image.id}-${handle.id}`}
                        aria-label={t(`تغيير الحجم من ${handle.id}`, `Resize from ${handle.id}`)}
                        title={preserveImageAspect ? t('اسحب المقبض. النسبة محفوظة عند الزوايا فقط.', 'Drag handle. Aspect ratio is preserved only at corners.') : t('اسحب المقبض لتغيير الحجم.', 'Drag handle to resize.')}
                        onPointerDown={(event) => startImageGesture(event, image, handle.id)} onPointerMove={moveImageGesture} onPointerUp={finishImageGesture}
                        onPointerCancel={finishImageGesture} onLostPointerCapture={finishImageGesture}
                        className={cls('pointer-events-auto absolute z-40 grid size-10 touch-none place-items-center rounded-full border-2 border-white bg-[hsl(var(--petrol))] shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--gold))]', handle.className)}
                        style={{ cursor: handle.cursor, touchAction: 'none' }}>
                        <span className="size-2.5 rounded-sm bg-white" />
                      </button>)}
                    </div>;
                  })}
                  {currentPage.solutionCovers?.length ? <SolutionCoverOverlay
                    covers={currentPage.solutionCovers}
                    pageWidth={pageWidth}
                    pageHeight={pageHeight}
                    scale={scale}
                    onChange={onSolutionCoverChange}
                    onDelete={onSolutionCoverDelete}
                  /> : null}
                  <div className="absolute inset-0 z-20">
                    <AnnotationLayer objects={annotations} pageW={pageWidth} pageH={pageHeight} scale={scale} tool={tool} eraserMode={eraserMode} color={color} width={width} highlightOpacity={opacity} textSize={textSize} brush={brush} selected={selectedIds.filter((id) => !id.startsWith('image:'))} interactive onSelect={onAnnotationSelect} onCommit={onAnnotationCommit} penSettings={penSettings} onPressureCapability={onPressureCapability} smartShapeSettings={smartShapeSettings} />
                  </div>
                  {currentPage.examCard && <ExamCardOverlay card={currentPage.examCard} onChange={onExamCardChange} onEdit={onExamCardEdit} />}
                  </div>
                </div>
              </div>
              {!compactMode && project.swipeToAdd && <button type="button" data-testid="button-swipe-to-add-page" className="mx-auto mt-3 flex min-h-11 w-[min(100%,32rem)] items-center justify-center gap-2 rounded-xl border border-dashed border-[hsl(var(--petrol)/.5)] bg-card/70 px-4 text-xs text-muted-foreground hover:bg-card touch-pan-x"
                onPointerDown={(event) => { if (!event.isPrimary || event.button !== 0) return; swipeStartYRef.current = event.clientY; event.currentTarget.setPointerCapture(event.pointerId); }}
                onPointerUp={(event) => { const start = swipeStartYRef.current; swipeStartYRef.current = null; if (start !== null && start - event.clientY > 64) onPageAdd(); }}
                onPointerCancel={() => { swipeStartYRef.current = null; }}>
                <ArrowUp className="size-4 text-[hsl(var(--petrol))]" />{t('اسحب لأعلى من هنا لإضافة صفحة', 'Swipe up here to add a page')}
              </button>}
              {!compactMode && <div className="pointer-events-none sticky bottom-2 start-2 mt-[-34px] flex w-fit items-center gap-1 rounded-lg border border-border bg-card/90 px-2 py-1 text-[9px] text-muted-foreground shadow-sm backdrop-blur-sm">
                <span className="size-1.5 rounded-full bg-[hsl(var(--petrol))]" />{t('مستقلة عن صفحات الملف', 'Independent from document pages')}
              </div>}
            </div>
            {!compactMode && <aside aria-label={t('أدوات الكتابة', 'Annotation tools')} className="z-10 flex w-[52px] shrink-0 flex-col items-center gap-1.5 border-s border-border bg-sidebar py-2 sm:w-[64px]">
              <div className="flex flex-col gap-1">
                <button type="button" data-testid="button-whiteboard-undo" aria-label={t('تراجع', 'Undo')} title={t('تراجع', 'Undo')} disabled={!canUndo} onClick={onUndo} className="grid size-8 place-items-center rounded-lg border border-border text-muted-foreground hover:bg-secondary disabled:opacity-35"><Undo2 className="size-4" /></button>
                <button type="button" data-testid="button-whiteboard-redo" aria-label={t('إعادة', 'Redo')} title={t('إعادة', 'Redo')} disabled={!canRedo} onClick={onRedo} className="grid size-8 place-items-center rounded-lg border border-border text-muted-foreground hover:bg-secondary disabled:opacity-35"><Redo2 className="size-4" /></button>
              </div>
              {([
                ['select', t('تحديد', 'Select'), Grid2X2], ['pen', t('قلم', 'Pen'), FileText], ['highlight', t('ماركر', 'Marker'), FileImage],
                ['eraser', t('ممحاة', 'Erase'), RotateCcw], ['line', t('خط', 'Line'), MoveHorizontal], ['arrow', t('سهم', 'Arrow'), ArrowLeft],
                ['rect', t('مربع', 'Box'), LayoutTemplate], ['ellipse', t('بيضاوي', 'Oval'), MoreHorizontal], ['text', t('نص', 'Text'), Type],
              ] as const).map(([id, label, Icon]) => <button key={id} type="button" data-testid={`button-tool-${id}`} aria-label={label} aria-pressed={tool === id} title={label} onClick={() => selectTool(id)}
                className={cls('grid size-9 place-items-center rounded-lg border border-transparent text-muted-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:size-10', tool === id && 'border-[hsl(var(--petrol)/.35)] bg-[hsl(var(--petrol)/.13)] text-[hsl(var(--petrol))]')}>
                <Icon className="size-4" />
              </button>)}
              <div className="my-1 h-px w-7 bg-border" />
              <label title="Ink color" className="grid size-8 cursor-pointer place-items-center overflow-hidden rounded-full border border-border bg-card p-1"><input aria-label="Ink color" data-testid="input-annotation-color" type="color" value={color} onChange={(e) => onAnnotationToolChange({ color: e.target.value })} className="size-7 cursor-pointer border-0 bg-transparent" /></label>
              <label title="Pen width" className="flex w-10 flex-col items-center gap-0.5 text-[8px] text-muted-foreground"><input aria-label="Pen width" data-testid="input-annotation-width" type="range" min="1" max="12" step="0.5" value={width} onChange={(e) => onAnnotationToolChange({ width: Number(e.target.value) })} className="w-9 accent-[hsl(var(--petrol))]" /><span>{width.toFixed(1)}</span></label>
              {tool === 'pen' && <select aria-label="Pen brush" data-testid="select-pen-brush" value={brush} onChange={(e) => onAnnotationToolChange({ brush: e.target.value as Brush })} className="max-w-12 rounded border border-border bg-card p-1 text-[8px]"><option value="pen">Pen</option><option value="pencil">Pencil</option><option value="marker">Marker</option><option value="fountain">Fountain</option></select>}
              {tool === 'highlight' && <label title="Highlight opacity" className="flex w-10 flex-col items-center gap-0.5 text-[8px] text-muted-foreground"><input aria-label="Highlight opacity" data-testid="input-highlight-opacity" type="range" min="10" max="100" step="5" value={opacity} onChange={(e) => onAnnotationToolChange({ opacity: Number(e.target.value) })} className="w-9 accent-[hsl(var(--petrol))]" /><span>{opacity}%</span></label>}
              {tool === 'text' && <label title="Text size" className="flex w-10 flex-col items-center gap-0.5 text-[8px] text-muted-foreground"><input aria-label="Text size" data-testid="input-text-size" type="range" min="12" max="48" step="2" value={textSize} onChange={(e) => onAnnotationToolChange({ textSize: Number(e.target.value) })} className="w-9 accent-[hsl(var(--petrol))]" /><span>{textSize}px</span></label>}
              {tool === 'eraser' && <select aria-label="Eraser mode" data-testid="select-eraser-mode" value={eraserMode} onChange={(e) => onAnnotationToolChange({ eraserMode: e.target.value as EraserMode })} className="max-w-12 rounded border border-border bg-card p-1 text-[8px]"><option value="object">Object</option><option value="stroke">Stroke</option><option value="area">Area</option></select>}
              <button type="button" data-testid="toggle-smart-shapes" aria-pressed={smartShapeSettings.enabled} onClick={() => onAnnotationToolChange({ smartShapeSettings: { ...smartShapeSettings, enabled: !smartShapeSettings.enabled } })} className={cls('rounded-md border border-border px-1.5 py-1 text-[8px]', smartShapeSettings.enabled ? 'bg-[hsl(var(--gold)/.2)] text-gold-contrast' : 'text-muted-foreground')}>Shape assist</button>
              <span className="mt-auto mb-1 rounded-full border border-border px-1.5 py-0.5 text-[8px] text-muted-foreground" title={getToolLabel(tool)}>{getToolLabel(tool)}</span>
            </aside>}
          </div>
          {compactMode && !overlayMode ? <footer data-testid="whiteboard-save-status" className="flex min-h-7 shrink-0 items-center justify-between gap-2 border-t border-border bg-card/95 px-3 text-[9px] text-muted-foreground">
            <span className="truncate">{t('سبورة محلية · محفوظة على هذا الجهاز', 'Local board · saved on this device')}</span>
            <span className="font-mono-num">{Math.round(scale * 100)}%</span>
          </footer> : <footer className="flex min-h-9 shrink-0 items-center justify-between gap-2 border-t border-border bg-card px-3 text-[9px] text-muted-foreground">
            <span className="truncate">{t('سبورة دون اتصال · التغييرات محفوظة على هذا الجهاز', 'Offline board · changes stay on this device')}</span>
            <div className="flex items-center gap-2"><button type="button" data-testid="button-mobile-swipe-toggle" onClick={() => onProjectUpdate({ swipeToAdd: !project.swipeToAdd })} className="sm:hidden">{project.swipeToAdd ? t('السحب مفعّل', 'Swipe on') : t('السحب متوقف', 'Swipe off')}</button><span className="font-mono-num">{Math.round(scale * 100)}%</span></div>
          </footer>}
        </section>
      </div>
      </div>

      {compactMode && quickSettingsOpen && <section role="dialog" aria-label={t('إعدادات السبورة السريعة', 'Quick whiteboard settings')}
        data-testid="whiteboard-quick-settings"
        className="absolute end-2 bottom-[7.5rem] z-[140] w-[min(23rem,calc(100vw-1rem))] rounded-2xl border border-border bg-card/98 p-3 text-card-foreground shadow-2xl backdrop-blur-md sm:end-4">
        <header className="flex items-center justify-between gap-2 border-b border-border pb-2">
          <div className="flex items-center gap-2"><Settings2 className="size-4 text-[hsl(var(--petrol))]" /><h2 className="text-sm font-semibold">{t('إعدادات الصفحة', 'Page settings')}</h2></div>
          <button type="button" data-testid="button-close-whiteboard-quick-settings" aria-label={t('إغلاق الإعدادات', 'Close settings')} onClick={() => setQuickSettingsOpen(false)}
            className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-secondary"><X className="size-4" /></button>
        </header>
        <fieldset className="mt-3">
          <legend className="text-[11px] font-semibold">{t('لون الخلفية', 'Background')}</legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {[
              { color: '#fffefa', label: t('أبيض', 'White') },
              { color: '#111827', label: t('أسود', 'Black') },
            ].map((option) => <button key={option.color} type="button" data-testid={`button-quick-paper-${option.color.slice(1)}`}
              aria-pressed={safePaperColor.toLowerCase() === option.color}
              onClick={() => onPagePaperColorChange(currentPage.id, option.color)}
              className={cls('flex min-h-10 items-center gap-2 rounded-xl border px-3 text-xs', safePaperColor.toLowerCase() === option.color ? 'border-[hsl(var(--petrol))] bg-[hsl(var(--petrol)/.08)]' : 'border-border hover:bg-secondary')}>
              <span className="size-5 rounded-md border border-slate-400/70" style={{ backgroundColor: option.color }} />
              <span>{option.label}</span>
            </button>)}
          </div>
        </fieldset>
        <fieldset className="mt-3 border-t border-border pt-3">
          <legend className="text-[11px] font-semibold">{t('اتجاه الصفحة', 'Orientation')}</legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {([
              ['portrait', t('رأسي', 'Portrait')],
              ['landscape', t('أفقي', 'Landscape')],
            ] as const).map(([value, label]) => <button key={value} type="button" data-testid={`button-board-orientation-${value}`}
              aria-pressed={orientation === value} onClick={() => onPageOrientationChange(currentPage.id, value)}
              className={cls('min-h-10 rounded-xl border px-3 text-xs', orientation === value ? 'border-[hsl(var(--petrol))] bg-[hsl(var(--petrol)/.08)] text-[hsl(var(--petrol))]' : 'border-border hover:bg-secondary')}>{label}</button>)}
          </div>
          <p className="mt-1.5 text-[10px] leading-relaxed text-muted-foreground">{t('يُعاد تمركز المحتوى وتحجيمه تناسبيًا دون تدوير الكتابة أو حذفها.', 'Content is recentered and scaled proportionally; existing writing is not rotated or removed.')}</p>
        </fieldset>
        <fieldset className="mt-3 border-t border-border pt-3">
          <legend className="text-[11px] font-semibold">{t('طريقة العرض', 'View mode')}</legend>
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {([
              ['fill', t('ملء الشاشة', 'Fill Screen')],
              ['stretch', t('تمديد', 'Stretch')],
              ['fit-page', t('ملاءمة الصفحة', 'Fit Page')],
            ] as const).map(([value, label]) => <button key={value} type="button" data-testid={`button-board-view-${value}`}
              aria-pressed={viewMode === value} onClick={() => onPageViewModeChange(currentPage.id, value)}
              className={cls('min-h-10 rounded-lg border px-2 text-[10px]', viewMode === value ? 'border-[hsl(var(--petrol))] bg-[hsl(var(--petrol)/.08)] text-[hsl(var(--petrol))]' : 'border-border hover:bg-secondary')}>{label}</button>)}
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">{viewMode === 'stretch'
            ? t('التمديد يملأ المساحة وقد يغيّر نسبة أبعاد المحتوى.', 'Stretch fills the viewer and may change the content aspect ratio.')
            : viewMode === 'fill'
              ? t('ملء الشاشة يحافظ على النسبة؛ حرّك الصفحة عند تجاوزها حدود العرض.', 'Fill Screen preserves proportions; scroll or pan when the page overflows.')
              : t('ملاءمة الصفحة تعرضها كاملة وتحافظ على النسبة.', 'Fit Page shows the whole page and preserves proportions.')}</p>
        </fieldset>
        <button type="button" data-testid="button-open-advanced-page-settings" onClick={() => { setQuickSettingsOpen(false); openSettings(); }}
          className="mt-3 flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-border text-xs font-medium hover:bg-secondary">
          <LayoutTemplate className="size-4" />{t('القوالب والتخطيط المتقدم', 'Templates and advanced layout')}
        </button>
      </section>}

      {panel === 'settings' && pageDraft && <ModalFrame title={t('إعدادات الصفحة والقوالب', 'Page settings & templates')} onClose={() => setPanel(null)}
        footer={<div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between"><button type="button" data-testid="button-save-custom-template" onClick={() => {
          const title = customTemplateName.trim() || pageDraft.title || t('قالب درسي', 'My lesson template');
          onTemplateSave({ ...pageDraft, id: `custom-${Date.now()}`, title, category: 'My Templates', userCreated: true });
          setCustomTemplateName('');
        }} className="flex h-10 items-center justify-center gap-2 rounded-lg border border-border px-4 text-xs hover:bg-secondary"><Save className="size-4" />{t('حفظ كقالب', 'Save as template')}</button>
          <div className="flex gap-2"><button type="button" data-testid="button-cancel-page-settings" onClick={() => setPanel(null)} className="h-10 rounded-lg border border-border px-5 text-xs hover:bg-secondary">{t('إلغاء', 'Cancel')}</button><button type="button" data-testid="button-confirm-page-settings" onClick={() => { const template: WhiteboardTemplate = { id: pageDraft.templateId, title: pageDraft.title.trim() || `${t('صفحة', 'Page')} ${pages.length}`, category: 'Page settings', paperColor: pageDraft.paperColor, lineColor: pageDraft.lineColor, spacing: pageDraft.spacing, margin: pageDraft.margin, layout: pageDraft.layout, canvasMode: pageDraft.canvasMode, userCreated: false }; onProjectUpdate({ title: lessonTitle }); onTemplateApply(currentPage.id, template); onPageSourceChange(currentPage.id, pageDraft.sourceDocId === project.sourceDocId ? pageDraft.sourcePage ?? null : null); setPanel(null); }} className="flex h-10 items-center gap-2 rounded-lg bg-primary px-5 text-xs font-semibold text-primary-foreground"><Check className="size-4" />{t('تأكيد التغييرات', 'Confirm changes')}</button></div>
        </div>}>
        <div className="grid min-h-0 lg:grid-cols-[260px_minmax(0,1fr)]">
          <aside className="border-b border-border bg-sidebar p-4 lg:border-b-0 lg:border-e">
            <label className="block text-xs font-semibold">{t('عنوان الدرس', 'Lesson title')}<input data-testid="input-lesson-title" value={lessonTitle} onChange={(e) => setLessonTitle(e.target.value)} className="mt-2 h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring" /></label>
            <div className="mt-5 flex items-center justify-between"><h3 className="text-xs font-semibold">{t('معاينة القالب', 'Template preview')}</h3><span className="text-[10px] text-muted-foreground">{pageDraft.canvasMode === 'infinite' ? t('مساحة لا نهائية', 'Infinite') : t('قياسي', 'Standard')}</span></div>
            <div className="mt-2 rounded-xl border border-border bg-background p-3"><TemplatePreview template={{ ...pageDraft, category: 'Preview', userCreated: false }} /><p className="mt-2 text-xs font-medium">{pageDraft.title}</p><p className="mt-1 text-[10px] text-muted-foreground">{pageDraft.layout.replaceAll('-', ' ')} · {pageDraft.spacing}px spacing</p></div>
            <div className="mt-4 flex gap-2"><button type="button" data-testid="button-mode-standard" aria-pressed={pageDraft.canvasMode === 'standard'} onClick={() => patchPageDraft('canvasMode', 'standard')} className={cls('flex-1 rounded-lg border px-2 py-2 text-[10px]', pageDraft.canvasMode === 'standard' ? 'border-primary bg-[hsl(var(--petrol)/.12)] text-[hsl(var(--petrol))]' : 'border-border hover:bg-secondary')}>{t('ملاحظات قياسية', 'Standard Note')}</button><button type="button" data-testid="button-mode-infinite" aria-pressed={pageDraft.canvasMode === 'infinite'} onClick={() => patchPageDraft('canvasMode', 'infinite')} className={cls('flex-1 rounded-lg border px-2 py-2 text-[10px]', pageDraft.canvasMode === 'infinite' ? 'border-primary bg-[hsl(var(--petrol)/.12)] text-[hsl(var(--petrol))]' : 'border-border hover:bg-secondary')}>{t('مساحة لا نهائية', 'Infinite Canvas')}</button></div>
            <label className="mt-4 flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-xs"><input data-testid="toggle-swipe-add-page" type="checkbox" checked={project.swipeToAdd} onChange={(e) => onProjectUpdate({ swipeToAdd: e.target.checked })} className="accent-[hsl(var(--petrol))]" />{t('السحب لأعلى يضيف صفحة', 'Swipe up to add page')}</label>
          </aside>
          <div className="min-w-0 p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><h3 className="font-display text-lg font-semibold">{t('اختر تخطيط الصفحة', 'Choose a starting surface')}</h3><p className="mt-1 text-xs text-muted-foreground">{t('السبورة مستقلة عن عارض PDF.', 'The board stays separate from the PDF reader.')}</p></div>
              <div className="flex rounded-lg border border-border bg-secondary p-1"><button type="button" data-testid="tab-template-library" onClick={() => setTemplateTab('library')} className={cls('rounded-md px-3 py-1.5 text-[10px]', templateTab === 'library' && 'bg-card shadow-sm')}>{t('مكتبة القوالب', 'Template Library')}</button><button type="button" data-testid="tab-my-templates" onClick={() => setTemplateTab('mine')} className={cls('rounded-md px-3 py-1.5 text-[10px]', templateTab === 'mine' && 'bg-card shadow-sm')}>{t('قوالبي', 'My Templates')}</button></div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
              {(templateTab === 'library' ? templateList.filter((t) => !t.userCreated) : myTemplates).map((template) =>
                <button key={template.id} type="button" data-testid={`button-template-${template.id}`} onClick={() => applyTemplateToDraft(template)} className={cls('rounded-xl border p-2 text-start transition-colors hover:border-[hsl(var(--petrol)/.5)] hover:bg-[hsl(var(--petrol)/.04)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', pageDraft.layout === template.layout && 'border-[hsl(var(--petrol)/.6)] bg-[hsl(var(--petrol)/.06)]')}>
                  <TemplatePreview template={template} /><span className="mt-2 block text-[11px] font-medium">{template.title}</span><span className="mt-0.5 block text-[9px] text-muted-foreground">{template.category}</span>
                </button>)}
              {templateTab === 'mine' && !myTemplates.length && <div className="col-span-full rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">No saved templates yet. Configure this page and save it for your next lesson.</div>}
            </div>
            <section className="mt-6 border-t border-border pt-5">
              <div className="flex items-center gap-2"><span className="grid size-7 place-items-center rounded-lg bg-secondary"><Settings2 className="size-3.5" /></span><div><h3 className="text-sm font-semibold">{t('الورق والتخطيط', 'Paper & layout')}</h3><p className="text-[10px] text-muted-foreground">{t('خصص الصفحة قبل الشرح.', 'Fine tune the page before teaching.')}</p></div></div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="text-xs font-medium">{t('عنوان الصفحة أو الغلاف', 'Page / cover title')}<input data-testid="input-page-title" value={pageDraft.title} onChange={(e) => patchPageDraft('title', e.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-input bg-background px-3 outline-none focus:ring-2 focus:ring-ring" /></label>
                <label className="text-xs font-medium">{t('نوع الصفحة', 'Page role')}<select data-testid="select-page-role" value={pageDraft.layout === 'cover' ? 'cover' : 'page'} onChange={(e) => { if (e.target.value === 'cover') applyTemplateToDraft(BUILT_IN_TEMPLATES.find((t) => t.id === 'cover')!); else if (pageDraft.layout === 'cover') applyTemplateToDraft(BUILT_IN_TEMPLATES.find((t) => t.id === 'blank')!); }} className="mt-1.5 h-10 w-full rounded-lg border border-input bg-background px-3"><option value="page">{t('صفحة شرح', 'Lesson page')}</option><option value="cover">{t('غلاف مستند', 'Document cover')}</option></select></label>
                <label className="text-xs font-medium">{t('تخطيط الورقة', 'Paper layout')}<select data-testid="select-paper-layout" value={pageDraft.layout} onChange={(e) => patchPageDraft('layout', e.target.value as WhiteboardLayout)} className="mt-1.5 h-10 w-full rounded-lg border border-input bg-background px-3 outline-none focus:ring-2 focus:ring-ring">{BUILT_IN_TEMPLATES.map((t) => <option key={t.id} value={t.layout}>{t.title}</option>)}</select></label>
                <fieldset><legend className="text-xs font-medium">{t('لون الورق', 'Paper color')}</legend><div className="mt-2 flex flex-wrap items-center gap-2">{SWATCHES.map((swatch) => <button key={swatch} type="button" data-testid={`button-paper-color-${swatch.slice(1)}`} aria-label={`${t('الورق', 'Paper')} ${swatch}`} onClick={() => { patchPageDraft('paperColor', swatch); if (isDarkColor(swatch)) patchPageDraft('lineColor', '#718096'); }} className={cls('size-8 rounded-full border border-slate-400/50', pageDraft.paperColor === swatch && 'ring-2 ring-[hsl(var(--petrol))] ring-offset-2')} style={{ background: swatch }} />)}<label title={t('لون ورق مخصص', 'Custom paper color')} className="grid size-8 cursor-pointer place-items-center overflow-hidden rounded-full border border-border text-sm">+<input aria-label={t('لون ورق مخصص', 'Custom paper color')} data-testid="input-custom-paper-color" type="color" value={pageDraft.paperColor} onChange={(e) => { patchPageDraft('paperColor', e.target.value); if (isDarkColor(e.target.value)) patchPageDraft('lineColor', '#718096'); }} className="absolute size-px opacity-0" /></label></div></fieldset>
                <fieldset><legend className="text-xs font-medium">{t('لون الخطوط', 'Line color')}</legend><div className="mt-2 flex flex-wrap items-center gap-2">{INK_SWATCHES.map((swatch) => <button key={swatch} type="button" data-testid={`button-line-color-${swatch.slice(1)}`} aria-label={`${t('الخطوط', 'Lines')} ${swatch}`} onClick={() => patchPageDraft('lineColor', swatch)} className={cls('size-8 rounded-full border border-slate-400/50', pageDraft.lineColor === swatch && 'ring-2 ring-[hsl(var(--petrol))] ring-offset-2')} style={{ background: swatch }} />)}<label title={t('لون خطوط مخصص', 'Custom line color')} className="grid size-8 cursor-pointer place-items-center overflow-hidden rounded-full border border-border text-sm">+<input aria-label={t('لون خطوط مخصص', 'Custom line color')} data-testid="input-custom-line-color" type="color" value={pageDraft.lineColor} onChange={(e) => patchPageDraft('lineColor', e.target.value)} className="absolute size-px opacity-0" /></label></div></fieldset>
                <label className="rounded-lg border border-border p-3 text-xs">{t('تباعد السطور', 'Line spacing')} <span className="float-left font-mono-num text-[hsl(var(--petrol))]">{pageDraft.spacing}px</span><input data-testid="input-line-spacing" type="range" min="12" max="56" value={pageDraft.spacing} onChange={(e) => patchPageDraft('spacing', Number(e.target.value))} className="mt-3 w-full accent-[hsl(var(--petrol))]" /></label>
                <label className="rounded-lg border border-border p-3 text-xs">{t('هامش الصفحة', 'Page margin')} <span className="float-left font-mono-num text-[hsl(var(--petrol))]">{pageDraft.margin}px</span><input data-testid="input-page-margin" type="range" min="0" max="120" value={pageDraft.margin} onChange={(e) => patchPageDraft('margin', Number(e.target.value))} className="mt-3 w-full accent-[hsl(var(--petrol))]" /></label>
              </div>
              <label className="mt-4 block max-w-sm text-xs font-medium">{t('اسم القالب', 'Name this template')}<input data-testid="input-custom-template-name" value={customTemplateName} onChange={(e) => setCustomTemplateName(e.target.value)} placeholder={t('مثال: مراجعة الأحياء', 'e.g. Biology revision')} className="mt-1.5 h-10 w-full rounded-lg border border-input bg-background px-3 outline-none focus:ring-2 focus:ring-ring" /></label>
              {project.sourceDocId && <label className="mt-4 block max-w-sm text-xs font-medium">{t('رقم صفحة ملف المصدر', 'Source document page number')}<input data-testid="input-source-pdf-page" type="number" min="1" value={pageDraft.sourceDocId === project.sourceDocId ? pageDraft.sourcePage ?? '' : ''} onChange={(e) => {
                const pageNumber = Number(e.target.value);
                patchPageDraft('sourceDocId', Number.isSafeInteger(pageNumber) && pageNumber > 0 ? project.sourceDocId ?? undefined : undefined);
                patchPageDraft('sourcePage', Number.isSafeInteger(pageNumber) && pageNumber > 0 ? pageNumber : undefined);
              }} placeholder={t('اتركه فارغًا لعدم الربط', 'Leave blank to unlink')} className="mt-1.5 h-10 w-full rounded-lg border border-input bg-background px-3 outline-none focus:ring-2 focus:ring-ring" />{t('يمكن فتح صفحة المصدر من زر المرجع في الشريط.', 'Open the referenced source from the page toolbar.')}</label>}
            </section>
          </div>
        </div>
      </ModalFrame>}

      {panel === 'export' && <ModalFrame title={t('تصدير السبورة', 'Export lesson board')} onClose={() => setPanel(null)}
        footer={<div className="flex items-center justify-between gap-3"><p className="text-[10px] text-muted-foreground">{format === 'pdf' ? t('PDF بصور صفحات عالية الوضوح، ويُنشأ محليًا.', 'PDF pages are rasterized and prepared locally.') : t('تُحفظ صور الصفحات المنفصلة داخل ملف ZIP.', 'Separate page images are delivered in a ZIP file.')}</p><button type="button" data-testid="button-confirm-export" disabled={exportScope === 'selected' && exportPageIds.length === 0} onClick={() => { onExport({ pageIds: exportScope === 'all' ? pages.map((p) => p.id) : exportPageIds, scope: exportScope, format, quality, lessonTitle: project.title, teacherName, pageNumbers, includeSourceReferences: sourceRefs }); setPanel(null); }} className="flex h-10 items-center gap-2 rounded-lg bg-primary px-5 text-xs font-semibold text-primary-foreground disabled:opacity-40"><Download className="size-4" />{t('تجهيز التصدير', 'Prepare export')}</button></div>}>
        <div className="grid gap-6 p-4 sm:p-6 lg:grid-cols-[1.2fr_.8fr]">
          <div>
            <h3 className="font-display text-lg font-semibold">{t('اختيار الصفحات', 'Choose pages')}</h3>
            <div className="mt-3 flex gap-2"><button type="button" data-testid="button-export-all-pages" onClick={() => setExportScope('all')} className={cls('rounded-lg border px-4 py-2 text-xs', exportScope === 'all' ? 'border-primary bg-[hsl(var(--petrol)/.1)] text-[hsl(var(--petrol))]' : 'border-border')}>{t('كل الصفحات', 'All pages')}</button><button type="button" data-testid="button-export-selected-pages" onClick={() => setExportScope('selected')} className={cls('rounded-lg border px-4 py-2 text-xs', exportScope === 'selected' ? 'border-primary bg-[hsl(var(--petrol)/.1)] text-[hsl(var(--petrol))]' : 'border-border')}>{t('صفحات محددة', 'Selected pages')}</button></div>
            <div className="mt-3 grid max-h-56 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">{pages.map((page, index) => <label key={page.id} className={cls('flex cursor-pointer items-center gap-2 rounded-lg border p-2', exportScope === 'selected' && exportPageIds.includes(page.id) ? 'border-[hsl(var(--petrol)/.5)] bg-[hsl(var(--petrol)/.06)]' : 'border-border', exportScope === 'all' && 'opacity-60')}>
              <input type="checkbox" data-testid={`checkbox-export-page-${page.id}`} disabled={exportScope === 'all'} checked={exportScope === 'all' || exportPageIds.includes(page.id)} onChange={(e) => updateExportSelection(page.id, e.target.checked)} className="accent-[hsl(var(--petrol))]" />
              <span className="min-w-0"><span className="block truncate text-[10px] font-medium">{String(index + 1).padStart(2, '0')} · {page.title}</span><span className="block text-[9px] text-muted-foreground">{page.layout.replaceAll('-', ' ')}</span></span>
            </label>)}</div>
          </div>
          <div className="space-y-4">
            <div><h3 className="font-display text-lg font-semibold">{t('صيغة وجودة الملف', 'File and finish')}</h3><div className="mt-3 grid grid-cols-3 gap-2">{(['pdf', 'png', 'jpg'] as const).map((item) => <button key={item} type="button" data-testid={`button-export-format-${item}`} onClick={() => setFormat(item)} className={cls('flex h-12 items-center justify-center gap-2 rounded-lg border text-xs uppercase', format === item ? 'border-primary bg-[hsl(var(--petrol)/.1)] text-[hsl(var(--petrol))]' : 'border-border')}><FileImage className="size-4" />{item}</button>)}</div></div>
            <label className="block text-xs font-medium">{t('الجودة والدقة', 'Quality / resolution')}<select data-testid="select-export-quality" value={quality} onChange={(e) => setQuality(e.target.value as WhiteboardExportOptions['quality'])} className="mt-1.5 h-10 w-full rounded-lg border border-input bg-background px-3"><option value="standard">{t('قياسي · للشاشة', 'Standard · screen')}</option><option value="high">{t('عالية · للمذكرات', 'High · classroom handout')}</option><option value="print">{t('طباعة · 300 نقطة/بوصة', 'Print · 300 dpi')}</option></select></label>
            <label className="block text-xs font-medium">{t('اسم المدرس', 'Teacher name')} <span className="font-normal text-muted-foreground">({t('اختياري', 'optional')})</span><input data-testid="input-export-teacher-name" value={teacherName} onChange={(e) => setTeacherName(e.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-input bg-background px-3" /></label>
            <div className="grid grid-cols-2 gap-2"><label className="flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-[10px]"><input data-testid="toggle-export-page-numbers" type="checkbox" checked={pageNumbers} onChange={(e) => setPageNumbers(e.target.checked)} className="accent-[hsl(var(--petrol))]" />{t('أرقام الصفحات', 'Page numbers')}</label><label className="flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-[10px]"><input data-testid="toggle-export-source-references" type="checkbox" checked={sourceRefs} onChange={(e) => setSourceRefs(e.target.checked)} className="accent-[hsl(var(--petrol))]" />{t('مراجع صفحات المصدر', 'Source document references')}</label></div>
          </div>
        </div>
      </ModalFrame>}
      {confirmDeletePage && <ModalFrame title={t('حذف هذه الصفحة؟', 'Delete this page?')} onClose={() => setConfirmDeletePage(false)} footer={<div className="flex justify-end gap-2"><button type="button" data-testid="button-cancel-delete-page" onClick={() => setConfirmDeletePage(false)} className="h-10 rounded-lg border border-border px-4 text-xs hover:bg-secondary">{t('الاحتفاظ بها', 'Keep page')}</button><button type="button" data-testid="button-confirm-delete-page" onClick={() => { onPageDelete(currentPage.id); setConfirmDeletePage(false); }} className="h-10 rounded-lg bg-destructive px-4 text-xs font-semibold text-destructive-foreground">{t('حذف الصفحة', 'Delete page')}</button></div>}>
        <div className="p-6 text-sm"><p className="font-medium">{currentPage.title}</p><p className="mt-2 text-xs leading-relaxed text-muted-foreground">{t('سيتم حذف الصفحة من هذه السبورة فقط. الصفحات الأخرى وملف المصدر لن يتغيرا.', 'This removes the page from this board. Other pages and the source document remain unchanged.')}</p></div>
      </ModalFrame>}
    </main>
  );
}

function PaperLayout({ page, pageWidth, pageHeight, scaleX, scaleY }: { page: WhiteboardPage; pageWidth: number; pageHeight: number; scaleX: number; scaleY: number }) {
  const { t } = useSettings();
  const line = page.lineColor;
  const spacingX = Math.max(12, page.spacing * scaleX);
  const spacingY = Math.max(12, page.spacing * scaleY);
  const margin = page.margin * scaleX;
  const base = { position: 'absolute' as const, inset: 0, pointerEvents: 'none' as const };
  const lineBg = page.layout === 'line' || ['cornell', 'science-explanation', 'comparison-interview'].includes(page.layout)
    ? `repeating-linear-gradient(to bottom,transparent 0,transparent ${spacingY - 1}px,${line} ${spacingY - 1}px,${line} ${spacingY}px)` : undefined;
  const gridBg = page.layout === 'grid' ? `linear-gradient(${line} 1px,transparent 1px),linear-gradient(90deg,${line} 1px,transparent 1px)` : undefined;
  const dotBg = page.layout === 'dotted' ? `radial-gradient(${line} .75px,transparent .9px)` : undefined;
  const commonStyle = { ...base, backgroundImage: lineBg ?? gridBg ?? dotBg, backgroundSize: page.layout === 'grid' || page.layout === 'dotted' ? `${spacingX}px ${spacingY}px` : undefined };
  return <>
    <div data-testid="whiteboard-paper-rules" style={commonStyle} />
    {page.layout === 'cover' && <div className="pointer-events-none absolute inset-x-[10%] top-[18%] border-y py-7 text-center" style={{ borderColor: `${line}bb`, color: '#243b47' }}><span className="block text-[10px] uppercase tracking-[.22em] opacity-60">{t('ملاحظات الدرس', 'LESSON NOTES')}</span><span className="mt-3 block font-display text-2xl font-semibold">{page.title}</span><span className="mt-2 block text-xs opacity-60">Abu El Wafa Studio</span></div>}
    {page.layout !== 'blank' && page.layout !== 'cover' && <div className="absolute inset-y-0 border-l" style={{ left: margin, borderColor: `${line}bb` }} />}
    {page.layout === 'two-column' && <div className="absolute inset-y-0 border-l" style={{ left: pageWidth * scaleX / 2, borderColor: line }} />}
    {page.layout === 'cornell' && <><div className="absolute inset-y-0 border-l" style={{ left: margin + pageWidth * scaleX * .28, borderColor: line }} /><div className="absolute inset-x-0 border-t" style={{ top: pageHeight * scaleY * .78, borderColor: line }} /></>}
    {page.layout === 'science-explanation' && <><div className="absolute inset-x-0 border-t" style={{ top: pageHeight * scaleY * .31, borderColor: line }} /><div className="absolute inset-x-0 border-t" style={{ top: pageHeight * scaleY * .66, borderColor: line }} /></>}
    {page.layout === 'comparison-interview' && <><div className="absolute inset-x-0 border-t" style={{ top: pageHeight * scaleY * .22, borderColor: line }} /><div className="absolute inset-x-0 border-t" style={{ top: pageHeight * scaleY * .55, borderColor: line }} /></>}
  </>;
}

export default IndependentWhiteboard;
