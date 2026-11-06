import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useParams } from 'wouter';
import { Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { IndependentWhiteboard, type WhiteboardExportOptions, type WhiteboardToolChanges } from '@/components/independent-whiteboard';
import { type AnnObj, type Brush, type EraserMode, type Tool } from '@/lib/annotations';
import {
  deleteWhiteboardAsset,
  deleteWhiteboardPageData,
  getDoc,
  getWhiteboardAnnotations,
  getWhiteboardAsset,
  getWhiteboardPages,
  getWhiteboardProject,
  saveWhiteboardAnnotations,
  saveWhiteboardAsset,
  saveWhiteboardPage,
  updateDoc,
  uid,
  type DocMeta,
} from '@/lib/db';
import {
  createWhiteboardPage,
  type BoardImage,
  type WhiteboardPage,
  type WhiteboardOrientation,
  type WhiteboardProject,
  type WhiteboardTemplate,
  type WhiteboardViewMode,
  type SolutionCover,
  type BoardExamCard,
} from '@/lib/whiteboard-model';
import { DEFAULT_PEN_SETTINGS, type PenSettings, type PressureCapability } from '@/lib/pen-settings';
import { DEFAULT_SMART_SHAPE_SETTINGS, type SmartShapeSettings } from '@/lib/smart-shape-settings';
import { exportEditableWhiteboard, exportWhiteboard, importEditableWhiteboard } from '@/lib/whiteboard-export';
import { saveWhiteboardSnapshot } from '@/lib/whiteboard-storage';
import { L, readJSON, useSettings, writeJSON } from '@/lib/settings';
import { normalizeExamCard } from '@/lib/teaching-tools.mjs';
import { useToast } from '@/hooks/use-toast';

interface ToolPreferences {
  tool: Tool;
  eraserMode: EraserMode;
  brush: Brush;
  color: string;
  width: number;
  opacity: number;
  textSize: number;
}

const DEFAULT_TOOLS: ToolPreferences = {
  tool: 'pen',
  eraserMode: 'object',
  brush: 'pen',
  color: '#1e293b',
  width: 2.5,
  opacity: 55,
  textSize: 24,
};

export default function WhiteboardRoute() {
  const { id = '' } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const { t } = useSettings();
  const [overlayMode] = useState(() => new URLSearchParams(window.location.search).get('overlay') === '1');
  const compactMode = true;
  const { toast } = useToast();
  const [project, setProject] = useState<WhiteboardProject | null>(null);
  const [pages, setPages] = useState<WhiteboardPage[]>([]);
  const [doc, setDoc] = useState<DocMeta | null>(null);
  const [annotations, setAnnotations] = useState<AnnObj[]>([]);
  const [annotationsLoading, setAnnotationsLoading] = useState(true);
  const [annotationHistory, setAnnotationHistory] = useState<Record<string, { undo: AnnObj[][]; redo: AnnObj[][] }>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [images, setImages] = useState<Record<string, string>>({});
  const [pressureCapability, setPressureCapability] = useState<PressureCapability>('undetected');
  const [penSettings] = useState<PenSettings>(() => readJSON('aew:pen-settings', DEFAULT_PEN_SETTINGS));
  const [smartShapeSettings] = useState<SmartShapeSettings>(() => readJSON('aew:smart-shapes', DEFAULT_SMART_SHAPE_SETTINGS));
  const [toolSettings, setToolSettings] = useState<ToolPreferences>(() => readJSON(`aew:whiteboard-tools:${id}`, DEFAULT_TOOLS));
  const projectRef = useRef<WhiteboardProject | null>(null);
  const pagesRef = useRef<WhiteboardPage[]>([]);
  const currentPageRef = useRef<string>('');
  const annotationsRef = useRef<AnnObj[]>([]);
  const annotationHistoryRef = useRef<Record<string, { undo: AnnObj[][]; redo: AnnObj[][] }>>({});
  const imageUndoRef = useRef<Array<{ pageId: string; images: BoardImage[] }>>([]);
  const imageRedoRef = useRef<Array<{ pageId: string; images: BoardImage[] }>>([]);
  const [imageHistoryTick, setImageHistoryTick] = useState(0);
  const [examEditorOpen, setExamEditorOpen] = useState(false);
  const [examQuestionDraft, setExamQuestionDraft] = useState('');
  const [examChoicesDraft, setExamChoicesDraft] = useState(['', '', '', '']);
  const [examCorrectDraft, setExamCorrectDraft] = useState<number | null>(null);
  const saveTimer = useRef<number | null>(null);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const annotationQueue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => { projectRef.current = project; }, [project]);
  useEffect(() => { pagesRef.current = pages; }, [pages]);
  useEffect(() => { annotationsRef.current = annotations; }, [annotations]);
  useEffect(() => { if (doc?.whiteboard) localStorage.setItem('aew:last-document', doc.id); }, [doc]);
  useEffect(() => { writeJSON(`aew:whiteboard-tools:${id}`, toolSettings); }, [id, toolSettings]);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    Promise.all([getWhiteboardProject(id), getWhiteboardPages(id), getDoc(id)]).then(async ([savedProject, allPages, savedDoc]) => {
      if (!alive) return;
      if (!savedProject || !savedDoc?.whiteboard) throw new Error('لوحة الشرح غير موجودة في التخزين المحلي');
      const byId = new Map(allPages.map((page) => [page.id, page]));
      const orderedPages = savedProject.pageIds.map((pageId) => byId.get(pageId)).filter((page): page is WhiteboardPage => Boolean(page));
      if (!orderedPages.length) throw new Error('لوحة الشرح لا تحتوي على صفحات صالحة');
      const validProject = orderedPages.some((page) => page.id === savedProject.activePageId)
        ? savedProject
        : { ...savedProject, activePageId: orderedPages[0].id, pageIds: orderedPages.map((page) => page.id) };
      setProject(validProject);
      setPages(orderedPages);
      setDoc(savedDoc);
      currentPageRef.current = validProject.activePageId;
      const pendingUndoImageId = new URLSearchParams(window.location.search).get('undo-image');
      const activeBoardPage = orderedPages.find((page) => page.id === validProject.activePageId);
      const justAddedImage = activeBoardPage?.images?.find((image) => image.id === pendingUndoImageId);
      if (justAddedImage && activeBoardPage) {
        imageUndoRef.current = [{ pageId: activeBoardPage.id, images: activeBoardPage.images.filter((image) => image.id !== justAddedImage.id) }];
        imageRedoRef.current = [];
        setImageHistoryTick((tick) => tick + 1);
        window.history.replaceState(window.history.state, '', window.location.pathname);
      }
      const storedAnnotations = await getWhiteboardAnnotations(id, validProject.activePageId);
      if (alive) { annotationsRef.current = storedAnnotations; setAnnotations(storedAnnotations); }
    }).catch((reason: unknown) => {
      if (alive) setError(reason instanceof Error ? reason.message : 'تعذر فتح لوحة الشرح');
    }).finally(() => { if (alive) { setAnnotationsLoading(false); setLoading(false); } });
    return () => { alive = false; };
  }, [id]);

  useEffect(() => {
    if (overlayMode && project && window.parent !== window) {
      window.parent.postMessage({ type: 'aew:whiteboard-ready', projectId: project.id }, window.location.origin);
    }
  }, [overlayMode, project?.id]);

  const currentPage = useMemo(() => pages.find((page) => page.id === project?.activePageId) ?? pages[0], [pages, project?.activePageId]);

  const persist = useCallback((nextProject: WhiteboardProject, nextPages: WhiteboardPage[]) => {
    saveQueue.current = saveQueue.current
      .catch(() => undefined)
      .then(() => saveWhiteboardSnapshot(nextProject, nextPages))
      .catch((reason: unknown) => {
        toast({ title: t('تعذر حفظ السبورة', 'Could not save the board'), description: reason instanceof Error ? reason.message : undefined });
      });
  }, [t, toast]);

  const queuePersist = useCallback((nextProject: WhiteboardProject, nextPages: WhiteboardPage[], immediate = false) => {
    projectRef.current = nextProject;
    pagesRef.current = nextPages;
    setProject(nextProject);
    setPages(nextPages);
    if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
    if (immediate) {
      saveTimer.current = null;
      persist(nextProject, nextPages);
    } else {
      saveTimer.current = window.setTimeout(() => {
        saveTimer.current = null;
        persist(projectRef.current ?? nextProject, pagesRef.current);
      }, 180);
    }
  }, [persist]);

  useEffect(() => {
    const onPageHide = () => {
      if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
      const activeProject = projectRef.current;
      if (activeProject) persist(activeProject, pagesRef.current);
    };
    window.addEventListener('pagehide', onPageHide);
    return () => window.removeEventListener('pagehide', onPageHide);
  }, [persist]);

  useEffect(() => {
    if (!project || !pages.length) return;
    for (const url of Object.values(images)) URL.revokeObjectURL(url);
    let alive = true;
    const urls: Record<string, string> = {};
    Promise.all(pages.find((page) => page.id === project.activePageId)?.images.map(async (image) => {
      const blob = await getWhiteboardAsset(project.id, image.assetId);
      if (alive && blob) urls[image.assetId] = URL.createObjectURL(blob);
    }) ?? []).then(() => {
      if (alive) setImages(urls);
      else Object.values(urls).forEach(URL.revokeObjectURL);
    });
    return () => { alive = false; Object.values(urls).forEach(URL.revokeObjectURL); };
    // Only active-page image URLs are loaded to keep memory bounded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project?.id, project?.activePageId, pages]);

  const updateProject = useCallback((changes: Partial<WhiteboardProject>) => {
    const previous = projectRef.current;
    if (!previous) return;
    const next = { ...previous, ...changes, updatedAt: Date.now() };
    queuePersist(next, pagesRef.current);
  }, [queuePersist]);

  const selectPage = useCallback(async (pageId: string) => {
    const previous = projectRef.current;
    if (!previous || !previous.pageIds.includes(pageId)) return;
    currentPageRef.current = pageId;
    setAnnotationsLoading(true);
    annotationsRef.current = [];
    setAnnotations([]);
    setSelectedIds([]);
    const next = { ...previous, activePageId: pageId, updatedAt: Date.now() };
    queuePersist(next, pagesRef.current, true);
    try {
      const objects = await getWhiteboardAnnotations(id, pageId);
      if (currentPageRef.current === pageId) { annotationsRef.current = objects; setAnnotations(objects); }
    } catch (reason) {
      toast({ title: t('تعذر تحميل تعليقات الصفحة', 'Could not load this page’s annotations') });
    } finally {
      if (currentPageRef.current === pageId) setAnnotationsLoading(false);
    }
  }, [id, queuePersist, t, toast]);

  const addPage = useCallback((template?: WhiteboardTemplate) => {
    const activeProject = projectRef.current;
    if (!activeProject) return;
    const page = createWhiteboardPage(activeProject.id, template);
    const nextPages = [...pagesRef.current, page];
    const nextProject = { ...activeProject, pageIds: [...activeProject.pageIds, page.id], activePageId: page.id, updatedAt: Date.now() };
    currentPageRef.current = page.id;
    annotationsRef.current = [];
    setAnnotations([]);
    setAnnotationsLoading(false);
    setSelectedIds([]);
    queuePersist(nextProject, nextPages, true);
  }, [queuePersist]);

  const duplicatePage = useCallback((pageId: string) => {
    const activeProject = projectRef.current;
    const source = pagesRef.current.find((page) => page.id === pageId);
    if (!activeProject || !source) return;
    const duplicateId = uid();
    const duplicate: WhiteboardPage = { ...source, id: duplicateId, title: `${source.title} — ${t('نسخة', 'copy')}`, images: (source.images ?? []).map((image) => ({ ...image, id: uid() })) };
    const pageIndex = activeProject.pageIds.indexOf(pageId);
    const nextPageIds = [...activeProject.pageIds];
    nextPageIds.splice(pageIndex + 1, 0, duplicate.id);
    const nextPages = [...pagesRef.current];
    nextPages.splice(pageIndex + 1, 0, duplicate);
    const nextProject = { ...activeProject, pageIds: nextPageIds, activePageId: duplicate.id, updatedAt: Date.now() };
    currentPageRef.current = duplicate.id;
    setAnnotationsLoading(true);
    setSelectedIds([]);
    getWhiteboardAnnotations(activeProject.id, pageId).then((objects) => {
      const copied = objects.map((object) => ({ ...object, id: uid() })) as AnnObj[];
      annotationsRef.current = copied;
      setAnnotations(copied);
      annotationQueue.current = annotationQueue.current.then(() => saveWhiteboardAnnotations(activeProject.id, duplicate.id, copied));
    }).catch(() => { annotationsRef.current = []; setAnnotations([]); }).finally(() => setAnnotationsLoading(false));
    queuePersist(nextProject, nextPages, true);
  }, [queuePersist, t]);

  const deletePage = useCallback((pageId: string) => {
    const activeProject = projectRef.current;
    if (!activeProject || activeProject.pageIds.length <= 1) {
      toast({ title: t('يجب أن تحتوي السبورة على صفحة واحدة على الأقل', 'A board must keep at least one page') });
      return;
    }
    const index = activeProject.pageIds.indexOf(pageId);
    const nextPageIds = activeProject.pageIds.filter((id) => id !== pageId);
    const nextPages = pagesRef.current.filter((page) => page.id !== pageId);
    const activePageId = activeProject.activePageId === pageId ? nextPageIds[Math.max(0, index - 1)] : activeProject.activePageId;
    const removed = pagesRef.current.find((page) => page.id === pageId);
    const nextProject = { ...activeProject, pageIds: nextPageIds, activePageId, updatedAt: Date.now() };
    queuePersist(nextProject, nextPages, true);
    void deleteWhiteboardPageData(activeProject.id, pageId);
    if (activeProject.activePageId === pageId) {
      currentPageRef.current = activePageId;
      setAnnotationsLoading(true);
      getWhiteboardAnnotations(activeProject.id, activePageId).then(setAnnotations).finally(() => setAnnotationsLoading(false));
    }
    const stillUsedAssets = new Set(nextPages.flatMap((page) => (page.images ?? []).map((image) => image.assetId)));
    for (const image of removed?.images ?? []) if (!stillUsedAssets.has(image.assetId)) void deleteWhiteboardAsset(activeProject.id, image.assetId);
  }, [queuePersist, t, toast]);

  const reorderPage = useCallback((pageId: string, direction: 'up' | 'down') => {
    const activeProject = projectRef.current;
    if (!activeProject) return;
    const from = activeProject.pageIds.indexOf(pageId);
    const to = from + (direction === 'up' ? -1 : 1);
    if (from < 0 || to < 0 || to >= activeProject.pageIds.length) return;
    const nextIds = [...activeProject.pageIds];
    [nextIds[from], nextIds[to]] = [nextIds[to], nextIds[from]];
    const byId = new Map(pagesRef.current.map((page) => [page.id, page]));
    queuePersist({ ...activeProject, pageIds: nextIds, updatedAt: Date.now() }, nextIds.map((id) => byId.get(id)!).filter(Boolean), true);
  }, [queuePersist]);

  const applyTemplate = useCallback((pageId: string, template: WhiteboardTemplate) => {
    const activeProject = projectRef.current;
    if (!activeProject) return;
    const nextPages = pagesRef.current.map((page) => page.id !== pageId ? page : {
      ...page,
      title: page.title,
      templateId: template.id,
      pattern: template.pattern ?? (template.layout === 'line' || template.layout === 'cornell' ? 'lined' : template.layout === 'grid' ? 'grid' : template.layout === 'dotted' ? 'dotted' : 'blank'),
      paperColor: template.paperColor,
      lineColor: template.lineColor,
      spacing: template.spacing,
      margin: template.margin,
      layout: template.layout,
      canvasMode: template.canvasMode,
      width: template.canvasMode === 'infinite' ? 2400 : 612,
      height: template.canvasMode === 'infinite' ? 1600 : 792,
    });
    queuePersist({ ...activeProject, canvasMode: template.canvasMode, updatedAt: Date.now() }, nextPages, true);
  }, [queuePersist]);

  const updatePagePaperColor = useCallback((pageId: string, paperColor: string) => {
    const activeProject = projectRef.current;
    if (!activeProject) return;
    const lineColor = paperColor.toLowerCase() === '#111827' ? '#718096' : '#d8e2e6';
    const nextPages = pagesRef.current.map((page) => page.id === pageId ? { ...page, paperColor, lineColor } : page);
    queuePersist({ ...activeProject, updatedAt: Date.now() }, nextPages, true);
  }, [queuePersist]);

  const updatePageOrientation = useCallback((pageId: string, orientation: WhiteboardOrientation) => {
    const activeProject = projectRef.current;
    if (!activeProject) return;
    const nextPages = pagesRef.current.map((page) => page.id === pageId ? { ...page, orientation } : page);
    queuePersist({ ...activeProject, updatedAt: Date.now() }, nextPages, true);
  }, [queuePersist]);

  const updatePageViewMode = useCallback((pageId: string, viewMode: WhiteboardViewMode) => {
    const activeProject = projectRef.current;
    if (!activeProject) return;
    const nextPages = pagesRef.current.map((page) => page.id === pageId ? { ...page, viewMode } : page);
    queuePersist({ ...activeProject, updatedAt: Date.now() }, nextPages, true);
  }, [queuePersist]);

  const updatePageSourceReference = useCallback((pageId: string, sourcePage: number | null) => {
    const activeProject = projectRef.current;
    if (!activeProject?.sourceDocId) return;
    const validPage = sourcePage !== null && Number.isSafeInteger(sourcePage) && sourcePage > 0 ? sourcePage : null;
    const nextPages = pagesRef.current.map((page) => page.id === pageId
      ? { ...page, sourceDocId: validPage ? activeProject.sourceDocId! : undefined, sourcePage: validPage ?? undefined }
      : page);
    queuePersist({ ...activeProject, updatedAt: Date.now() }, nextPages, true);
  }, [queuePersist]);

  const saveTemplate = useCallback((template: WhiteboardTemplate) => {
    const activeProject = projectRef.current;
    if (!activeProject) return;
    const next = [...activeProject.customTemplates.filter((item) => item.id !== template.id), template];
    queuePersist({ ...activeProject, customTemplates: next, updatedAt: Date.now() }, pagesRef.current, true);
    toast({ title: t('تم حفظ القالب في قوالبي', 'Template saved to My Templates') });
  }, [queuePersist, t, toast]);

  const persistAnnotations = useCallback((pageId: string, next: AnnObj[]) => {
    annotationQueue.current = annotationQueue.current
      .catch(() => undefined)
      .then(() => saveWhiteboardAnnotations(id, pageId, next))
      .catch((reason: unknown) => { toast({ title: t('تعذر حفظ التعليقات', 'Could not save annotations'), description: reason instanceof Error ? reason.message : undefined }); });
  }, [id, t, toast]);

  const commitAnnotations = useCallback((next: AnnObj[]) => {
    const pageId = currentPageRef.current;
    const previous = annotationsRef.current;
    if (previous === next) return;
    const oldHistory = annotationHistoryRef.current[pageId] ?? { undo: [], redo: [] };
    const nextHistory = {
      ...annotationHistoryRef.current,
      [pageId]: { undo: [...oldHistory.undo, previous].slice(-50), redo: [] },
    };
    annotationHistoryRef.current = nextHistory;
    setAnnotationHistory(nextHistory);
    annotationsRef.current = next;
    setAnnotations(next);
    persistAnnotations(pageId, next);
  }, [persistAnnotations]);

  const undoAnnotation = useCallback(() => {
    const pageId = currentPageRef.current;
    const imageEntry = imageUndoRef.current.at(-1);
    if (imageEntry?.pageId === pageId) {
      const activeProject = projectRef.current;
      if (!activeProject) return;
      const currentPage = pagesRef.current.find((page) => page.id === pageId);
      if (!currentPage) return;
      imageUndoRef.current = imageUndoRef.current.slice(0, -1);
      imageRedoRef.current = [...imageRedoRef.current, { pageId, images: [...(currentPage.images ?? [])] }].slice(-50);
      const nextPages = pagesRef.current.map((page) => page.id === pageId ? { ...page, images: imageEntry.images } : page);
      queuePersist(activeProject, nextPages, true);
      setSelectedIds([]);
      setImageHistoryTick((tick) => tick + 1);
      return;
    }
    const history = annotationHistoryRef.current[pageId] ?? { undo: [], redo: [] };
    const previous = history.undo.at(-1);
    if (!previous) return;
    const current = annotationsRef.current;
    const nextHistory = { ...annotationHistoryRef.current, [pageId]: { undo: history.undo.slice(0, -1), redo: [...history.redo, current].slice(-50) } };
    annotationHistoryRef.current = nextHistory;
    setAnnotationHistory(nextHistory);
    annotationsRef.current = previous;
    setAnnotations(previous);
    persistAnnotations(pageId, previous);
  }, [persistAnnotations, queuePersist]);

  const redoAnnotation = useCallback(() => {
    const pageId = currentPageRef.current;
    const imageEntry = imageRedoRef.current.at(-1);
    if (imageEntry?.pageId === pageId) {
      const activeProject = projectRef.current;
      if (!activeProject) return;
      const currentPage = pagesRef.current.find((page) => page.id === pageId);
      if (!currentPage) return;
      imageRedoRef.current = imageRedoRef.current.slice(0, -1);
      imageUndoRef.current = [...imageUndoRef.current, { pageId, images: [...(currentPage.images ?? [])] }].slice(-50);
      const nextPages = pagesRef.current.map((page) => page.id === pageId ? { ...page, images: imageEntry.images } : page);
      queuePersist(activeProject, nextPages, true);
      setSelectedIds([]);
      setImageHistoryTick((tick) => tick + 1);
      return;
    }
    const history = annotationHistoryRef.current[pageId] ?? { undo: [], redo: [] };
    const next = history.redo.at(-1);
    if (!next) return;
    const current = annotationsRef.current;
    const nextHistory = { ...annotationHistoryRef.current, [pageId]: { undo: [...history.undo, current].slice(-50), redo: history.redo.slice(0, -1) } };
    annotationHistoryRef.current = nextHistory;
    setAnnotationHistory(nextHistory);
    annotationsRef.current = next;
    setAnnotations(next);
    persistAnnotations(pageId, next);
  }, [persistAnnotations, queuePersist]);

  const importImages = useCallback(async (files: File[], pageId: string) => {
    const activeProject = projectRef.current;
    const page = pagesRef.current.find((item) => item.id === pageId);
    if (!activeProject || !page) return;
    const newImages: BoardImage[] = [];
    for (const file of files) {
      if (!file.type.startsWith('image/')) continue;
      const assetId = uid();
      await saveWhiteboardAsset(activeProject.id, assetId, file);
      let originalWidth = 640;
      let originalHeight = 480;
      try {
        const bitmap = await createImageBitmap(file);
        originalWidth = bitmap.width;
        originalHeight = bitmap.height;
        bitmap.close();
      } catch { /* Keep a bounded default size if the decoder cannot read dimensions. */ }
      const width = Math.min(page.width * 0.62, originalWidth);
      const height = Math.min(page.height * 0.42, width * originalHeight / Math.max(1, originalWidth));
      newImages.push({ id: uid(), assetId, x: page.margin + 8, y: page.margin + 8, width, height });
    }
    if (!newImages.length) return;
    imageUndoRef.current = [...imageUndoRef.current, { pageId, images: [...(page.images ?? [])] }].slice(-50);
    imageRedoRef.current = [];
    setImageHistoryTick((tick) => tick + 1);
    const updatedPage = { ...page, images: [...(page.images ?? []), ...newImages] };
    const nextPages = pagesRef.current.map((item) => item.id === pageId ? updatedPage : item);
    queuePersist(activeProject, nextPages, true);
  }, [queuePersist]);

  const updateImage = useCallback((imageId: string, changes: Partial<BoardImage>) => {
    const activeProject = projectRef.current;
    if (!activeProject) return;
    const page = pagesRef.current.find((item) => item.id === currentPageRef.current);
    if (!page) return;
    imageUndoRef.current = [...imageUndoRef.current, { pageId: page.id, images: [...(page.images ?? [])] }].slice(-50);
    imageRedoRef.current = [];
    setImageHistoryTick((tick) => tick + 1);
    const nextPages = pagesRef.current.map((page) => ({ ...page, images: (page.images ?? []).map((image) => image.id === imageId ? { ...image, ...changes } : image) }));
    queuePersist(activeProject, nextPages, true);
  }, [queuePersist]);

  const updateSolutionCover = useCallback((cover: SolutionCover) => {
    const activeProject = projectRef.current;
    if (!activeProject) return;
    const nextPages = pagesRef.current.map((page) => page.id === currentPageRef.current
      ? { ...page, solutionCovers: (page.solutionCovers ?? []).map((item) => item.id === cover.id ? cover : item) }
      : page);
    queuePersist(activeProject, nextPages, true);
  }, [queuePersist]);

  const deleteSolutionCover = useCallback((coverId: string) => {
    const activeProject = projectRef.current;
    if (!activeProject) return;
    const nextPages = pagesRef.current.map((page) => page.id === currentPageRef.current
      ? { ...page, solutionCovers: (page.solutionCovers ?? []).filter((cover) => cover.id !== coverId) }
      : page);
    queuePersist(activeProject, nextPages, true);
  }, [queuePersist]);

  const updateExamCard = useCallback((card: BoardExamCard) => {
    const activeProject = projectRef.current;
    if (!activeProject) return;
    const nextPages = pagesRef.current.map((page) => page.id === currentPageRef.current ? { ...page, examCard: card } : page);
    queuePersist(activeProject, nextPages, true);
  }, [queuePersist]);

  const openExamEditor = useCallback(() => {
    const card = pagesRef.current.find((page) => page.id === currentPageRef.current)?.examCard;
    setExamQuestionDraft(card?.question ?? '');
    setExamChoicesDraft(card?.choices.length ? [...card.choices, '', '', '', ''].slice(0, 4) : ['', '', '', '']);
    setExamCorrectDraft(card?.correctIndex ?? null);
    setExamEditorOpen(true);
  }, []);

  const saveExamCard = useCallback(() => {
    const card = normalizeExamCard({
      question: examQuestionDraft,
      choices: examChoicesDraft,
      correctIndex: examCorrectDraft,
      selectedIndex: null,
      revealed: false,
    }) as BoardExamCard;
    if (!card.question || card.choices.length < 2) {
      toast({ title: t('أدخل السؤال واختيارين على الأقل', 'Enter a question and at least two choices') });
      return;
    }
    updateExamCard(card);
    setExamEditorOpen(false);
  }, [examChoicesDraft, examCorrectDraft, examQuestionDraft, t, toast, updateExamCard]);

  const removeImage = useCallback((imageId: string) => {
    const activeProject = projectRef.current;
    if (!activeProject) return;
    const removed = pagesRef.current.flatMap((page) => page.images ?? []).find((image) => image.id === imageId);
    // Permanent deletion invalidates history snapshots containing this image.
    // Crop insertion itself remains undoable, but a deleted image is not resurrected
    // with a dangling asset reference.
    imageUndoRef.current = imageUndoRef.current.filter((entry) => !entry.images.some((image) => image.id === imageId));
    imageRedoRef.current = imageRedoRef.current.filter((entry) => !entry.images.some((image) => image.id === imageId));
    setImageHistoryTick((tick) => tick + 1);
    const nextPages = pagesRef.current.map((page) => ({ ...page, images: (page.images ?? []).filter((image) => image.id !== imageId) }));
    queuePersist(activeProject, nextPages, true);
    if (removed && !nextPages.some((page) => (page.images ?? []).some((image) => image.assetId === removed.assetId))) {
      void deleteWhiteboardAsset(activeProject.id, removed.assetId);
    }
  }, [queuePersist]);

  const duplicateImage = useCallback((imageId: string) => {
    const activeProject = projectRef.current;
    const page = pagesRef.current.find((item) => item.id === currentPageRef.current);
    const source = page?.images?.find((image) => image.id === imageId);
    if (!activeProject || !page || !source) return;
    imageUndoRef.current = [...imageUndoRef.current, { pageId: page.id, images: [...(page.images ?? [])] }].slice(-50);
    imageRedoRef.current = [];
    setImageHistoryTick((tick) => tick + 1);
    const copy: BoardImage = {
      ...source,
      id: uid(),
      x: Math.min(Math.max(0, page.width - source.width), source.x + 18),
      y: Math.min(Math.max(0, page.height - source.height), source.y + 18),
    };
    const nextPages = pagesRef.current.map((item) => item.id === page.id ? { ...item, images: [...(item.images ?? []), copy] } : item);
    queuePersist(activeProject, nextPages, true);
    setSelectedIds([`image:${copy.id}`]);
  }, [queuePersist]);

  const onToolChange = useCallback((changes: WhiteboardToolChanges) => {
    setToolSettings((current) => ({ ...current, ...changes }));
  }, []);

  const close = useCallback(async (position?: { scrollTop: number; scrollLeft: number }) => {
    let activeProject = projectRef.current;
    if (activeProject && position) {
      activeProject = { ...activeProject, ...position, updatedAt: Date.now() };
      projectRef.current = activeProject;
      setProject(activeProject);
    }
    if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
    if (activeProject) queuePersist(activeProject, pagesRef.current, true);
    try {
      await Promise.all([saveQueue.current, annotationQueue.current]);
      if (activeProject) await saveWhiteboardSnapshot(activeProject, pagesRef.current);
      if (overlayMode && window.parent !== window) {
        window.parent.postMessage({ type: 'aew:whiteboard-close', projectId: activeProject?.id }, window.location.origin);
        return;
      }
      const currentPageId = activeProject?.activePageId;
      const sourcePage = pagesRef.current.find((page) => page.id === currentPageId)?.sourcePage ?? 1;
      setLocation(activeProject?.sourceDocId
        ? `/document/${encodeURIComponent(activeProject.sourceDocId)}?page=${sourcePage}`
        : '/');
    } catch (error) {
      toast({ title: t('تعذر حفظ السبورة قبل الإغلاق', 'Could not save the board before closing'), description: error instanceof Error ? error.message : undefined, variant: 'destructive' });
    }
  }, [overlayMode, queuePersist, setLocation, t, toast]);

  const sourceJump = useCallback(async (docId: string, page: number, position?: { scrollTop: number; scrollLeft: number }) => {
    const source = await getDoc(docId);
    if (!source) {
      toast({ title: t('ملف المصدر غير موجود محليًا', 'The source document is not available locally') });
      return;
    }
    let activeProject = projectRef.current;
    if (activeProject && position) {
      activeProject = { ...activeProject, ...position, updatedAt: Date.now() };
      queuePersist(activeProject, pagesRef.current, true);
    }
    if (overlayMode && window.parent !== window) {
      await Promise.all([saveQueue.current, annotationQueue.current]);
      if (activeProject) await saveWhiteboardSnapshot(activeProject, pagesRef.current);
      window.parent.postMessage({ type: 'aew:whiteboard-source-jump', docId, page: Math.max(1, page) }, window.location.origin);
      return;
    }
    setLocation(`/document/${encodeURIComponent(docId)}?page=${Math.max(1, page)}`);
  }, [overlayMode, queuePersist, setLocation, t, toast]);

  const doExport = useCallback((options: WhiteboardExportOptions) => {
    const activeProject = projectRef.current;
    if (!activeProject) return;
    void exportWhiteboard(activeProject, pagesRef.current, options).then(() => {
      toast({ title: t('تم تجهيز التصدير محليًا', 'Export prepared locally') });
    }).catch((reason: unknown) => {
      toast({ title: t('تعذر التصدير', 'Export failed'), description: reason instanceof Error ? reason.message : undefined });
    });
  }, [t, toast]);

  const doImportEditable = useCallback(async (file: File) => {
    try {
      const created = await importEditableWhiteboard(file);
      setLocation(`/board/${created.id}`);
    } catch (reason) {
      toast({ title: t('تعذر فتح ملف السبورة', 'Could not open the board file'), description: reason instanceof Error ? reason.message : undefined });
    }
  }, [setLocation, t, toast]);

  const onPressure = useCallback((value: PressureCapability) => setPressureCapability(value), []);

  const currentHistory = annotationHistory[currentPage?.id ?? ''] ?? { undo: [], redo: [] };
  const currentImageUndo = imageUndoRef.current.at(-1)?.pageId === currentPage?.id;
  const currentImageRedo = imageRedoRef.current.at(-1)?.pageId === currentPage?.id;
  void imageHistoryTick;
  if (loading) return <div className="flex min-h-screen items-center justify-center gap-3 bg-background text-muted-foreground"><Loader2 className="size-5 animate-spin" />{t('جارٍ فتح السبورة المحلية…', 'Opening local board…')}</div>;
  if (error || !project || !currentPage || !doc) return <main dir="rtl" className="grid min-h-screen place-items-center bg-background p-6"><div className="max-w-md rounded-2xl border border-border bg-card p-6 text-center"><h1 className="font-display text-xl font-semibold">{t('تعذر فتح السبورة', 'Board unavailable')}</h1><p className="mt-3 text-sm text-muted-foreground">{error || t('قد يكون الملف قد نُقل أو حُذف.', 'The board may have been moved or deleted.')}</p><button type="button" onClick={() => setLocation('/')} className="mt-5 h-10 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground">{t('العودة للمكتبة', 'Back to library')}</button></div></main>;

  return (
    <>
    <IndependentWhiteboard
      compactMode={compactMode}
      overlayMode={overlayMode}
      project={project}
      pages={pages}
      currentPage={currentPage}
      annotations={annotations}
      images={currentPage.images ?? []}
      pageWidth={currentPage.width}
      pageHeight={currentPage.height}
      tool={toolSettings.tool}
      eraserMode={toolSettings.eraserMode}
      brush={toolSettings.brush}
      color={toolSettings.color}
      width={toolSettings.width}
      opacity={toolSettings.opacity}
      textSize={toolSettings.textSize}
      selectedIds={selectedIds}
      penSettings={penSettings}
      smartShapeSettings={smartShapeSettings}
      onClose={(position) => void close(position)}
      onProjectUpdate={updateProject}
      onPagePaperColorChange={updatePagePaperColor}
      onPageOrientationChange={updatePageOrientation}
      onPageViewModeChange={updatePageViewMode}
      onPageSelect={(pageId) => void selectPage(pageId)}
      onPageAdd={addPage}
      onPageDuplicate={duplicatePage}
      onPageDelete={deletePage}
      onPageReorder={reorderPage}
      onAnnotationCommit={commitAnnotations}
      onUndo={undoAnnotation}
      onRedo={redoAnnotation}
      canUndo={currentHistory.undo.length > 0 || currentImageUndo}
      canRedo={currentHistory.redo.length > 0 || currentImageRedo}
      onAnnotationSelect={setSelectedIds}
      onTemplateSave={saveTemplate}
      onTemplateApply={applyTemplate}
      onPageSourceChange={updatePageSourceReference}
      onImageImport={(files, pageId) => void importImages(files, pageId)}
      onImageUpdate={updateImage}
      onImageDuplicate={duplicateImage}
      onImageDelete={removeImage}
      onSolutionCoverChange={updateSolutionCover}
      onSolutionCoverDelete={deleteSolutionCover}
      onExamCardChange={updateExamCard}
      onExamCardEdit={openExamEditor}
      onSourceJump={(docId, page) => void sourceJump(docId, page)}
      onExport={doExport}
      onEditableExport={() => void exportEditableWhiteboard(project.id).catch((reason: unknown) => toast({ title: t('تعذر حفظ ملف السبورة', 'Could not save the board file'), description: reason instanceof Error ? reason.message : undefined }))}
      onEditableImport={(file) => void doImportEditable(file)}
      onAnnotationToolChange={onToolChange}
      onPressureCapability={onPressure}
      getImageSrc={(assetId) => images[assetId]}
    />
    <Dialog open={examEditorOpen} onOpenChange={setExamEditorOpen}>
      <DialogContent dir="rtl" className="max-h-[90dvh] w-[min(94vw,38rem)] overflow-y-auto p-5">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">{t('وضع الامتحان التفاعلي', 'Interactive exam mode')}</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">{t('الإجابة الصحيحة تظل مخفية حتى تضغط «إظهار الإجابة» على البطاقة.', 'The correct answer stays hidden until Reveal is pressed on the card.')}</p>
        <label className="mt-3 block space-y-1.5 text-sm font-medium">
          <span>{t('السؤال', 'Question')}</span>
          <textarea data-testid="input-board-exam-question" value={examQuestionDraft} onChange={(event) => setExamQuestionDraft(event.target.value)}
            rows={3} className="w-full resize-y rounded-lg border border-input bg-background p-3 text-sm outline-none focus:border-ring" />
        </label>
        <div className="mt-3 space-y-2">
          {examChoicesDraft.map((choice, index) => <div key={index} className="flex items-center gap-2">
            <button type="button" data-testid={`button-board-set-correct-choice-${index}`} aria-pressed={examCorrectDraft === index}
              title={t('تحديد الإجابة الصحيحة', 'Set correct answer')} onClick={() => setExamCorrectDraft(examCorrectDraft === index ? null : index)}
              className={`grid size-8 shrink-0 place-items-center rounded-full border text-xs font-bold ${examCorrectDraft === index ? 'border-green-600 bg-green-600 text-white' : 'border-border text-muted-foreground'}`}>
              {String.fromCharCode(65 + index)}
            </button>
            <input data-testid={`input-board-exam-choice-${index}`} value={choice} onChange={(event) => setExamChoicesDraft((old) => old.map((item, itemIndex) => itemIndex === index ? event.target.value : item))}
              placeholder={t(`الاختيار ${index + 1}`, `Choice ${index + 1}`)} className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-ring" />
          </div>)}
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <button type="button" data-testid="button-board-clear-correct-choice" onClick={() => setExamCorrectDraft(null)} className="text-xs text-muted-foreground underline">{t('لم أحدد إجابة صحيحة', 'No correct answer selected')}</button>
          <div className="flex gap-2">
            <button type="button" onClick={() => setExamEditorOpen(false)} className="h-9 rounded-lg border border-border px-4 text-sm">{t('إلغاء', 'Cancel')}</button>
            <button type="button" data-testid="button-board-save-exam-card" onClick={saveExamCard} className="h-9 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground">{t('حفظ وإظهار السؤال', 'Save and show question')}</button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
    </>
  );
}
