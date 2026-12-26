import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useLocation } from 'wouter';
import { formatDistanceToNow } from 'date-fns';
import { ar as arLocale } from 'date-fns/locale';
import { isTauri } from '@tauri-apps/api/core';
import {
  ArrowDownUp, ArrowLeft, BookOpen, Calculator as CalcIcon, ChevronRight, Clock, FileText, Folder as FolderIcon, FolderInput, FolderPlus,
  HardDrive, Info, LayoutGrid, Library as LibraryIcon, Loader2, Menu, MoreHorizontal, PenLine, Pencil, Search, Settings, Sparkles,
  Star, Trash2, Upload, X, FolderOpen, AlertTriangle, RotateCcw, Presentation, Plus, Image as ImageIcon, ScanText, Layers, Zap,
} from 'lucide-react';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem,
  DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { ConfirmDialog, NameDialog, NewNoteDialog } from '@/components/dialogs';
import { WorkspaceSnapshotsView } from '@/components/workspace-snapshots-view';
import { AiAssistantPicker } from '@/components/ai-assistant-picker';
import { useCalculator } from '@/components/calculator';
import { BrandMark } from '@/components/brand';
import {
  annKey, createDoc, createFolderWithDocs, deleteDoc, deleteFolder, formatBytes, listDocs, listFolders, onLibraryChange, putFolder, resetDbConnection, uid, updateDoc,
  type DocMeta, type Folder, type PaperStyle,
} from '@/lib/db';
import { listAutoBackupMetas, restoreAutoBackupSnapshot } from '@/lib/auto-backup';
import { isExternalPdfTaskWindow } from '@/lib/external-pdf-session';
import { friendlyPdfError, getPdfRuntimeInfo, inspectPdf, isPdfFile } from '@/lib/pdf';
import { recordPdfImportFailure } from '@/lib/pdf-runtime-diagnostics';
import { friendlyPptxError, inspectPptx, isPptxFilename } from '@/lib/pptx';
import { isLibraryQuickActionAvailable, runLibraryQuickAction } from '@/lib/library-quick-actions.mjs';
import { normalizeLibrarySearchText } from '@/lib/library-search';
import { buildLibraryIndex, getFolderPath } from '@/lib/library-index';
import type { AnnObj } from '@/lib/annotations';
import {
  LIBRARY_DENSITY_LAYOUTS, LIBRARY_PREFERENCES_KEY, libraryGridStyle, normalizeLibraryDensity,
  type LibraryDensity,
} from '@/lib/library-display';
import { L, readJSON, useSettings, writeJSON } from '@/lib/settings';
import { useToast } from '@/hooks/use-toast';
import { ToastAction } from '@/components/ui/toast';
import { useWorkspaceSnapshotSession } from '@/lib/workspace-snapshot-session';
import { cn } from '@/lib/utils';
import {
  drainIncomingPdfUris, incomingPdfFilename, subscribeToIncomingPdfUris,
} from '@/lib/external-pdf-open';
import { openAiAssistantSite } from '@/lib/ai-assistant-launcher';
import { enabledAiAssistantSites, readAiAssistantSettings, type AiAssistantSite } from '@/lib/ai-assistant-sites';

type Kind = 'all' | 'pdf' | 'pptx' | 'note' | 'folders';
type Scope = 'library' | 'favorites' | 'recent' | 'workspaces';
type Sort = 'opened' | 'updated' | 'created' | 'name' | 'size';
type LibraryNavigation = { kind: Kind; scope: Scope; folderId: string | null; query: string };
const LIBRARY_NAVIGATION_KEY = 'aew:library-navigation';

function readLibraryNavigation(): LibraryNavigation {
  const saved = readJSON<Partial<LibraryNavigation>>(LIBRARY_NAVIGATION_KEY, {});
  const kind = ['all', 'pdf', 'pptx', 'note', 'folders'].includes(saved.kind ?? '') ? saved.kind as Kind : 'all';
  const scope = ['library', 'favorites', 'recent', 'workspaces'].includes(saved.scope ?? '') ? saved.scope as Scope : 'library';
  return {
    kind,
    scope,
    folderId: scope === 'library' && typeof saved.folderId === 'string' ? saved.folderId : null,
    query: scope === 'workspaces' ? '' : typeof saved.query === 'string' ? saved.query : '',
  };
}

function sortFoldersByHierarchy(folders: Folder[]) {
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const children = new Map<string | null, Folder[]>();
  for (const folder of folders) {
    const parentId = folder.parentId && byId.has(folder.parentId) ? folder.parentId : null;
    const siblings = children.get(parentId) ?? [];
    siblings.push(folder);
    children.set(parentId, siblings);
  }
  for (const siblings of children.values()) siblings.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  const ordered: Folder[] = [];
  const seen = new Set<string>();
  const visit = (parentId: string | null) => {
    for (const folder of children.get(parentId) ?? []) {
      if (seen.has(folder.id)) continue;
      seen.add(folder.id);
      ordered.push(folder);
      visit(folder.id);
    }
  };
  visit(null);
  // Imported/corrupt legacy trees may contain cycles; keep every folder visible.
  for (const folder of folders) {
    if (seen.has(folder.id)) continue;
    seen.add(folder.id);
    ordered.push(folder);
    visit(folder.id);
  }
  return ordered;
}

function useLibrary() {
  const [docs, setDocs] = useState<DocMeta[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const [d, f] = await Promise.all([listDocs(), listFolders()]);
      setDocs(d); setFolders(sortFoldersByHierarchy(f)); setError(null);
    } catch (e) {
      setError((e as Error).message || 'تعذر قراءة المكتبة');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); return onLibraryChange(load); }, [load]);
  return { docs, folders, loading, error, reload: load };
}

const folderPathLabel = (folder: Folder | undefined, folders: Folder[], labels?: Map<string, string>) => {
  if (!folder) return '';
  const indexedLabel = labels?.get(folder.id);
  if (indexedLabel !== undefined) return indexedLabel;
  const parts = [folder.name];
  let parentId = folder.parentId ?? null;
  const seen = new Set([folder.id]);
  while (parentId && !seen.has(parentId)) {
    seen.add(parentId);
    const parent = folders.find((entry) => entry.id === parentId);
    if (!parent) break;
    parts.unshift(parent.name);
    parentId = parent.parentId ?? null;
  }
  return parts.join(' / ');
};

const timeAgo = (ts: number) => formatDistanceToNow(ts, { addSuffix: true, locale: arLocale });
let startupRestoreConsumed = false;

export default function Library() {
  const { docs, folders, loading, error, reload } = useLibrary();
  const [, navigate] = useLocation();
  const { t, language, confirmBeforeDelete, startupBehavior } = useSettings();
  const snapshotSession = useWorkspaceSnapshotSession();
  const externalPdfTask = isExternalPdfTaskWindow();
  const { toast } = useToast();
  const calc = useCalculator();
  const [assistantPickerOpen, setAssistantPickerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => readJSON('aew:library-sidebar-collapsed', false));
  useEffect(() => writeJSON('aew:library-sidebar-collapsed', sidebarCollapsed), [sidebarCollapsed]);

  const [initialNavigation] = useState(readLibraryNavigation);
  const [kind, setKind] = useState<Kind>(initialNavigation.kind);
  const [scope, setScope] = useState<Scope>(initialNavigation.scope);
  const [folderId, setFolderId] = useState<string | null>(initialNavigation.folderId);
  const [query, setQuery] = useState(initialNavigation.query);
  const [sort, setSort] = useState<Sort>(() => readJSON<{ sort?: Sort }>(LIBRARY_PREFERENCES_KEY, { sort: 'opened' }).sort ?? 'opened');
  const [libraryDensity, setLibraryDensity] = useState<LibraryDensity>(() =>
    normalizeLibraryDensity(readJSON<{ density?: unknown }>(LIBRARY_PREFERENCES_KEY, {}).density));
  useEffect(() => writeJSON(LIBRARY_PREFERENCES_KEY, {
    ...readJSON<Record<string, unknown>>(LIBRARY_PREFERENCES_KEY, {}),
    sort,
    density: libraryDensity,
  }), [sort, libraryDensity]);
  useEffect(() => writeJSON(LIBRARY_NAVIGATION_KEY, { kind, scope, folderId, query }), [kind, scope, folderId, query]);
  useEffect(() => {
    if (loading || !folderId || folders.some((folder) => folder.id === folderId)) return;
    setFolderId(null);
    setScope('library');
    setKind('folders');
    setQuery('');
  }, [loading, folderId, folders]);

  const [importing, setImporting] = useState<string[]>([]);
  const [openingExternalPdfs, setOpeningExternalPdfs] = useState<string[]>([]);
  const activeImportNames = [...new Set([...openingExternalPdfs, ...importing])];
  const [dragging, setDragging] = useState(false);
  const draggedDocId = useRef<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [openFolderPreviewId, setOpenFolderPreviewId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const pdfRef = useRef<HTMLInputElement>(null);
  const pptxRef = useRef<HTMLInputElement>(null);
  const imageRef = useRef<HTMLInputElement>(null);
  const [quickActionsOpen, setQuickActionsOpen] = useState(false);

  const [noteOpen, setNoteOpen] = useState(false);
  const [folderDialog, setFolderDialog] = useState<{ mode: 'create' | 'rename'; folder?: Folder; assignDoc?: string } | null>(null);
  const [renameDoc, setRenameDoc] = useState<DocMeta | null>(null);
  const [delDoc, setDelDoc] = useState<DocMeta | null>(null);
  const [delFolder, setDelFolder] = useState<Folder | null>(null);

  useEffect(() => {
    if (loading || startupRestoreConsumed) return;
    startupRestoreConsumed = true;
    if (snapshotSession.startupPromptWasShown || snapshotSession.initializationError) return;
    if (!externalPdfTask && startupBehavior !== 'last-document') return;
    const lastId = localStorage.getItem(externalPdfTask ? 'aew:last-document:external-pdf' : 'aew:last-document');
    if (lastId && docs.some((doc) => doc.id === lastId)) navigate(`/document/${lastId}`);
  }, [docs, externalPdfTask, loading, navigate, snapshotSession.initializationError, snapshotSession.startupPromptWasShown, startupBehavior]);
  useEffect(() => {
    const resetDragOverlay = () => setDragging(false);
    window.addEventListener('drop', resetDragOverlay, true);
    window.addEventListener('dragend', resetDragOverlay, true);
    window.addEventListener('blur', resetDragOverlay);
    return () => {
      window.removeEventListener('drop', resetDragOverlay, true);
      window.removeEventListener('dragend', resetDragOverlay, true);
      window.removeEventListener('blur', resetDragOverlay);
    };
  }, []);

  const requestDeleteDocument = (doc: DocMeta) => {
    if (confirmBeforeDelete) setDelDoc(doc);
    else deleteDoc(doc.id).then(() => toast({ title: t('تم النقل إلى سلة المحذوفات', 'Moved to trash') })).catch((error) =>
      toast({ title: (error as Error).message, variant: 'destructive' }));
  };
  const requestDeleteFolder = (folder: Folder) => {
    setDelFolder(folder);
  };
  const openFolder = (id: string | null, view: Kind = 'all') => {
    setOpenFolderPreviewId(null);
    setFolderId(id);
    setScope('library');
    setKind(view);
    setQuery('');
  };
  const openDocument = (docId: string) => {
    setOpenFolderPreviewId(null);
    writeJSON(LIBRARY_NAVIGATION_KEY, { kind, scope, folderId, query });
    navigate(`/document/${encodeURIComponent(docId)}`);
  };
  const copyAssistantAddress = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      toast({ title: t('تم نسخ عنوان الموقع', 'Website address copied') });
    } catch {
      toast({
        title: t('انسخ عنوان الموقع يدويًا', 'Copy the website address manually'),
        description: url,
      });
    }
  };
  const openAssistantSite = async (site: AiAssistantSite) => {
    const result = await openAiAssistantSite(site);
    if (result === 'opened') return;
      toast({
        title: t('تعذر فتح موقع المساعد', 'Could not open the assistant website'),
        description: t('افتح الموقع يدويًا من المتصفح.', 'Open the website manually in your browser.'),
        variant: 'destructive',
        action: (
          <ToastAction altText={t('نسخ عنوان الموقع', 'Copy website address')} onClick={() => { void copyAssistantAddress(site.url); }}>
            {t('نسخ العنوان', 'Copy address')}
          </ToastAction>
        ),
      });
  };
  const openAssistantHub = () => {
    const sites = enabledAiAssistantSites(readAiAssistantSettings());
    if (sites.length > 1) setAssistantPickerOpen(true);
    else if (sites[0]) void openAssistantSite(sites[0]);
    else navigate('/settings?section=ai-assistants&from=%2F');
  };

  const libraryIndex = useMemo(() => buildLibraryIndex(docs, folders), [docs, folders]);
  const { foldersById, folderLabels, folderDepths, childFolders, folderCounts, folderPreviewDocs, searchableText } = libraryIndex;
  const activeFolder = folderId ? foldersById.get(folderId) ?? null : null;
  const currentChildFolders = childFolders.get(folderId) ?? [];
  const matchingChildFolders = useMemo(() => {
    const normalizedQuery = normalizeLibrarySearchText(query.trim());
    return currentChildFolders.filter((folder) =>
      normalizeLibrarySearchText(folder.name).includes(normalizedQuery));
  }, [currentChildFolders, query]);
  const folderPath = useMemo(() => {
    return getFolderPath(activeFolder?.id ?? null, foldersById);
  }, [activeFolder, foldersById]);
  const canGoBack = !!folderId || scope !== 'library' || kind !== 'all' || !!query.trim();
  const goBack = () => {
    if (folderId) {
      const parentId = activeFolder?.parentId ?? null;
      openFolder(parentId, parentId ? 'all' : 'folders');
    } else if (query.trim()) {
      setQuery('');
    } else if (scope !== 'library') {
      setScope('library');
      setKind('all');
    } else if (kind !== 'all') {
      setKind('all');
    }
  };
  const goToMainLibrary = () => {
    setScope('library');
    setFolderId(null);
    setKind('all');
    setQuery('');
    navigate('/');
  };
  const visible = useMemo(() => {
    const normalizedQuery = normalizeLibrarySearchText(query.trim());
    let list = docs.filter((doc) => {
      if (scope === 'favorites' && !doc.favorite) return false;
      if (scope === 'recent' && !doc.openedAt) return false;
      if (scope === 'library' && folderId && !normalizedQuery && doc.folderId !== folderId) return false;
      if ((kind === 'pdf' || kind === 'pptx' || kind === 'note') && doc.kind !== kind) return false;
      if (normalizedQuery && !(searchableText.get(doc.id) ?? '').includes(normalizedQuery)) return false;
      return true;
    });
    if (scope === 'recent') return list.sort((a, b) => (b.openedAt ?? 0) - (a.openedAt ?? 0)).slice(0, 24);
    const by: Record<Sort, (a: DocMeta, b: DocMeta) => number> = {
      opened: (a, b) => (b.openedAt ?? b.createdAt) - (a.openedAt ?? a.createdAt),
      updated: (a, b) => b.updatedAt - a.updatedAt,
      created: (a, b) => b.createdAt - a.createdAt,
      name: (a, b) => a.title.localeCompare(b.title, 'ar'),
      size: (a, b) => b.size - a.size,
    };
    return list.sort(by[sort]);
  }, [docs, scope, folderId, kind, query, sort, searchableText]);

  const recent = useMemo(() => docs.filter((d) => d.openedAt).sort((a, b) => (b.openedAt ?? 0) - (a.openedAt ?? 0)).slice(0, 4), [docs]);
  const favoriteCount = useMemo(() => docs.filter((doc) => doc.favorite).length, [docs]);
  const recentCount = useMemo(() => docs.filter((doc) => doc.openedAt).length, [docs]);
  const renderKey = `${scope}|${folderId ?? ''}|${kind}|${query}|${sort}`;
  const [renderState, setRenderState] = useState({ key: '', limit: 96 });
  const renderLimit = renderState.key === renderKey ? renderState.limit : 96;
  const renderedDocs = useMemo(() => visible.slice(0, renderLimit), [visible, renderLimit]);

  /* ---------- actions ---------- */
  const importFiles = async (files: File[], options: { openAfterImport?: boolean } = {}): Promise<DocMeta[]> => {
    if (!files.length) return [];
    let ok = 0;
    let docToOpen: string | null = null;
    const importedDocs: DocMeta[] = [];
    for (const f of files) {
      setImporting((l) => [...l, f.name]);
      try {
        let kind: DocMeta['kind'];
        let pageCount: number;
        let thumbnail: string | null;
        let pageWidth: number | undefined;
        let pageHeight: number | undefined;
        if (await isPdfFile(f)) {
          kind = 'pdf';
          ({ pageCount, thumbnail } = await inspectPdf(f));
        } else if (isPptxFilename(f.name)) {
          kind = 'pptx';
          const info = await inspectPptx(f);
          ({ pageCount, thumbnail, pageWidth, pageHeight } = info);
        } else {
          throw new Error(t('اختر ملف PDF أو PowerPoint بصيغة PPTX', 'Choose a PDF or PowerPoint PPTX file'));
        }
        const now = Date.now();
        const id = uid();
        const importedDoc: DocMeta = {
          id, kind, title: f.name.replace(/\.(pdf|pptx)$/i, ''), createdAt: now, updatedAt: now, openedAt: null,
          favorite: false, folderId: options.openAfterImport ? null : scope === 'library' ? folderId : null,
          pageCount, size: f.size, thumbnail, lastPage: 1,
          ...(kind === 'pptx' ? { pageWidth, pageHeight } : {}),
        };
        await createDoc(importedDoc, f);
        importedDocs.push(importedDoc);
        ok++;
        if (options.openAfterImport) docToOpen = id;
      } catch (e) {
        const pptxFile = isPptxFilename(f.name);
        if (!pptxFile) recordPdfImportFailure(e, 'library-import', getPdfRuntimeInfo());
        const msg = pptxFile ? friendlyPptxError(e) : friendlyPdfError(e);
        toast({ title: `${t('تعذر استيراد', 'Import failed')}: ${f.name}`, description: /quota/i.test(msg) ? t('مساحة التخزين ممتلئة', 'Storage is full') : msg, variant: 'destructive' });
      } finally {
        setImporting((l) => { const i = l.indexOf(f.name); return i < 0 ? l : [...l.slice(0, i), ...l.slice(i + 1)]; });
      }
    }
    if (ok) toast({ title: ok === 1 ? t('تمت إضافة الملف إلى مكتبتك', 'File added') : t(`تمت إضافة ${ok} ملفات`, `${ok} files added`), description: t('محفوظ على هذا الجهاز فقط', 'Stored on this device only') });
    if (docToOpen) navigate(`/document/${encodeURIComponent(docToOpen)}`);
    return importedDocs;
  };

  const importFilesRef = useRef(importFiles);
  importFilesRef.current = importFiles;

  useEffect(() => {
    const isAndroidTauri = '__TAURI_INTERNALS__' in window && /Android/i.test(navigator.userAgent);
    if (!isAndroidTauri) return;

    let active = true;
    let processing = false;
    let queuedDuringProcessing = false;
    const processIncomingPdfs = async () => {
      if (processing) {
        queuedDuringProcessing = true;
        return;
      }
      processing = true;
      do {
        queuedDuringProcessing = false;
        const uris = drainIncomingPdfUris();
        for (const uri of uris) {
          if (!active) break;
          const fileName = incomingPdfFilename(uri);
          setOpeningExternalPdfs((current) => [...current, fileName]);
          try {
            const { readFile } = await import('@tauri-apps/plugin-fs');
            const bytes = await readFile(uri);
            if (!active) break;
            const file = new File([bytes], fileName, { type: 'application/pdf' });
            await importFilesRef.current([file], { openAfterImport: true });
          } catch {
            toast({
              title: t('تعذر فتح ملف PDF', 'Could not open PDF'),
              description: t('تعذر قراءة الملف المحدد. أعد فتحه من مدير الملفات.', 'The selected file could not be read. Try opening it again from your file manager.'),
              variant: 'destructive',
            });
          } finally {
            if (active) {
              setOpeningExternalPdfs((current) => {
                const index = current.indexOf(fileName);
                return index < 0 ? current : [...current.slice(0, index), ...current.slice(index + 1)];
              });
            }
          }
        }
      } while (active && queuedDuringProcessing);
      processing = false;
    };

    const unsubscribe = subscribeToIncomingPdfUris(() => { void processIncomingPdfs(); });
    void processIncomingPdfs();
    return () => {
      active = false;
      unsubscribe();
    };
  }, [t, toast]);

  const importImages = async (files: File[]) => {
    if (!files.length) return;
    let imported = 0;
    for (const file of files) {
      setImporting((current) => [...current, file.name]);
      let bitmap: ImageBitmap | null = null;
      try {
        if (!file.type.startsWith('image/')) throw new Error(t('اختر صورة بصيغة مدعومة', 'Choose a supported image file'));
        if (file.size > 40 * 1024 * 1024) throw new Error(t('حجم الصورة أكبر من الحد الآمن (40 ميجابايت)', 'Image exceeds the safe 40 MB limit'));
        bitmap = await createImageBitmap(file);
        if (!bitmap.width || !bitmap.height) throw new Error(t('تعذر قراءة أبعاد الصورة', 'Could not read image dimensions'));
        const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
        const pageWidth = Math.max(1, Math.round(bitmap.width * scale));
        const pageHeight = Math.max(1, Math.round(bitmap.height * scale));
        const thumbScale = Math.min(1, 360 / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(bitmap.width * thumbScale));
        canvas.height = Math.max(1, Math.round(bitmap.height * thumbScale));
        const context = canvas.getContext('2d');
        if (!context) throw new Error(t('تعذر تجهيز معاينة الصورة', 'Could not prepare an image preview'));
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const thumbnail = canvas.toDataURL('image/jpeg', 0.78);
        const id = uid();
        const now = Date.now();
        const title = file.name.replace(/\.[^.]+$/, '') || t('صورة', 'Image');
        await createDoc({
          id, kind: 'note', title, createdAt: now, updatedAt: now, openedAt: null,
          favorite: false, folderId: scope === 'library' ? folderId : null, pageCount: 1,
          size: file.size, thumbnail, lastPage: 1, paper: 'plain', imageNote: true, pageWidth, pageHeight,
        }, file);
        imported++;
      } catch (error) {
        toast({
          title: `${t('تعذر استيراد الصورة', 'Could not import image')}: ${file.name}`,
          description: (error as Error).message || t('الصيغة غير مدعومة', 'Unsupported image format'),
          variant: 'destructive',
        });
      } finally {
        bitmap?.close();
        setImporting((current) => {
          const index = current.indexOf(file.name);
          return index < 0 ? current : [...current.slice(0, index), ...current.slice(index + 1)];
        });
      }
    }
    if (imported) toast({
      title: imported === 1 ? t('تم استيراد الصورة', 'Image imported') : t(`تم استيراد ${imported} صور`, `${imported} images imported`),
      description: t('أصبحت دفترًا محليًا مستقلًا ويمكنك الكتابة فوقها.', 'Saved locally as an independent annotation page.'),
    });
  };

  const createNote = async (title: string, paper: PaperStyle) => {
    const now = Date.now();
    const id = uid();
    await createDoc({ id, kind: 'note', title, createdAt: now, updatedAt: now, openedAt: null, favorite: false, folderId: scope === 'library' ? folderId : null, pageCount: 1, size: 0, thumbnail: null, lastPage: 1, paper });
    openDocument(id);
  };

  const createSample = async () => {
    const now = Date.now();
    const id = uid();
    const ink = '#13213a', petrol = '#0f6e73', gold = '#c9a03f', red = '#b5462e';
    const txt = (x: number, y: number, text: string, size: number, color = ink): AnnObj => ({ id: uid(), type: 'text', x, y, text, size, color, width: 470 });
    const page1: AnnObj[] = [
      txt(60, 52, 'دفتر تجريبي مدمج — جرّب الأدوات هنا', 24, petrol),
      txt(60, 100, 'كل ما تراه على هذه الصفحة عناصر قابلة للتحديد والتحريك والحذف.\nاختر أداة التحديد (S) ثم ارسم لاسو حول أي عنصر.', 13),
      txt(60, 180, 'حل المعادلة:  x² − 5x + 6 = 0', 18),
      txt(60, 220, '(x − 2)(x − 3) = 0   ⇐   x = 2  أو  x = 3', 18, petrol),
      { id: uid(), type: 'rect', x1: 50, y1: 210, x2: 545, y2: 258, color: gold, width: 2 },
      { id: uid(), type: 'arrow', x1: 470, y1: 300, x2: 420, y2: 255, color: red, width: 2.2 },
      txt(300, 300, 'تحقق بالتعويض في الآلة الحاسبة', 12, red),
      { id: uid(), type: 'highlight', points: [62, 192, 300, 192], color: '#f2d43b', width: 16 },
      { id: uid(), type: 'ellipse', x1: 60, y1: 380, x2: 250, y2: 520, color: petrol, width: 2 },
      { id: uid(), type: 'line', x1: 155, y1: 450, x2: 250, y2: 450, color: ink, width: 1.6 },
      txt(270, 438, 'نق = نصف القطر', 13),
      txt(60, 600, 'اضغط W للانتقال إلى السبورة البيضاء، ثم W للعودة.\nالتعليقات تُحفظ تلقائياً على هذا الجهاز.', 13, petrol),
    ];
    await createDoc(
      { id, kind: 'note', title: t('دفتر تجريبي مدمج', 'Built-in sample notebook'), createdAt: now, updatedAt: now, openedAt: null, favorite: false, folderId: null, pageCount: 2, size: 0, thumbnail: null, lastPage: 1, paper: 'grid', sample: true },
      undefined,
      [[annKey(id, 'page', 1), page1]],
    );
    openDocument(id);
  };

  const toggleFav = (d: DocMeta) => updateDoc(d.id, { favorite: !d.favorite }).catch((e) => toast({ title: (e as Error).message, variant: 'destructive' }));
  const moveTo = (d: DocMeta, fid: string | null) => updateDoc(d.id, { folderId: fid }).then(() => toast({ title: fid ? t('نُقل الملف إلى المجلد', 'Moved to folder') : t('نُقل إلى المكتبة الرئيسية', 'Moved to library root') })).catch((e) => toast({ title: (e as Error).message, variant: 'destructive' }));
  const createFolderFromDrop = async (first: DocMeta, second: DocMeta) => {
    if ((first.kind !== 'pdf' && first.kind !== 'pptx') || (second.kind !== 'pdf' && second.kind !== 'pptx') || first.id === second.id) return;
    const parentId = second.folderId;
    const baseName = second.title.replace(/\.(pdf|pptx)$/i, '').trim().slice(0, 48) || t('ملفات مجمّعة', 'Grouped documents');
    let name = baseName;
    let suffix = 2;
    while (folders.some((folder) => (folder.parentId ?? null) === parentId && normalizeLibrarySearchText(folder.name) === normalizeLibrarySearchText(name))) {
      name = `${baseName} (${suffix++})`;
    }
    const folder: Folder = { id: uid(), name, createdAt: Date.now(), parentId };
    try {
      await createFolderWithDocs(folder, [first.id, second.id]);
      toast({ title: t('تم إنشاء مجلد ونقل الملفين', 'Folder created with both documents'), description: name });
    } catch (e) { toast({ title: (e as Error).message, variant: 'destructive' }); }
  };
  const handleDocDrop = (e: React.DragEvent, target: DocMeta) => {
    const sourceId = e.dataTransfer.getData('application/x-aew-document') || draggedDocId.current;
    if (!sourceId) return;
    e.preventDefault(); e.stopPropagation(); setDropTarget(null); draggedDocId.current = null;
    const source = docs.find((d) => d.id === sourceId);
    if (source && source.id !== target.id) void createFolderFromDrop(source, target);
  };
  const handleFolderDrop = (e: React.DragEvent, target: Folder) => {
    const sourceId = e.dataTransfer.getData('application/x-aew-document') || draggedDocId.current;
    if (!sourceId) return;
    e.preventDefault(); e.stopPropagation(); setDropTarget(null); draggedDocId.current = null;
    const source = docs.find((d) => d.id === sourceId);
    if (source && (source.kind === 'pdf' || source.kind === 'pptx')) moveTo(source, target.id);
  };

  /* ---------- drag & drop ---------- */
  const onDragEnter = (e: React.DragEvent) => { if (!e.dataTransfer.types.includes('Files')) return; e.preventDefault(); setDragging(true); };
  const onDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    const nextTarget = e.relatedTarget;
    if (nextTarget instanceof Node && e.currentTarget.contains(nextTarget)) return;
    setDragging(false);
  };
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault(); setDragging(false);
    importFiles(Array.from(e.dataTransfer.files));
  };

  const heading = scope === 'workspaces' ? t('مساحات العمل', 'Workspaces') : query.trim() ? t('نتائج البحث', 'Search results') : activeFolder ? activeFolder.name : scope === 'favorites' ? t('المفضلة', 'Favorites') : scope === 'recent' ? t('آخر ما فتحت', 'Recent') : kind === 'folders' ? t('المجلدات', 'Folders') : t('مكتبتي', 'My library');
  const showFolderGrid = kind === 'folders' && !query.trim();
  const isEmptyLibrary = scope !== 'workspaces' && !loading && !error && docs.length === 0 && folders.length === 0;
  const [recoverySnapshot, setRecoverySnapshot] = useState<{ id: string; createdAt: number; docCount: number; annotationPages: number } | null>(null);
  const [recoveryConfirm, setRecoveryConfirm] = useState(false);
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  // An empty library is exactly when a snapshot is worth surfacing: look for one
  // instead of leaving the restore hidden in Settings.
  useEffect(() => {
    if (!isEmptyLibrary) { setRecoverySnapshot(null); setRecoveryConfirm(false); return; }
    let alive = true;
    listAutoBackupMetas()
      .then((metas) => {
        if (!alive) return;
        const newest = [...metas].sort((a, b) => b.createdAt - a.createdAt)[0] ?? null;
        setRecoverySnapshot(newest ? { id: newest.id, createdAt: newest.createdAt, docCount: newest.docCount, annotationPages: newest.annotationPages } : null);
      })
      .catch(() => { if (alive) setRecoverySnapshot(null); });
    return () => { alive = false; };
  }, [isEmptyLibrary]);
  const restoreRecoverySnapshot = async () => {
    if (!recoverySnapshot) return;
    setRecoveryBusy(true);
    try {
      const result = await restoreAutoBackupSnapshot(recoverySnapshot.id);
      toast({
        title: t('تمت استعادة النسخة التلقائية', 'Automatic snapshot restored'),
        description: result.missingDocs > 0
          ? t(`استُعيدت ${result.restoredPages} صفحة، و${result.missingDocs} ملف في النسخة لم يعد موجودًا في المكتبة`, `${result.restoredPages} pages restored; ${result.missingDocs} files in the snapshot are no longer in the library`)
          : t(`استُعيدت ${result.restoredPages} صفحة في ${result.restoredDocs} ملف`, `${result.restoredPages} pages in ${result.restoredDocs} files restored`),
      });
      setRecoveryConfirm(false);
      await reload();
    } catch (error) {
      toast({ title: t('تعذرت استعادة النسخة', 'Could not restore the snapshot'), description: (error as Error).message, variant: 'destructive' });
    } finally {
      setRecoveryBusy(false);
    }
  };

  return (
    <div
      className="grain aew-app-wallpaper-surface h-[100dvh] overflow-hidden flex bg-background"
      onDragEnter={onDragEnter}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <input ref={fileRef} data-testid="input-file" type="file" accept="application/pdf,.pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation,.pptx" multiple className="hidden" onChange={(e) => { importFiles(Array.from(e.target.files ?? [])); e.target.value = ''; }} />
      <input ref={pdfRef} data-testid="input-pdf-only" type="file" accept="application/pdf,.pdf" multiple className="hidden" onChange={(e) => { importFiles(Array.from(e.target.files ?? [])); e.target.value = ''; }} />
      <input ref={pptxRef} data-testid="input-pptx-only" type="file" accept="application/vnd.openxmlformats-officedocument.presentationml.presentation,.pptx" multiple className="hidden" onChange={(e) => { importFiles(Array.from(e.target.files ?? [])); e.target.value = ''; }} />
      <input ref={imageRef} data-testid="input-image-only" type="file" accept="image/*" multiple className="hidden" onChange={(e) => { void importImages(Array.from(e.target.files ?? [])); e.target.value = ''; }} />
      <AiAssistantPicker
        open={assistantPickerOpen}
        onOpenChange={setAssistantPickerOpen}
        onSelect={(site) => { void openAssistantSite(site); }}
        onManage={() => navigate('/settings?section=ai-assistants&from=%2F')}
      />

      {/* Sidebar */}
      <aside
        data-testid="library-sidebar"
        data-collapsed={sidebarCollapsed}
        aria-label={t('القائمة الجانبية', 'Sidebar')}
        className={cn(
          'hidden md:flex shrink-0 flex-col bg-sidebar border-e border-sidebar-border h-full z-10 transition-[width] duration-200',
          sidebarCollapsed ? 'w-[68px]' : 'w-[268px]',
        )}
      >
        <div className={cn('shrink-0 py-3 flex items-center gap-3', sidebarCollapsed ? 'justify-center px-2' : 'px-5')}>
          {!sidebarCollapsed && <>
            <BrandMark className="size-10 shrink-0" />
            <div className="min-w-0">
              <div className="font-display text-[19px] leading-tight">استوديو ابوالوفا</div>
              <div dir="ltr" className="text-[10.5px] tracking-[0.18em] uppercase text-muted-foreground text-end">Abu El Wafa Studio</div>
            </div>
          </>}
          <button
            type="button"
            data-testid="button-toggle-library-sidebar"
            aria-label={sidebarCollapsed ? t('توسيع القائمة الجانبية', 'Expand sidebar') : t('طي القائمة الجانبية', 'Collapse sidebar')}
            aria-expanded={!sidebarCollapsed}
            title={sidebarCollapsed ? t('توسيع القائمة الجانبية', 'Expand sidebar') : t('طي القائمة الجانبية', 'Collapse sidebar')}
            onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
            className={cn('grid size-10 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', !sidebarCollapsed && 'ms-auto')}
          >
            <Menu aria-hidden="true" className="size-5" />
          </button>
        </div>
        <div data-testid="library-sidebar-scroll" className="min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y">
        <nav className="px-3 space-y-0.5">
          <NavItem collapsed={sidebarCollapsed} testId="nav-library" icon={LibraryIcon} ar="المكتبة" en="Library" active={scope === 'library' && !folderId && kind !== 'folders'} count={docs.length} onClick={() => { setScope('library'); setFolderId(null); setKind('all'); }} />
          <NavItem collapsed={sidebarCollapsed} testId="nav-favorites" icon={Star} ar="المفضلة" en="Favorites" active={scope === 'favorites'} count={favoriteCount} onClick={() => { setScope('favorites'); setFolderId(null); if (kind === 'folders') setKind('all'); }} />
          <NavItem collapsed={sidebarCollapsed} testId="nav-recent" icon={Clock} ar="الأخيرة" en="Recent" active={scope === 'recent'} count={recentCount} onClick={() => { setScope('recent'); setFolderId(null); if (kind === 'folders') setKind('all'); }} />
          <NavItem collapsed={sidebarCollapsed} testId="nav-workspaces" icon={Layers} ar="مساحات العمل" en="Workspaces" active={scope === 'workspaces'} onClick={() => { setScope('workspaces'); setFolderId(null); setKind('all'); setQuery(''); }} />
        </nav>

        <div className={cn('mt-4 mb-1', sidebarCollapsed ? 'mx-3 border-t border-sidebar-border' : 'px-5 text-[11px] uppercase tracking-wider text-muted-foreground')}>
          {!sidebarCollapsed && <L ar="التطبيقات والأدوات" en="Apps and tools" inline />}
        </div>
        <nav aria-label={t('التطبيقات والأدوات', 'Apps and tools')} className="px-3 space-y-0.5">
          <SidebarAction testId="button-open-scientific-library" icon={LibraryIcon} ar="المكتبة العلمية" en="Scientific library" collapsed={sidebarCollapsed} onClick={() => navigate('/scientific-library')} />
          <SidebarAction testId="button-open-ai-assistants" icon={Sparkles} ar="مساعدو الذكاء الاصطناعي" en="AI assistants" collapsed={sidebarCollapsed} onClick={openAssistantHub} />
          <SidebarAction testId="button-open-local-sync" icon={ArrowDownUp} ar="مزامنة الملفات" en="Local file sync" collapsed={sidebarCollapsed} onClick={() => navigate('/local-sync')} />
          <SidebarAction testId="button-open-circuit-simulator" icon={Zap} ar="مختبر الدوائر" en="Circuit lab" collapsed={sidebarCollapsed} onClick={() => navigate('/circuit-simulator?from=%2F')} />
          <SidebarAction testId="button-open-astronomy-simulator" icon={Sparkles} ar="مختبر الفلك" en="Astronomy lab" collapsed={sidebarCollapsed} onClick={() => navigate('/astronomy-simulator?from=%2F')} />
          <SidebarAction testId="button-calculator" icon={CalcIcon} ar="الحاسبة" en="Calculator" collapsed={sidebarCollapsed} active={calc.open} onClick={calc.toggle} />
          <SidebarAction testId="button-new-note" icon={PenLine} ar="ملاحظة جديدة" en="New note" collapsed={sidebarCollapsed} onClick={() => setNoteOpen(true)} />
          <SidebarAction testId="button-import-pdf" icon={Upload} ar="استيراد PDF أو PPTX" en="Import PDF or PPTX" collapsed={sidebarCollapsed} prominent onClick={() => fileRef.current?.click()} />
        </nav>

        <div className={cn('mt-4 flex items-center text-[11px] uppercase tracking-wider text-muted-foreground', sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-5')}>
          {!sidebarCollapsed && <L ar="المجلدات" en="Folders" inline />}
          <button
            type="button"
            data-testid="button-sidebar-new-folder"
            aria-label={t('مجلد جديد', 'New folder')}
            onClick={() => setFolderDialog({ mode: 'create' })}
            className="grid size-8 place-items-center rounded-lg hover:bg-sidebar-accent hover:text-foreground"
            title={t('مجلد جديد', 'New folder')}
          ><FolderPlus className="size-4" /></button>
        </div>
        <div className="mt-1.5 space-y-0.5 px-3 pb-3">
          {folders.length === 0 && !sidebarCollapsed && <p className="px-2 py-2 text-xs text-muted-foreground/80 leading-relaxed">{t('رتّب كتبك حسب المادة: رياضيات، فيزياء، كيمياء…', 'Group books by subject.')}</p>}
          {folders.map((f) => (
            <div key={f.id} onDragOver={(e) => { if (e.dataTransfer.types.includes('application/x-aew-document')) { e.preventDefault(); setDropTarget(`folder-${f.id}`); } }}
              onDragLeave={() => setDropTarget(null)} onDrop={(e) => handleFolderDrop(e, f)}
              className={cn('group flex items-center rounded-lg transition-colors', folderId === f.id ? 'bg-sidebar-accent' : 'hover:bg-sidebar-accent/60', dropTarget === `folder-${f.id}` && 'ring-2 ring-[hsl(var(--gold))]')}>
              <button
                data-testid={`nav-folder-${f.id}`}
                aria-label={f.name}
                title={f.name}
                onClick={() => openFolder(f.id)}
                style={sidebarCollapsed ? undefined : { paddingInlineStart: `${10 + (folderDepths.get(f.id) ?? 0) * 14}px` }}
                className={cn('flex-1 min-w-0 flex items-center gap-2.5 pe-2.5 h-9 text-sm', sidebarCollapsed && 'justify-center px-0')}
              >
                {folderId === f.id ? <FolderOpen className="size-4 text-[hsl(var(--gold))]" /> : <FolderIcon className="size-4 text-muted-foreground" />}
                {!sidebarCollapsed && <>
                  <span className="truncate">{f.name}</span>
                  <span className="ms-auto text-[11px] text-muted-foreground font-mono-num">{folderCounts.get(f.id) ?? 0}</span>
                </>}
              </button>
              {!sidebarCollapsed && <FolderMenu folder={f} onRename={() => setFolderDialog({ mode: 'rename', folder: f })} onDelete={() => requestDeleteFolder(f)} />}
            </div>
          ))}
        </div>
        </div>
        <div className="shrink-0 p-3 border-t border-sidebar-border space-y-2">
          {!sidebarCollapsed && <LocalStatus />}
          {sidebarCollapsed && <div className="flex justify-center py-1 text-muted-foreground" title={t('محفوظ على هذا الجهاز', 'Stored on this device')}><HardDrive className="size-4" /></div>}
          <SidebarAction testId="button-open-settings" icon={Settings} ar="الإعدادات" en="Settings" collapsed={sidebarCollapsed} onClick={() => navigate('/settings?section=general&from=%2F')} />
        </div>
      </aside>

      {/* Main */}
      <main className="library-main relative flex flex-1 flex-col min-w-0 min-h-0 h-full overflow-hidden z-[2]">
        {/* mobile brand bar */}
        <div className="md:hidden shrink-0 flex items-center gap-2 px-4 h-14 border-b border-border bg-sidebar">
          <BrandMark className="size-8" />
          <span className="font-display text-lg">استوديو ابوالوفا</span>
          <div className="ms-auto flex gap-1">
            <button type="button" data-testid="button-main-library-mobile" onClick={goToMainLibrary}
              aria-label={t('العودة إلى القائمة الرئيسية', 'Back to main library')}
              title={t('العودة إلى القائمة الرئيسية', 'Back to main library')}
              className="p-2 rounded-lg hover:bg-secondary"><ArrowLeft className="size-4 rtl:rotate-180" /></button>
            <DropdownMenu dir={language === 'en' ? 'ltr' : 'rtl'}>
              <DropdownMenuTrigger asChild>
                <button type="button" data-testid="button-library-apps-mobile" aria-label={t('التطبيقات والأدوات', 'Apps and tools')} title={t('التطبيقات والأدوات', 'Apps and tools')} className="p-2 rounded-lg hover:bg-secondary">
                  <MoreHorizontal className="size-5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>{t('التطبيقات والأدوات', 'Apps and tools')}</DropdownMenuLabel>
                <DropdownMenuItem onSelect={() => navigate('/scientific-library')}><LibraryIcon className="size-4" /><L ar="المكتبة العلمية" en="Scientific library" inline /></DropdownMenuItem>
                <DropdownMenuItem data-testid="button-open-ai-assistants-mobile" onSelect={openAssistantHub}><Sparkles className="size-4" /><L ar="مساعدو الذكاء الاصطناعي" en="AI assistants" inline /></DropdownMenuItem>
                <DropdownMenuItem onSelect={() => navigate('/local-sync')}><ArrowDownUp className="size-4" /><L ar="مزامنة الملفات" en="Local file sync" inline /></DropdownMenuItem>
                <DropdownMenuItem onSelect={() => navigate('/circuit-simulator?from=%2F')}><Zap className="size-4" /><L ar="مختبر الدوائر" en="Circuit lab" inline /></DropdownMenuItem>
                <DropdownMenuItem onSelect={() => navigate('/astronomy-simulator?from=%2F')}><Sparkles className="size-4" /><L ar="مختبر الفلك" en="Astronomy lab" inline /></DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem data-testid="button-calculator-mobile" onSelect={calc.toggle}><CalcIcon className="size-4" /><L ar="الحاسبة" en="Calculator" inline /></DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setNoteOpen(true)}><PenLine className="size-4" /><L ar="ملاحظة جديدة" en="New note" inline /></DropdownMenuItem>
                <DropdownMenuItem onSelect={() => fileRef.current?.click()}><Upload className="size-4" /><L ar="استيراد PDF أو PPTX" en="Import PDF or PPTX" inline /></DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <button data-testid="button-settings-mobile" aria-label={t('الإعدادات', 'Settings')} title={t('الإعدادات', 'Settings')} onClick={() => navigate('/settings?section=general&from=%2F')} className="p-2 rounded-lg hover:bg-secondary"><Settings className="size-5" /></button>
          </div>
        </div>

        <div data-testid="library-header-shell" className="shrink-0 px-4 md:px-10 pt-6 md:pt-9">
        <div className="max-w-[1500px]">
          <header className="mb-5 flex flex-wrap items-center gap-x-2.5 gap-y-3 lg:flex-nowrap">
            <div className={cn('min-w-0 max-w-full', scope === 'library' && !activeFolder && !query.trim() ? 'w-[7rem] flex-none' : 'min-w-[10rem] flex-1')}>
              {(canGoBack || activeFolder) && <div className="mb-1 flex min-w-0 items-center gap-2">
                {canGoBack && <button type="button" data-testid="button-library-back" onClick={goBack}
                  aria-label={t('رجوع', 'Back')} title={t('رجوع', 'Back')}
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-border bg-card px-2.5 text-xs font-medium text-foreground shadow-sm hover:bg-secondary">
                  <ArrowLeft className="size-3.5 rtl:rotate-180" /><L ar="رجوع" en="Back" inline />
                </button>}
                {activeFolder && <nav aria-label={t('مسار المجلد', 'Folder path')} className="flex min-w-0 items-center gap-1.5 overflow-x-auto text-xs text-muted-foreground">
                  <button type="button" data-testid="button-breadcrumb-library" onClick={() => openFolder(null, 'folders')} className="shrink-0 hover:text-foreground">{t('المكتبة', 'Library')}</button>
                  {folderPath.map((part, index) => <span key={part.id} className="inline-flex shrink-0 items-center gap-1.5">
                    <ChevronRight aria-hidden="true" className="size-3 rtl:rotate-180" />
                    <button type="button" data-testid={`button-breadcrumb-folder-${part.id}`} onClick={() => openFolder(part.id)}
                      aria-current={index === folderPath.length - 1 ? 'page' : undefined}
                      className={cn('hover:text-foreground', index === folderPath.length - 1 && 'text-foreground font-medium')}>{part.name}</button>
                  </span>)}
                </nav>}
              </div>}
              <h1 data-testid="text-view-title" className="truncate font-display text-3xl leading-[1.15]">{heading}</h1>
              <p className="mt-1 text-xs text-muted-foreground">
              {scope === 'workspaces' ? t('حفظ محلي لترتيب اللوحات ومواقع القراءة', 'Local saves of pane layout and reading positions') : showFolderGrid ? t(`${(childFolders.get(folderId) ?? []).length} مجلدات`, `${(childFolders.get(folderId) ?? []).length} folders`) : t(`${visible.length} من ${docs.length} ملفات`, `${visible.length} of ${docs.length} files`)}
              </p>
            </div>
            {scope !== 'workspaces' && <div data-testid="library-kind-filters" className="flex w-full min-w-0 max-w-full flex-wrap items-center gap-2 sm:w-auto lg:w-auto lg:shrink-0">
              <div className="flex w-fit max-w-full flex-nowrap overflow-x-auto rounded-xl border border-border bg-card p-1 scrollbar-none">
                {([['all', 'الكل', 'All', LayoutGrid], ['pdf', 'PDF', 'PDF', FileText], ['pptx', 'عروض PPTX', 'PPTX', Presentation], ['note', 'ملاحظات', 'Notes', PenLine], ['folders', 'مجلدات', 'Folders', FolderIcon]] as const).map(([id, a, e, Icon]) => (
                  <button key={id} data-testid={`filter-${id}`} onClick={() => { setKind(id); if (id === 'all' || id === 'folders' || id === 'pdf') { setFolderId(null); setScope('library'); } }}
                    className={cn('flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2 text-xs transition-colors sm:px-2.5', kind === id ? 'bg-secondary text-foreground shadow-sm' : 'text-muted-foreground hover:bg-secondary/70 hover:text-foreground')}>
                    <Icon className="size-3.5 shrink-0" /><L ar={a} en={e} inline />
                  </button>
                ))}
              </div>
            </div>}
            {scope !== 'workspaces' && <>
              <div data-testid="library-search-control" className="relative min-w-[8rem] max-w-[18rem] grow shrink basis-40 lg:min-w-0 lg:basis-28 xl:basis-40">
                <Search className="absolute start-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                <input data-testid="input-search" aria-label={t('البحث في الملفات والمجلدات', 'Search documents and folders')} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('ابحث باسم الملف أو المجلد…', 'Search by file or folder name…')}
                  className="w-full h-10 rounded-xl bg-card border border-border ps-9 pe-9 text-sm outline-none focus:border-ring transition-colors placeholder:text-muted-foreground" />
                {query && <button data-testid="button-clear-search" aria-label={t('مسح البحث', 'Clear search')} onClick={() => setQuery('')} className="absolute end-2 top-1/2 -translate-y-1/2 p-1 rounded hover:bg-secondary"><X className="size-3.5" /></button>}
              </div>
              {scope !== 'recent' && !showFolderGrid && (
                <DropdownMenu dir="rtl">
                  <DropdownMenuTrigger asChild>
                    <button data-testid="button-sort" className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-border px-2.5 text-sm hover:bg-secondary"><ArrowDownUp className="size-4 shrink-0" />{t('ترتيب', 'Sort')}</button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuLabel>{t('ترتيب حسب', 'Sort by')}</DropdownMenuLabel>
                    <DropdownMenuRadioGroup value={sort} onValueChange={(v) => setSort(v as Sort)}>
                      <DropdownMenuRadioItem value="opened">{t('آخر فتح', 'Last opened')}</DropdownMenuRadioItem>
                      <DropdownMenuRadioItem value="updated">{t('آخر تعديل', 'Last edited')}</DropdownMenuRadioItem>
                      <DropdownMenuRadioItem value="created">{t('تاريخ الإضافة', 'Date added')}</DropdownMenuRadioItem>
                      <DropdownMenuRadioItem value="name">{t('الاسم', 'Name')}</DropdownMenuRadioItem>
                      <DropdownMenuRadioItem value="size">{t('الحجم', 'Size')}</DropdownMenuRadioItem>
                    </DropdownMenuRadioGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </>}
            <div className="flex flex-wrap items-center gap-2">
              {activeFolder && !query.trim() && <button data-testid="button-new-child-folder" onClick={() => setFolderDialog({ mode: 'create' })} className="h-10 px-3 rounded-lg flex items-center gap-2 text-sm border border-border hover:bg-secondary"><FolderPlus className="size-4" /><L ar="مجلد فرعي" en="Subfolder" inline /></button>}
            </div>
          </header>

          {/* Toolbar */}
          {scope !== 'workspaces' && <div className="md:hidden flex gap-1.5 w-full overflow-x-auto mb-7">
              {([['library', 'الكل', LibraryIcon], ['favorites', 'المفضلة', Star], ['recent', 'الأخيرة', Clock], ['workspaces', 'مساحات العمل', Layers]] as const).map(([id, a, Icon]) => (
                <button key={id} data-testid={`scope-${id}`} onClick={() => { setScope(id); setFolderId(null); if (id === 'workspaces') { setKind('all'); setQuery(''); } }} className={cn('h-8 px-3 rounded-full text-xs flex items-center gap-1.5 border shrink-0', scope === id ? 'border-[hsl(var(--gold))] text-[hsl(var(--gold))]' : 'border-border text-muted-foreground')}>
                  <Icon className="size-3.5" />{a}
                </button>
              ))}
              {folders.map((f) => (
                <button key={f.id} onClick={() => openFolder(f.id)} className={cn('h-8 px-3 rounded-full text-xs flex items-center gap-1.5 border shrink-0', folderId === f.id ? 'border-[hsl(var(--gold))] text-[hsl(var(--gold))]' : 'border-border text-muted-foreground')}>
                  <FolderIcon className="size-3.5" />{f.name}
                </button>
              ))}
          </div>}

          {activeImportNames.length > 0 && (
            <div data-testid="status-importing" className="mb-6 rounded-xl border border-[hsl(var(--petrol)/.28)] bg-[hsl(var(--petrol)/.08)] px-4 py-3 flex items-center gap-3 text-sm rise">
              <Loader2 className="size-4 animate-spin theme-accent-icon" />
              <div className="min-w-0 flex-1">
                <span>{openingExternalPdfs.length > 0
                  ? t('جارٍ استلام ملف PDF وفتحه…', 'Receiving and opening PDF…')
                  : t('جارٍ قراءة الملف وتجهيز الصورة المصغّرة…', 'Reading file & rendering thumbnail…')}</span>
                {openingExternalPdfs.length > 0 && (
                  <span className="block text-xs text-muted-foreground">
                    {t('قد يستغرق الملف الكبير وقتًا؛ اترك التطبيق مفتوحًا.', 'Large files take longer; keep the app open.')}
                  </span>
                )}
              </div>
              <span className="text-muted-foreground truncate">{activeImportNames[0]}{activeImportNames.length > 1 ? ` (+${activeImportNames.length - 1})` : ''}</span>
            </div>
          )}
          {scope === 'library' && (kind === 'folders' || folderId) && (
            <p className="mb-5 flex items-center gap-2 text-xs text-muted-foreground">
              <HardDrive className="size-3.5 shrink-0" />
              <L ar="المجلدات تنظيم افتراضي؛ الملفات الأصلية وتعليقاتها لا تُنسخ ولا تُحذف عند النقل." en="Folders are virtual; moving a document never copies or deletes its original data or annotations." inline />
            </p>
          )}

        </div>
        </div>

        <div data-testid="library-content-scroll" className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y">
        <div className="px-4 md:px-10 pt-2 pb-16 max-w-[1500px]">
          <WorkspaceSnapshotsView
            active={scope === 'workspaces'}
            ready={!loading && !error}
            documents={docs}
            onImportReplacement={async (file) => (await importFiles([file]))[0] ?? null}
          />

          {scope === 'workspaces' ? null : error ? (
            <div className="rounded-2xl border border-[hsl(5_45%_30%)] p-8 text-center max-w-lg mx-auto">
              <AlertTriangle className="mx-auto size-8 text-destructive mb-3" />
              <p className="font-semibold mb-1">{t('تعذر فتح المكتبة المحلية', 'Could not open local library')}</p>
              <p data-testid="text-library-error" className="text-sm text-muted-foreground mb-5">{error}</p>
              <button data-testid="button-retry-library" onClick={() => { resetDbConnection(); void reload(); }} className="h-9 px-4 rounded-lg bg-secondary inline-flex items-center gap-2 text-sm"><RotateCcw className="size-4" />{t('إعادة المحاولة', 'Retry')}</button>
            </div>
          ) : loading ? (
            <Grid>{Array.from({ length: 8 }).map((_, i) => <div key={i} className="rounded-xl bg-card border border-border overflow-hidden"><div className="aspect-[3/4] shimmer bg-muted" /><div className="p-3 space-y-2"><div className="h-3 w-3/4 rounded bg-secondary" /><div className="h-2.5 w-1/2 rounded bg-secondary" /></div></div>)}</Grid>
          ) : isEmptyLibrary ? (
            <div className="space-y-4">
              {recoverySnapshot && (
                <div data-testid="banner-empty-library-recovery" className="rounded-2xl border border-[hsl(184_40%_35%)] bg-card p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="font-semibold text-sm">{t('توجد نسخة تلقائية من مكتبتك', 'An automatic snapshot of your library exists')}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {t(
                        `${new Date(recoverySnapshot.createdAt).toLocaleString('ar-EG')} · ${recoverySnapshot.docCount} ملف · ${recoverySnapshot.annotationPages} صفحة`,
                        `${new Date(recoverySnapshot.createdAt).toLocaleString('en-GB')} · ${recoverySnapshot.docCount} files · ${recoverySnapshot.annotationPages} pages`,
                      )}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {recoveryConfirm ? (
                      <>
                        <button data-testid="button-cancel-restore-empty-library" onClick={() => setRecoveryConfirm(false)} disabled={recoveryBusy} className="h-9 px-3 rounded-lg bg-secondary text-sm">{t('إلغاء', 'Cancel')}</button>
                        <button data-testid="button-confirm-restore-empty-library" onClick={restoreRecoverySnapshot} disabled={recoveryBusy} className="h-9 px-4 rounded-lg bg-primary text-primary-foreground text-sm">{t('تأكيد الاستعادة', 'Confirm restore')}</button>
                      </>
                    ) : (
                      <button data-testid="button-restore-empty-library" onClick={() => setRecoveryConfirm(true)} className="h-9 px-4 rounded-lg bg-primary text-primary-foreground inline-flex items-center gap-2 text-sm"><RotateCcw className="size-4" />{t('استعادة النسخة', 'Restore snapshot')}</button>
                    )}
                  </div>
                </div>
              )}
              <EmptyLibrary onImport={() => fileRef.current?.click()} onNote={() => setNoteOpen(true)} onSample={createSample} />
            </div>
          ) : showFolderGrid ? (
            <FolderGrid>
              <button data-testid="button-new-folder" onClick={() => setFolderDialog({ mode: 'create' })} className="rounded-xl border border-dashed border-input hover:border-[hsl(var(--gold))] hover:text-[hsl(var(--gold))] text-muted-foreground min-h-[120px] flex flex-col items-center justify-center gap-2 transition-colors">
                <FolderPlus className="size-6" /><L ar={folderId ? 'مجلد فرعي جديد' : 'مجلد جديد'} en={folderId ? 'New subfolder' : 'New folder'} />
              </button>
              {matchingChildFolders.map((f, i) => {
                const inside = folderPreviewDocs.get(f.id) ?? [];
                return (
                  <div key={f.id} data-preview-open={openFolderPreviewId === f.id} className={cn('group folder-hover-card relative rise', dropTarget === `folder-${f.id}` && 'rounded-xl ring-2 ring-[hsl(var(--gold))]')} style={{ animationDelay: `${i * 30}ms` }}
                    onDragOver={(e) => { if (e.dataTransfer.types.includes('application/x-aew-document')) { e.preventDefault(); setDropTarget(`folder-${f.id}`); } }}
                    onDragLeave={() => setDropTarget(null)} onDrop={(e) => handleFolderDrop(e, f)}>
                      <button data-testid={`card-folder-${f.id}`} onClick={() => openFolder(f.id)} className="w-full text-start rounded-xl bg-card border border-border p-2.5 pt-8 min-h-[132px] hover:border-[hsl(184_40%_35%)] transition-[box-shadow,border-color] duration-200">
                        <div data-testid={`folder-preview-${f.id}`} className="folder-preview-stack flex -space-x-4 space-x-reverse mb-2 h-12 w-full min-w-0 overflow-hidden">
                          {inside.length ? inside.map((d) => <MiniThumb key={d.id} doc={d} compact />) : <div className="size-12 rounded-lg grid place-items-center bg-secondary"><FolderIcon className="size-5 text-muted-foreground" /></div>}
                      </div>
                        <FolderNameMarquee name={f.name} />
                    </button>
                     <div className="absolute top-2 end-2 z-10 flex items-center gap-1 rounded-full border border-border/50 bg-card/90 px-1 shadow-sm backdrop-blur-sm">
                       <FolderMenu folder={f} onRename={() => setFolderDialog({ mode: 'rename', folder: f })} onDelete={() => requestDeleteFolder(f)} />
                       <button type="button" data-testid={`folder-count-${f.id}`} aria-expanded={openFolderPreviewId === f.id} aria-controls={inside.length ? `folder-preview-popup-${f.id}` : undefined} disabled={!inside.length} title={t('عرض ملفات المجلد', 'Show folder files')} onClick={(event) => { event.stopPropagation(); setOpenFolderPreviewId((current) => current === f.id ? null : f.id); }} className="whitespace-nowrap rounded px-1 text-[11px] text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:hover:bg-transparent">{t(`${folderCounts.get(f.id) ?? 0} ملفات`, `${folderCounts.get(f.id) ?? 0} files`)}</button>
                     </div>
                     <FolderPreviewPopup folderId={f.id} documents={inside} open={openFolderPreviewId === f.id} onOpen={openDocument} />
                  </div>
                );
              })}
            </FolderGrid>
          ) : (
            <>
              {scope === 'library' && kind === 'all' && !folderId && !query && recent.length > 0 && (
                <section className="mb-9">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h2 className="text-sm text-muted-foreground flex items-center gap-2"><BookOpen className="size-4 text-[hsl(var(--gold))]" /><L ar="تابع من حيث توقفت" en="Continue where you left off" inline /></h2>
                    <button
                      type="button"
                      data-testid="button-view-all-recent"
                      onClick={() => { setScope('recent'); setFolderId(null); setKind('all'); }}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Clock className="size-3.5" /><L ar="كل الملفات الأخيرة" en="All recent files" inline />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                    {recent.map((d) => (
                      <button key={d.id} data-testid={`card-recent-${d.id}`} onClick={() => openDocument(d.id)} className="group flex items-center gap-3 p-2.5 rounded-xl bg-card border border-border hover:border-[hsl(184_40%_35%)] text-start transition-colors">
                        <MiniThumb doc={d} />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium truncate">{d.title}</div>
                          <div className="text-[11px] text-muted-foreground truncate">{t(`صفحة ${d.lastPage} من ${d.pageCount}`, `Page ${d.lastPage}/${d.pageCount}`)} · {d.openedAt ? timeAgo(d.openedAt) : ''}{d.folderId ? ` · ${folderLabels.get(d.folderId) ?? ''}` : ''}</div>
                          <div className="mt-1.5 h-1 rounded-full bg-secondary overflow-hidden"><div className="h-full bg-[hsl(var(--gold))] origin-right" style={{ transform: `scaleX(${d.lastPage / d.pageCount})` }} /></div>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}
              {scope === 'library' && !query.trim() && (childFolders.get(folderId) ?? []).length > 0 && (
                <section className="mb-7" aria-label={t('المجلدات الفرعية', 'Subfolders')}>
                  <h2 className="mb-3 flex items-center gap-2 text-sm text-muted-foreground"><FolderIcon className="size-4 text-[hsl(var(--gold))]" /><L ar="مجلدات فرعية" en="Subfolders" inline /></h2>
                  <FolderGrid>
                    {(childFolders.get(folderId) ?? []).map((f) => {
                      const inside = folderPreviewDocs.get(f.id) ?? [];
                      return (
                      <div key={f.id} data-preview-open={openFolderPreviewId === f.id} className={cn('group folder-hover-card relative', dropTarget === `folder-${f.id}` && 'rounded-xl ring-2 ring-[hsl(var(--gold))]')}
                        onDragOver={(e) => { if (e.dataTransfer.types.includes('application/x-aew-document')) { e.preventDefault(); setDropTarget(`folder-${f.id}`); } }}
                        onDragLeave={() => setDropTarget(null)} onDrop={(e) => handleFolderDrop(e, f)}>
                          <button data-testid={`card-folder-${f.id}`} onClick={() => openFolder(f.id)} className="w-full text-start rounded-xl bg-card border border-border p-2.5 pt-8 min-h-[132px] hover:border-[hsl(184_40%_35%)] transition-[box-shadow,border-color] duration-200">
                            <div className="mb-2">
                              <div data-testid={`folder-preview-${f.id}`} className="folder-preview-stack flex -space-x-4 space-x-reverse h-12 w-full min-w-0 overflow-hidden">
                               {inside.length
                                  ? inside.map((doc) => <MiniThumb key={doc.id} doc={doc} compact />)
                                  : <span className="grid size-12 place-items-center rounded-lg bg-secondary text-[hsl(var(--gold))]"><FolderIcon className="size-5" /></span>}
                            </div>
                          </div>
                            <FolderNameMarquee name={f.name} />
                        </button>
                         <div className="absolute top-2 end-2 z-10 flex items-center gap-1 rounded-full border border-border/50 bg-card/90 px-1 shadow-sm backdrop-blur-sm">
                           <FolderMenu folder={f} onRename={() => setFolderDialog({ mode: 'rename', folder: f })} onDelete={() => requestDeleteFolder(f)} />
                           <button type="button" data-testid={`folder-count-${f.id}`} aria-expanded={openFolderPreviewId === f.id} aria-controls={inside.length ? `folder-preview-popup-${f.id}` : undefined} disabled={!inside.length} title={t('عرض ملفات المجلد', 'Show folder files')} onClick={(event) => { event.stopPropagation(); setOpenFolderPreviewId((current) => current === f.id ? null : f.id); }} className="whitespace-nowrap rounded px-1 text-[11px] text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:hover:bg-transparent">{t(`${folderCounts.get(f.id) ?? 0} ملفات`, `${folderCounts.get(f.id) ?? 0} files`)}</button>
                         </div>
                         <FolderPreviewPopup folderId={f.id} documents={inside} open={openFolderPreviewId === f.id} onOpen={openDocument} />
                      </div>
                      );
                    })}
                  </FolderGrid>
                </section>
              )}
              {visible.length === 0 && !(scope === 'library' && (childFolders.get(folderId) ?? []).length > 0) ? (
                <div data-testid="text-no-results" className="rounded-2xl border border-dashed border-border py-16 text-center">
                  <Search className="mx-auto size-7 text-muted-foreground mb-3" />
                  <p className="font-medium">{query ? t('لا توجد نتائج لهذا البحث', 'No matches') : scope === 'favorites' ? t('لم تضف شيئاً للمفضلة بعد', 'No favorites yet') : scope === 'recent' ? t('لم تفتح أي ملف بعد', 'Nothing opened yet') : folderId ? t('هذا المجلد فارغ', 'This folder is empty') : t('لا توجد ملفات من هذا النوع', 'No files of this type')}</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    {scope === 'favorites' ? t('اضغط النجمة على أي ملف لتجده هنا بسرعة.', 'Tap the star on any file.') : folderId ? t('استورد PDF أو PPTX هنا أو انقل ملفات من قائمة أي ملف.', 'Import PDFs or PPTX here, or move files via the file menu.') : t('جرّب كلمة أخرى أو غيّر الفلتر.', 'Try another word or filter.')}
                  </p>
                </div>
              ) : visible.length > 0 ? (
                <LibraryGrid density={libraryDensity}>
                    {renderedDocs.map((d, i) => (
                    <DocCard
                      key={d.id}
                      doc={d}
                      index={i}
                      density={libraryDensity}
                      folders={folders}
                      folderLabels={folderLabels}
                      onOpen={() => openDocument(d.id)}
                      onFav={() => toggleFav(d)}
                      onRename={() => setRenameDoc(d)}
                      onDelete={() => requestDeleteDocument(d)}
                      onMove={(fid) => moveTo(d, fid)}
                      onNewFolder={() => setFolderDialog({ mode: 'create', assignDoc: d.id })}
                      draggable={d.kind === 'pdf' || d.kind === 'pptx'}
                      onDragStart={(e) => { if (d.kind !== 'pdf' && d.kind !== 'pptx') return; draggedDocId.current = d.id; e.dataTransfer.setData('application/x-aew-document', d.id); e.dataTransfer.effectAllowed = 'move'; }}
                      onDragEnd={() => { draggedDocId.current = null; setDropTarget(null); }}
                      onDrop={(e) => handleDocDrop(e, d)}
                      onDragOver={(e) => { if (e.dataTransfer.types.includes('application/x-aew-document')) { e.preventDefault(); setDropTarget(`doc-${d.id}`); } }}
                      onDragLeave={() => setDropTarget(null)}
                      dropActive={dropTarget === `doc-${d.id}`}
                    />
                  ))}
                </LibraryGrid>
              ) : null}
              {renderedDocs.length < visible.length && (
                <div className="mt-8 flex justify-center">
                  <button
                    type="button"
                    data-testid="button-library-load-more"
                    onClick={() => setRenderState((state) => ({
                      key: renderKey,
                      limit: (state.key === renderKey ? state.limit : 96) + 96,
                    }))}
                    className="h-10 rounded-lg border border-border bg-card px-5 text-sm hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {t(`عرض ${Math.min(96, visible.length - renderedDocs.length)} ملف إضافي`, `Load ${Math.min(96, visible.length - renderedDocs.length)} more files`)}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
        </div>

        {dragging && (
          <div className="fixed inset-0 z-40 bg-[hsl(221_46%_6%/0.82)] grid place-items-center pointer-events-none">
            <div className="rounded-3xl border-2 border-dashed border-[hsl(var(--gold))] px-16 py-14 text-center rise">
              <Upload className="mx-auto size-10 text-[hsl(var(--gold))] mb-4" />
              <p className="font-display text-2xl">{t('أفلت ملفات PDF أو PPTX هنا', 'Drop PDF or PPTX files here')}</p>
              <p className="text-sm text-muted-foreground mt-2">{t('ستبقى على هذا الجهاز فقط', 'They stay on this device')}</p>
            </div>
          </div>
        )}
      </main>

      <LibraryQuickActions
        open={quickActionsOpen}
        onOpenChange={setQuickActionsOpen}
        onImportPdf={() => pdfRef.current?.click()}
        onImportPptx={() => pptxRef.current?.click()}
        onCreateFolder={() => setFolderDialog({ mode: 'create' })}
        onCreateNote={() => setNoteOpen(true)}
        onImportImage={() => imageRef.current?.click()}
        onOcr={() => toast({
          title: t('استخراج النص غير متاح حاليًا', 'Text extraction is not available yet'),
          description: t('لا توجد أداة OCR مدمجة تعمل دون اتصال في هذا الإصدار.', 'This version has no built-in offline OCR engine.'),
        })}
      />

      <NewNoteDialog open={noteOpen} onOpenChange={setNoteOpen} onCreate={createNote} />
      <NameDialog
        open={!!folderDialog}
        onOpenChange={(v) => !v && setFolderDialog(null)}
        title={folderDialog?.mode === 'rename' ? t('إعادة تسمية المجلد', 'Rename folder') : t('مجلد جديد', 'New folder')}
        label={t('اسم المجلد', 'Folder name')}
        initial={folderDialog?.folder?.name ?? ''}
        confirmLabel={folderDialog?.mode === 'rename' ? t('حفظ', 'Save') : t('إنشاء', 'Create')}
        onSubmit={async (name) => {
          if (folderDialog?.mode === 'rename' && folderDialog.folder) { await putFolder({ ...folderDialog.folder, name }); return; }
          const targetDoc = folderDialog?.assignDoc ? docs.find((d) => d.id === folderDialog.assignDoc) : undefined;
          const f: Folder = { id: uid(), name, createdAt: Date.now(), parentId: targetDoc ? targetDoc.folderId : folderId };
          if (folderDialog?.assignDoc) await createFolderWithDocs(f, [folderDialog.assignDoc]);
          else await putFolder(f);
          toast({ title: t('تم إنشاء المجلد', 'Folder created'), description: name });
        }}
      />
      <NameDialog
        open={!!renameDoc}
        onOpenChange={(v) => !v && setRenameDoc(null)}
        title={t('إعادة تسمية', 'Rename')}
        label={t('العنوان', 'Title')}
        initial={renameDoc?.title ?? ''}
        confirmLabel={t('حفظ', 'Save')}
        onSubmit={async (title) => { if (renameDoc) await updateDoc(renameDoc.id, { title }); }}
      />
      <ConfirmDialog
        open={!!delDoc}
        onOpenChange={(v) => !v && setDelDoc(null)}
        title={t('حذف هذا الملف؟', 'Delete this file?')}
        description={t(`سيُحذف «${delDoc?.title ?? ''}» مع كل تعليقاته وسبوراته من هذا الجهاز. لا يمكن التراجع.`, 'The file and all its marks will be removed from this device.')}
        confirmLabel={t('حذف', 'Delete')}
        onConfirm={() => { if (delDoc) deleteDoc(delDoc.id).then(() => toast({ title: t('تم النقل إلى سلة المحذوفات', 'Moved to trash') })).catch((e) => toast({ title: (e as Error).message, variant: 'destructive' })); }}
      />
      <ConfirmDialog
        open={!!delFolder}
        onOpenChange={(v) => !v && setDelFolder(null)}
        title={t('حذف المجلد؟', 'Delete folder?')}
        description={t('سيُحذف هذا المجلد فقط. ستنتقل ملفاته ومجلداته الفرعية إلى المستوى الأعلى دون حذف أي مستند أو تعليق.', 'Only this folder is removed. Its documents and subfolders move one level up; nothing is deleted.')}
        confirmLabel={t('حذف المجلد', 'Delete folder')}
        onConfirm={() => { if (delFolder) { if (folderId === delFolder.id) setFolderId(delFolder.parentId ?? null); deleteFolder(delFolder.id).catch((e) => toast({ title: (e as Error).message, variant: 'destructive' })); } }}
      />
    </div>
  );
}

function LibraryQuickActions({
  open, onOpenChange, onImportPdf, onImportPptx, onCreateFolder, onCreateNote, onImportImage, onOcr,
}: {
  open: boolean; onOpenChange: (open: boolean) => void;
  onImportPdf: () => void; onImportPptx: () => void; onCreateFolder: () => void;
  onCreateNote: () => void; onImportImage: () => void; onOcr: () => void;
}) {
  const { t } = useSettings();
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) onOpenChange(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onOpenChange(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onOpenChange]);

  const actions = [
    { id: 'pdf', icon: FileText, label: t('استيراد PDF', 'Import PDF'), run: onImportPdf },
    { id: 'pptx', icon: Presentation, label: t('استيراد PowerPoint', 'Import PowerPoint'), run: onImportPptx },
    { id: 'folder', icon: FolderPlus, label: t('إنشاء مجلد', 'Create Folder'), run: onCreateFolder },
    { id: 'note', icon: PenLine, label: t('إنشاء ملاحظة', 'Create Note'), run: onCreateNote },
    { id: 'image', icon: ImageIcon, label: t('استيراد صورة / صورة فوتوغرافية', 'Import Image / Photo'), run: onImportImage },
    { id: 'ocr', icon: ScanText, label: t('استخراج النص OCR', 'OCR / Text Extraction'), run: onOcr, disabled: true, hint: t('غير متاح: لا توجد أداة OCR محلية مضمّنة', 'Unavailable: no bundled offline OCR engine') },
  ];
  const handlers = { pdf: onImportPdf, pptx: onImportPptx, folder: onCreateFolder, note: onCreateNote, image: onImportImage };

  return (
    <div ref={rootRef} className="fixed end-5 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-40" dir="rtl">
      {open && (
        <div
          data-testid="library-quick-actions-menu"
          role="menu"
          aria-label={t('إجراءات المكتبة السريعة', 'Library quick actions')}
          className="absolute bottom-[calc(100%+0.75rem)] end-0 max-h-[min(70dvh,26rem)] w-[min(19rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-border/80 bg-card/95 p-2 shadow-[0_18px_60px_-18px_hsl(222_60%_2%/0.78)] backdrop-blur-xl animate-in fade-in slide-in-from-bottom-2 duration-150"
        >
          <div className="px-3 pb-2 pt-1 text-[11px] font-medium text-muted-foreground">
            {t('إضافة إلى المكتبة', 'Add to your library')}
          </div>
          {actions.map(({ id, icon: Icon, label, hint, disabled }) => (
            <button
              key={id}
              type="button"
              role="menuitem"
              data-testid={`library-quick-action-${id}`}
              disabled={disabled}
              aria-disabled={disabled || undefined}
              title={hint}
              onClick={() => {
                if (disabled || !isLibraryQuickActionAvailable(id)) return;
                onOpenChange(false);
                runLibraryQuickAction(id, handlers);
              }}
              className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-start text-sm transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-55"
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[hsl(var(--petrol)/.10)] text-[hsl(var(--petrol))]">
                <Icon className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{label}</span>
                {hint && <span className="block truncate text-[10px] text-muted-foreground">{hint}</span>}
              </span>
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        data-testid="button-library-fab"
        aria-label={open ? t('إغلاق قائمة الإضافة', 'Close add menu') : t('إضافة إلى المكتبة', 'Add to library')}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => onOpenChange(!open)}
        className="grid size-14 place-items-center rounded-full border border-white/15 bg-primary text-primary-foreground shadow-[0_10px_30px_-8px_hsl(184_70%_20%/.75)] transition-all duration-200 hover:scale-105 hover:bg-[hsl(184_64%_37%)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[hsl(var(--gold)/.35)] active:scale-95"
      >
        <Plus className={cn('size-7 transition-transform duration-200', open && 'rotate-45')} />
      </button>
    </div>
  );
}

export function WorkspaceLibraryPicker({
  open,
  onOpenChange,
  mode,
  anchorDocId,
  documents,
  folders,
  loading,
  onSelect,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'single' | 'split' | 'floating' | 'compare';
  anchorDocId: string;
  documents: DocMeta[];
  folders: Folder[];
  loading: boolean;
  onSelect: (docId: string) => void | Promise<void>;
}) {
  const { t, language } = useSettings();
  const { toast } = useToast();
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<'all' | 'pdf' | 'pptx' | 'note'>('all');
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const density = normalizeLibraryDensity(readJSON<{ density?: unknown }>(LIBRARY_PREFERENCES_KEY, {}).density);
  const anchorDoc = documents.find((doc) => doc.id === anchorDocId);
  const anchorTitle = anchorDoc?.title ?? '';
  const canDuplicateAnchorPdf = mode === 'split' && anchorDoc?.kind === 'pdf';
  const pickerIndex = useMemo(() => buildLibraryIndex(documents, folders), [documents, folders]);
  const { foldersById: pickerFoldersById, folderLabels: pickerFolderLabels,
    searchableText: pickerDocSearch, searchableFolderText: pickerFolderSearch } = pickerIndex;
  const folderPath = useMemo(() => getFolderPath(currentFolderId, pickerFoldersById), [currentFolderId, pickerFoldersById]);
  const normalizedQuery = normalizeLibrarySearchText(query.trim());
  const visibleFolders = useMemo(() => folders.filter((folder) => {
    if (!normalizedQuery && (folder.parentId ?? null) !== currentFolderId) return false;
    return (pickerFolderSearch.get(folder.id) ?? '').includes(normalizedQuery);
  }), [currentFolderId, folders, normalizedQuery, pickerFolderSearch]);
  const visible = useMemo(() => documents.filter((doc) => {
    if (mode !== 'single' && doc.id === anchorDocId
      && !((mode === 'split' || mode === 'floating') && doc.kind === 'pdf')) return false;
    if (kind !== 'all' && doc.kind !== kind) return false;
    if (!normalizedQuery && currentFolderId && doc.folderId !== currentFolderId) return false;
    return (pickerDocSearch.get(doc.id) ?? '').includes(normalizedQuery);
  }), [anchorDocId, currentFolderId, documents, kind, mode, normalizedQuery, pickerDocSearch]);
  const title = mode === 'single'
    ? t('اختر الملف الذي تريد فتحه', 'Choose the file you want to open')
    : mode === 'split'
      ? t('اختر الملف الذي سيظهر بجانب الملف الحالي', 'Choose the file to show beside the current file')
      : mode === 'floating'
        ? t('اختر الملف الذي تريد فتحه في نافذة عائمة', 'Choose the file you want to open in a floating window')
        : t('اختر الملف الذي تريد مقارنته بالملف الحالي', 'Choose the file you want to compare with the current file');
  const categories = [
    ['all', t('الكل', 'All')],
    ['pdf', 'PDF'],
    ['pptx', 'PPTX'],
    ['note', t('ملاحظات', 'Notes')],
  ] as const;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir={language === 'en' ? 'ltr' : 'rtl'} data-testid="dialog-workspace-library-picker"
        className="theme-chrome flex max-h-[84dvh] w-[min(94vw,72rem)] max-w-none flex-col gap-0 overflow-hidden border-border bg-[hsl(220_38%_10%)] p-0 text-foreground shadow-2xl">
        <DialogHeader className="shrink-0 border-b border-border/80 p-3 pe-12 text-start sm:p-4 sm:pe-12">
          <DialogTitle className="text-start text-base">{title}</DialogTitle>
          <DialogDescription className="sr-only">{t('اختر كتابًا من مكتبتك لفتحه في مساحة العمل الحالية.', 'Choose a library file to open in the current workspace.')}</DialogDescription>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {mode === 'single'
              ? t('اختر من كتبك وملفاتك الموجودة في المكتبة.', 'Select from the books and files in your library.')
              : canDuplicateAnchorPdf
                ? t(`الملف الحالي: ${anchorTitle}. اختر ملفًا آخر أو افتح نسخة ثانية من PDF نفسه.`, `Current PDF: ${anchorTitle}. Choose another file or open a second view of this PDF.`)
                : t(`الملف الحالي: ${anchorTitle}. اختر ملفًا آخر.`, `Current file: ${anchorTitle}. Choose a different file.`)}
          </p>
        </DialogHeader>

        <div className="shrink-0 space-y-2 border-b border-border/70 p-2.5 sm:p-3">
          <div data-testid="workspace-library-picker-controls-row" className="flex min-w-0 flex-wrap items-center gap-2">
            <nav data-testid="workspace-library-picker-breadcrumb" aria-label={t('مسار المجلد الحالي', 'Current folder path')}
              className="flex min-w-0 max-w-[45%] flex-wrap items-center gap-x-1 gap-y-0.5 text-xs text-muted-foreground">
              {currentFolderId && <button type="button" data-testid="workspace-library-picker-back-folder"
                aria-label={t('الرجوع للمجلد السابق', 'Go to parent folder')}
                onClick={() => { setCurrentFolderId(folderPath.length > 1 ? folderPath[folderPath.length - 2].id : null); setQuery(''); }}
                className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded px-1.5 hover:bg-secondary hover:text-foreground">
                <ArrowLeft className="size-3.5 rtl:rotate-180" />{t('رجوع', 'Back')}
              </button>}
              <button type="button" title={t('العودة للمكتبة الرئيسية', 'Return to the main library')} onClick={() => { setCurrentFolderId(null); setQuery(''); }}
                className={cn('min-h-9 rounded px-1.5 hover:bg-secondary hover:text-foreground', !currentFolderId && 'font-medium text-foreground')}>
                {t('المكتبة', 'Library')}
              </button>
              {folderPath.map((folder, index) => (
                <span key={folder.id} className="inline-flex min-w-0 items-center gap-1">
                  <ChevronRight aria-hidden="true" className="size-3 shrink-0 rtl:rotate-180" />
                  <button type="button" title={folder.name} aria-current={index === folderPath.length - 1 ? 'page' : undefined}
                    onClick={() => { setCurrentFolderId(folder.id); setQuery(''); }}
                    className={cn('min-h-9 max-w-32 truncate rounded px-1.5 hover:bg-secondary hover:text-foreground',
                      index === folderPath.length - 1 && 'font-medium text-foreground')}>
                    {folder.name}
                  </button>
                </span>
              ))}
            </nav>
            <div className="relative min-w-[9rem] flex-1">
              <Search aria-hidden="true" className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input data-testid="input-workspace-library-picker-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)}
                placeholder={t('ابحث باسم الملف أو المجلد…', 'Search files or folders…')}
                className="h-10 w-full rounded-lg border border-border bg-background/70 ps-9 pe-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
            </div>
            <button type="button" onClick={() => onOpenChange(false)} className="min-h-10 shrink-0 rounded-lg border border-border px-3 text-sm hover:bg-secondary">
              {t('إلغاء', 'Cancel')}
            </button>
          </div>
          <div data-testid="workspace-library-picker-filters" className="flex max-w-full flex-wrap items-center gap-1.5">
            {categories.map(([value, label]) => (
              <button key={value} type="button" aria-pressed={kind === value} data-testid={`workspace-library-picker-filter-${value}`}
                onClick={() => setKind(value)}
                className={cn('min-h-10 touch-manipulation rounded-lg border px-3 text-xs transition-colors',
                  kind === value ? 'border-[hsl(var(--petrol)/.6)] bg-[hsl(var(--petrol)/.15)] text-foreground' : 'border-border/70 text-muted-foreground hover:bg-secondary')}>
                {label}
              </button>
            ))}
            <span className="ms-auto self-center text-xs text-muted-foreground">{t(`${visible.length} ملف`, `${visible.length} files`)}</span>
          </div>
        </div>

        <div data-testid="workspace-library-picker-scroll" onWheel={(event) => event.stopPropagation()}
          className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain touch-pan-y p-3 sm:p-5">
          {loading ? (
                  <LibraryGrid density={density} pickerScale>
              {Array.from({ length: 8 }, (_, index) => <div key={index} className="overflow-hidden rounded-xl border border-border bg-card">
                <div className="aspect-[3/4] animate-pulse bg-secondary/70" />
                <div className="space-y-2 p-3"><div className="h-3 w-4/5 animate-pulse rounded bg-secondary" /><div className="h-2.5 w-2/3 animate-pulse rounded bg-secondary" /></div>
              </div>)}
            </LibraryGrid>
          ) : (
            <>
              {visibleFolders.length > 0 && (
                <LibraryGrid density={density} pickerScale>
                  {visibleFolders.map((folder) => {
                    const preview = documents.filter((doc) => doc.folderId === folder.id).slice(0, 2);
                    const childCount = folders.filter((child) => child.parentId === folder.id).length;
                    const documentCount = documents.filter((doc) => doc.folderId === folder.id).length;
                    return (
                      <button key={folder.id} type="button" data-testid={`workspace-library-picker-folder-${folder.id}`}
                        onClick={() => { setCurrentFolderId(folder.id); setQuery(''); }}
                        className="min-h-36 touch-manipulation rounded-xl border border-border bg-card p-3 text-start transition-colors hover:border-[hsl(184_40%_35%)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <span className="mb-3 flex h-10 items-center gap-1.5">
                          {preview.length ? preview.map((doc) => <PickerMiniThumb key={doc.id} doc={doc} />)
                            : <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-[hsl(var(--petrol))]"><FolderIcon className="size-5" /></span>}
                        </span>
                        <span className="block truncate font-semibold" title={folder.name}>{folder.name}</span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">
                          {t(`${documentCount} ملف`, `${documentCount} files`)}{childCount ? ` · ${t(`${childCount} مجلدات فرعية`, `${childCount} subfolders`)}` : ''}
                        </span>
                      </button>
                    );
                  })}
                </LibraryGrid>
              )}
              {visible.length > 0 ? (
                <LibraryGrid density={density} pickerScale>
                  {visible.map((doc, index) => (
                    <DocCard
                      key={doc.id}
                      doc={doc}
                      index={index}
                      density={density}
                      folders={folders}
                      folderLabels={pickerFolderLabels}
                      pickerHint={mode === 'split' && doc.id === anchorDocId && doc.kind === 'pdf'
                        ? t('فتح نسخة ثانية', 'Open a second view')
                        : undefined}
                      onOpen={() => { void onSelect(doc.id); }}
                      onFav={() => undefined}
                      onRename={() => undefined}
                      onDelete={() => undefined}
                      onMove={() => undefined}
                      onNewFolder={() => undefined}
                      draggable={false}
                      onDragStart={() => undefined}
                      onDragEnd={() => undefined}
                      onDrop={() => undefined}
                      onDragOver={() => undefined}
                      onDragLeave={() => undefined}
                      dropActive={false}
                      pickerMode
                      onTitleLongPress={() => toast({ title: doc.title })}
                    />
                  ))}
                </LibraryGrid>
              ) : visibleFolders.length === 0 && (
                <div data-testid="workspace-library-picker-empty" className="grid min-h-44 place-items-center rounded-xl border border-dashed border-border text-center text-sm text-muted-foreground">
                  {documents.length
                    ? t('لا توجد ملفات أو مجلدات مطابقة. غيّر البحث أو نوع الملف.', 'No matching files or folders. Change the search or file type.')
                    : t('لا توجد ملفات في المكتبة حتى الآن.', 'Your library does not contain any files yet.')}
                </div>
              )}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-x-4 gap-y-5">{children}</div>;
}

function FolderGrid({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid justify-start gap-x-3 gap-y-4"
      style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 8.5rem), 10.25rem))' }}>
      {children}
    </div>
  );
}

function LibraryNameMarquee({ name, maxLines = 1, className, textClassName, testId }: {
  name: string;
  maxLines?: 1 | 2;
  className?: string;
  textClassName?: string;
  testId?: string;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const widthProbeRef = useRef<HTMLSpanElement>(null);
  const lineProbeRef = useRef<HTMLSpanElement>(null);
  const [marquee, setMarquee] = useState({ overflow: false, distance: 0, duration: 0, direction: 'ltr' as 'ltr' | 'rtl' });

  useEffect(() => {
    const viewport = viewportRef.current;
    const widthProbe = widthProbeRef.current;
    const lineProbe = lineProbeRef.current;
    if (!viewport || !widthProbe || !lineProbe) return;

    const measure = () => {
      const textWidth = Math.ceil(widthProbe.getBoundingClientRect().width);
      const range = document.createRange();
      range.selectNodeContents(lineProbe);
      const lineTops = new Set(Array.from(range.getClientRects()).map((rect) => Math.round(rect.top * 10) / 10));
      const direction = window.getComputedStyle(widthProbe).direction === 'rtl' ? 'rtl' : 'ltr';
      const overflowing = maxLines === 1
        ? textWidth > viewport.clientWidth + 2
        : lineTops.size > maxLines || (lineTops.size === 1 && lineProbe.scrollWidth > viewport.clientWidth + 2);
      const distance = textWidth + 28;
      const duration = Math.max(9, distance / 30 / 0.62 + 2.2);
      setMarquee((current) => current.overflow === overflowing
        && current.distance === distance && current.duration === duration && current.direction === direction
        ? current
        : { overflow: overflowing, distance, duration, direction });
    };

    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(widthProbe);
    observer.observe(lineProbe);
    return () => observer.disconnect();
  }, [maxLines, name]);

  const style = marquee.overflow ? {
    '--library-name-marquee-offset': `${marquee.direction === 'rtl' ? marquee.distance : -marquee.distance}px`,
    '--library-name-marquee-duration': `${marquee.duration}s`,
  } as CSSProperties : undefined;

  return (
    <div ref={viewportRef} dir="auto" title={name} data-testid={testId} className={cn('library-name-marquee', className)}>
      {!marquee.overflow && <span dir="auto" className={cn('block', maxLines === 1 ? 'whitespace-nowrap' : 'line-clamp-2', textClassName)}>{name}</span>}
      {marquee.overflow && <div dir="ltr" data-direction={marquee.direction} className="library-name-marquee-track is-overflowing" style={style}>
        <span dir="auto" className={cn('shrink-0', textClassName)}>{name}</span>
        <span dir="auto" aria-hidden="true" className={cn('shrink-0', textClassName)}>{name}</span>
      </div>}
      <span ref={widthProbeRef} dir="auto" aria-hidden="true" className={cn('library-name-marquee-width-probe', textClassName)}>{name}</span>
      <span ref={lineProbeRef} dir="auto" aria-hidden="true" className={cn('library-name-marquee-line-probe', textClassName)}>{name}</span>
    </div>
  );
}

function FolderNameMarquee({ name }: { name: string }) {
  return <LibraryNameMarquee name={name} maxLines={1} className="min-w-0 flex-1" testId="library-folder-name" />;
}

function FolderPreviewPopup({ folderId, documents, onOpen }: {
  folderId: string;
  documents: DocMeta[];
  open: boolean;
  onOpen: (documentId: string) => void;
}) {
  const { t } = useSettings();
  if (!documents.length) return null;

  return (
    <div className="folder-hover-popup" data-open={open || undefined} id={`folder-preview-popup-${folderId}`} data-testid={`folder-preview-popup-${folderId}`} role="group" aria-label={t('ملفات داخل المجلد', 'Files in folder')}>
      <div className="grid grid-cols-3 gap-2 rounded-xl border border-border bg-card p-2 shadow-xl">
        {documents.slice(0, 3).map((doc) => (
          <button
            key={doc.id}
            type="button"
            data-testid={`button-folder-preview-file-${folderId}-${doc.id}`}
            aria-label={t(`فتح ${doc.title}`, `Open ${doc.title}`)}
            title={doc.title}
            onClick={(event) => {
              event.stopPropagation();
              onOpen(doc.id);
            }}
            className="min-w-0 rounded-lg p-1.5 text-start transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <MiniThumb doc={doc} />
            <LibraryNameMarquee name={doc.title} maxLines={2} textClassName="text-[11px] leading-tight" className="mt-1.5 min-h-[2.25em]" />
            <span className="folder-file-hover-preview" aria-hidden="true">
              <span className="block rounded-lg border border-border bg-card p-2 shadow-xl">
                <span className="mx-auto block aspect-[3/4] w-32 overflow-hidden rounded-md border border-border bg-[hsl(var(--paper))]">
                  {doc.thumbnail
                    ? <img src={doc.thumbnail} alt="" className="h-full w-full object-contain" />
                    : <span className={cn('block h-full w-full', `paper-${doc.paper ?? 'grid'}`)} style={{ ['--rule' as string]: '6px' }} />}
                </span>
                <LibraryNameMarquee name={doc.title} maxLines={2} textClassName="text-xs font-medium text-center" className="mt-2 min-h-[2.5em]" />
              </span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function LibraryGrid({ children, density, pickerScale = false }: { children: React.ReactNode; density: LibraryDensity; pickerScale?: boolean }) {
  const standardStyle = libraryGridStyle(density);
  const style = pickerScale
    ? {
        ...standardStyle,
        gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${LIBRARY_DENSITY_LAYOUTS[density].minCardWidth + 12}px), 1fr))`,
      }
    : standardStyle;
  return (
    <div
      className="grid min-w-0"
      data-testid="library-document-grid"
      data-library-density={density}
      style={style}
    >
      {children}
    </div>
  );
}

function NavItem({ icon: Icon, ar, en, active, count, onClick, testId, collapsed = false }: { icon: typeof Star; ar: string; en: string; active: boolean; count?: number; onClick: () => void; testId: string; collapsed?: boolean }) {
  const { t } = useSettings();
  const label = t(ar, en);
  return (
    <button data-testid={testId} onClick={onClick} aria-label={label} title={collapsed ? label : undefined} className={cn('relative w-full flex items-center gap-3 px-3 h-10 rounded-lg text-sm transition-colors', collapsed && 'justify-center px-0', active ? 'bg-sidebar-accent text-foreground' : 'text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-foreground')}>
      {active && <span className="absolute start-0 top-2 bottom-2 w-[3px] rounded-full bg-[hsl(var(--gold))]" />}
      <Icon className={cn('size-4', active && 'text-[hsl(var(--gold))]')} />
      {!collapsed && <L ar={ar} en={en} inline />}
      {!collapsed && count !== undefined && <span className="ms-auto text-[11px] font-mono-num text-muted-foreground">{count}</span>}
    </button>
  );
}

function SidebarAction({ icon: Icon, ar, en, onClick, testId, collapsed, active = false, prominent = false }: {
  icon: typeof Star; ar: string; en: string; onClick: () => void; testId: string; collapsed: boolean; active?: boolean; prominent?: boolean;
}) {
  const { t } = useSettings();
  const label = t(ar, en);
  return (
    <button
      type="button"
      data-testid={testId}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      title={label}
      onClick={onClick}
      className={cn(
        'w-full h-10 rounded-lg flex items-center gap-3 px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        collapsed && 'justify-center px-0',
        active ? 'bg-sidebar-accent text-foreground' : prominent ? 'bg-primary text-primary-foreground hover:bg-primary/90' : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/70 hover:text-foreground',
      )}
    >
      <Icon className="size-4 shrink-0" />
      {!collapsed && <span className="min-w-0 truncate"><L ar={ar} en={en} inline /></span>}
    </button>
  );
}

function LocalStatus() {
  const { t } = useSettings();
  const androidApp = isTauri() && /Android/i.test(navigator.userAgent);
  const windowsApp = isTauri() && /Windows/i.test(navigator.userAgent);
  const runtimeLabel = androidApp
    ? t('تطبيق Android مثبت', 'Installed Android app')
    : windowsApp
      ? t('تطبيق Windows مثبت', 'Installed Windows app')
      : isTauri()
        ? t('تطبيق سطح مكتب مثبت', 'Installed desktop app')
        : t('نسخة ويب تجريبية — ليست تطبيقًا مثبتًا', 'Web prototype — not an installed app');
  return (
    <div data-testid="status-local" className="status-local-surface rounded-lg p-3 text-xs space-y-1.5">
      <div className="flex items-center gap-2 theme-accent-icon font-medium"><HardDrive className="size-3.5" />{t('محفوظ على هذا الجهاز', 'Stored on this device')}</div>
      <p className="text-muted-foreground leading-relaxed">{t('لا رفع، لا حسابات، لا تتبع.', 'No upload, no accounts, no tracking.')}</p>
      <div data-testid="status-app-runtime" className="flex items-center gap-1.5 text-[10.5px] text-[hsl(var(--gold))]"><Sparkles className="size-3" />{runtimeLabel}</div>
    </div>
  );
}

function FolderMenu({ folder, onRename, onDelete }: { folder: Folder; onRename: () => void; onDelete: () => void }) {
  const { t } = useSettings();
  return (
    <DropdownMenu dir="rtl">
      <DropdownMenuTrigger asChild>
        <button data-testid={`button-folder-menu-${folder.id}`} className="p-1.5 rounded-md text-muted-foreground opacity-60 group-hover:opacity-100 hover:bg-secondary focus:opacity-100"><MoreHorizontal className="size-4" /></button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={onRename}><Pencil className="size-4" />{t('إعادة تسمية', 'Rename')}</DropdownMenuItem>
        <DropdownMenuItem onClick={onDelete} className="text-[hsl(5_70%_68%)]"><Trash2 className="size-4" />{t('حذف المجلد', 'Delete folder')}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function MiniThumb({ doc, compact = false }: { doc: DocMeta; compact?: boolean }) {
  return (
     <div className={cn(compact ? 'size-12' : 'size-14', 'shrink-0 rounded-md overflow-hidden border border-border bg-[hsl(var(--paper))] shadow-sm')}>
      {doc.thumbnail ? <img src={doc.thumbnail} alt="" className="w-full h-full object-cover object-top" /> : <div className={cn('w-full h-full', `paper-${doc.paper ?? 'grid'}`)} style={{ ['--rule' as string]: '6px' }} />}
    </div>
  );
}

function PickerMiniThumb({ doc }: { doc: DocMeta }) {
  return (
    <span className="grid size-10 shrink-0 overflow-hidden rounded-md border border-border bg-[hsl(var(--paper))] shadow-sm">
      {doc.thumbnail
        ? <img src={doc.thumbnail} alt="" loading="lazy" className="h-full w-full object-contain" />
        : <span className={cn('h-full w-full', `paper-${doc.paper ?? 'grid'}`)} style={{ ['--rule' as string]: '6px' }} />}
    </span>
  );
}

function DocCard({ doc, index, density, folders, folderLabels, onOpen, onFav, onRename, onDelete, onMove, onNewFolder, draggable, onDragStart, onDragEnd, onDrop, onDragOver, onDragLeave, dropActive, pickerMode = false, pickerHint, onTitleLongPress }: {
  doc: DocMeta; index: number; density: LibraryDensity; folders: Folder[]; folderLabels: Map<string, string>; onOpen: () => void; onFav: () => void; onRename: () => void; onDelete: () => void; onMove: (fid: string | null) => void; onNewFolder: () => void;
  draggable: boolean; onDragStart: (event: React.DragEvent<HTMLDivElement>) => void; onDragEnd: () => void; onDrop: (event: React.DragEvent<HTMLDivElement>) => void; onDragOver: (event: React.DragEvent<HTMLDivElement>) => void; onDragLeave: () => void; dropActive: boolean;
  pickerMode?: boolean; pickerHint?: string; onTitleLongPress?: () => void;
}) {
  const { t, language } = useSettings();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const formatDate = (timestamp: number | null) => timestamp
    ? new Intl.DateTimeFormat(language === 'en' ? 'en' : 'ar', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(timestamp))
    : t('لم يُفتح بعد', 'Not opened yet');
  const metadata = [
    { label: t('نوع الملف', 'File type'), value: doc.kind === 'pdf' ? 'PDF' : doc.kind === 'pptx' ? 'PPTX' : t('ملاحظة', 'Note') },
    { label: t('الحجم', 'Size'), value: doc.size > 0 ? formatBytes(doc.size) : t('غير متاح', 'Not available') },
    { label: t('عدد الصفحات', 'Pages'), value: String(doc.pageCount) },
    { label: t('آخر صفحة', 'Last page'), value: `${doc.lastPage} / ${doc.pageCount}` },
    { label: t('تاريخ الإضافة', 'Added'), value: formatDate(doc.createdAt) },
    { label: t('آخر تعديل', 'Last updated'), value: formatDate(doc.updatedAt) },
    { label: t('آخر فتح', 'Last opened'), value: formatDate(doc.openedAt) },
    ...(doc.pageWidth && doc.pageHeight ? [{ label: t('أبعاد الصفحة', 'Page dimensions'), value: `${doc.pageWidth} × ${doc.pageHeight} px` }] : []),
    ...(doc.paper ? [{ label: t('نمط الورق', 'Paper style'), value: doc.paper === 'plain' ? t('أبيض', 'Plain') : doc.paper === 'lined' ? t('مسطر', 'Lined') : t('شبكة', 'Grid') }] : []),
    { label: t('المفضلة', 'Favorite'), value: doc.favorite ? t('نعم', 'Yes') : t('لا', 'No') },
    ...(doc.sample ? [{ label: t('نوع العنصر', 'Item type'), value: t('عينة مدمجة', 'Built-in sample') }] : []),
    ...(doc.imageNote ? [{ label: t('نوع الملاحظة', 'Note type'), value: t('صفحة صورة', 'Image page') }] : []),
  ];
  return (
    <div className={cn('group rise rounded-xl', density === 'compact' && 'rounded-lg', dropActive && 'ring-2 ring-[hsl(var(--gold))] ring-offset-2 ring-offset-background')} style={{ animationDelay: `${Math.min(index, 12) * 28}ms` }} data-testid={`card-doc-${doc.id}`} data-library-density={density}
      onContextMenu={(event) => { if (!pickerMode || !onTitleLongPress) return; event.preventDefault(); onTitleLongPress(); }}
      draggable={draggable} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragOver={onDragOver} onDragLeave={onDragLeave} onDrop={onDrop}>
      <div className="relative">
        <Tooltip>
          <TooltipTrigger asChild>
            <button data-testid={`button-open-${doc.id}`} aria-label={pickerHint ? `${doc.title} — ${pickerHint}` : doc.title} onClick={onOpen} className={cn('block w-full aspect-[3/4] overflow-hidden bg-[hsl(var(--paper))] shadow-[0_10px_30px_-14px_hsl(222_60%_2%/0.9)] ring-1 ring-[hsl(220_30%_30%/0.5)] transition-transform duration-200 group-hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-ring', density === 'compact' ? 'rounded-md' : 'rounded-lg')}>
              {doc.thumbnail ? (
                <img src={doc.thumbnail} alt={doc.title} loading="lazy" className={cn('w-full h-full object-top', pickerMode ? 'object-contain' : 'object-cover')} />
              ) : doc.kind === 'pptx' ? (
                <div className="grid h-full w-full place-items-center bg-[hsl(var(--petrol)/0.08)] text-[hsl(var(--petrol))]">
                  <Presentation className="size-10" />
                </div>
              ) : doc.kind === 'note' ? (
                <div className={cn('w-full h-full relative', `paper-${doc.paper ?? 'grid'}`)} style={{ ['--rule' as string]: '12px' }}>
                  <div className="absolute inset-x-4 top-5 text-[hsl(var(--ink))] text-start">
                    <div className="font-display text-[15px] leading-snug line-clamp-3">{doc.title}</div>
                    <div className="mt-2 h-[2px] w-10 bg-[hsl(184_64%_33%)]" />
                  </div>
                  <PenLine className="absolute bottom-3 start-3 size-4 theme-accent-icon opacity-70" />
                </div>
              ) : (
                <div className="w-full h-full grid place-items-center text-[hsl(220_20%_60%)]"><FileText className="size-8" /></div>
              )}
              <span className={cn('absolute bottom-2 end-2 text-[10px] font-semibold px-1.5 py-0.5 rounded',
                doc.kind === 'pdf' ? 'bg-[hsl(220_45%_12%/0.85)] text-[hsl(var(--gold))]' :
                  doc.kind === 'pptx' ? 'bg-[hsl(var(--petrol)/0.92)] text-[hsl(40_40%_95%)]' :
                    'bg-[hsl(184_64%_25%/0.9)] text-[hsl(40_40%_95%)]')}>
                {doc.kind === 'pdf' ? 'PDF' : doc.kind === 'pptx' ? 'PPTX' : t('ملاحظة', 'Note')}
              </span>
              {doc.sample && <span className="absolute top-2 start-2 text-[10px] px-1.5 py-0.5 rounded bg-[hsl(var(--gold))] text-[hsl(220_45%_10%)] font-semibold">{t('عينة مدمجة', 'Built-in sample')}</span>}
              {pickerHint && <span data-testid={`workspace-library-picker-same-pdf-${doc.id}`} className="absolute top-2 end-2 rounded bg-[hsl(var(--petrol))] px-1.5 py-1 text-[10px] font-semibold text-white">{pickerHint}</span>}
            </button>
          </TooltipTrigger>
          <TooltipContent side="top" sideOffset={8} data-testid={`tooltip-library-file-${doc.id}`}>
            <span className="block">{doc.title}</span>
            <span className="mt-1 block text-xs font-normal opacity-80">
              {doc.kind === 'pdf' ? 'PDF' : doc.kind === 'pptx' ? 'PPTX' : t('ملاحظة', 'Note')}
              {' · '}{t(`${doc.pageCount} صفحة`, `${doc.pageCount} pages`)}
            </span>
            {pickerHint && <span className="mt-1 block text-xs font-normal text-[hsl(var(--gold))]">{pickerHint}</span>}
          </TooltipContent>
        </Tooltip>
        {!pickerMode && <button data-testid={`button-favorite-${doc.id}`} onClick={onFav} aria-pressed={doc.favorite}
          aria-label={doc.favorite ? t('إزالة من المفضلة', 'Remove from favorites') : t('إضافة للمفضلة', 'Favorite')}
          title={doc.favorite ? t('إزالة من المفضلة', 'Remove from favorites') : t('إضافة للمفضلة', 'Favorite')}
          className={cn('absolute end-1 top-1 grid size-11 place-items-center rounded-full transition-all duration-200 before:absolute before:inset-1 before:rounded-full', doc.favorite ? 'text-[hsl(var(--gold))] before:bg-[hsl(220_45%_12%/0.85)]' : 'text-[hsl(40_30%_90%)] before:bg-[hsl(220_45%_12%/0.7)]')}>
          <Star className={cn('relative z-[1] size-4 transition-transform', doc.favorite && 'fill-current scale-110')} />
        </button>}
      </div>
      <div className="mt-1.5 flex items-start gap-1 rounded-lg border border-border/30 bg-card/65 px-2 py-1.5 backdrop-blur-sm">
        <div className="min-w-0 flex-1">
          <button onClick={onOpen} aria-label={pickerHint ? `${doc.title} — ${pickerHint}` : doc.title} className={cn('min-h-[2.5em] w-full text-start font-medium transition-colors hover:text-[hsl(var(--gold))]', density === 'large' ? 'text-sm' : density === 'compact' ? 'text-xs' : 'text-[13px]')}>
            <LibraryNameMarquee name={doc.title} maxLines={2} textClassName="leading-snug" className="min-h-[2.5em] w-full" testId={`library-doc-name-${doc.id}`} />
          </button>
          <div className={cn('mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-muted-foreground', density === 'compact' ? 'text-[10px]' : density === 'large' ? 'text-xs' : 'text-[11px]')}>
            <span className="font-mono-num">{doc.pageCount}</span> {t('صفحة', 'pp')}
          </div>
        </div>
        {!pickerMode && <DropdownMenu dir="rtl">
          <DropdownMenuTrigger asChild>
            <button type="button" data-testid={`button-doc-menu-${doc.id}`} aria-label={t(`خيارات ${doc.title}`, `Options for ${doc.title}`)} title={t('خيارات الملف', 'File options')} className="grid size-9 min-h-9 min-w-9 shrink-0 place-items-center rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><MoreHorizontal className="size-4" /></button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuLabel className="whitespace-normal text-start">{doc.title}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem data-testid={`button-doc-details-${doc.id}`} onClick={() => setDetailsOpen(true)}><Info className="size-4" />{t('تفاصيل الملف', 'File details')}</DropdownMenuItem>
            <DropdownMenuItem onClick={onOpen}><BookOpen className="size-4" />{t('فتح', 'Open')}</DropdownMenuItem>
            <DropdownMenuItem onClick={onFav}><Star className="size-4" />{doc.favorite ? t('إزالة من المفضلة', 'Unfavorite') : t('إضافة للمفضلة', 'Favorite')}</DropdownMenuItem>
            <DropdownMenuItem onClick={onRename}><Pencil className="size-4" />{t('إعادة تسمية', 'Rename')}</DropdownMenuItem>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger><FolderInput className="size-4" />{t('نقل إلى مجلد', 'Move to folder')}</DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-48">
                 {folders.map((f) => (
                  <DropdownMenuItem key={f.id} disabled={f.id === doc.folderId} onClick={() => onMove(f.id)}><FolderIcon className="size-4" />{folderPathLabel(f, folders, folderLabels)}</DropdownMenuItem>
                ))}
                <DropdownMenuItem disabled={!doc.folderId} onClick={() => onMove(null)}><X className="size-4" />{t('نقل إلى المكتبة الرئيسية', 'Move to library root')}</DropdownMenuItem>
                {folders.length > 0 && <DropdownMenuSeparator />}
                <DropdownMenuItem onClick={onNewFolder}><FolderPlus className="size-4" />{t('مجلد جديد…', 'New folder…')}</DropdownMenuItem>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onDelete} className="text-[hsl(5_70%_68%)]"><Trash2 className="size-4" />{t('حذف', 'Delete')}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>}
      </div>
      <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
        <DialogContent data-testid={`dialog-doc-details-${doc.id}`} className="max-h-[min(85vh,42rem)] max-w-lg overflow-y-auto overflow-x-hidden">
          <DialogHeader>
            <DialogTitle>{t('تفاصيل الملف', 'File details')}</DialogTitle>
            <DialogDescription className="break-words">{doc.title}</DialogDescription>
          </DialogHeader>
          <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {metadata.map(({ label, value }) => (
              <div key={label} className="min-w-0 rounded-lg border border-border/70 bg-secondary/35 px-3 py-2">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="mt-1 break-words text-sm font-medium" dir={label === t('الحجم', 'Size') || label === t('أبعاد الصفحة', 'Page dimensions') ? 'ltr' : undefined}>{value}</dd>
              </div>
            ))}
          </dl>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function EmptyLibrary({ onImport, onNote, onSample }: { onImport: () => void; onNote: () => void; onSample: () => void }) {
  const { t } = useSettings();
  return (
    <div className="grid lg:grid-cols-[1.15fr_1fr] gap-6 items-stretch rise" data-testid="empty-library">
      <button data-testid="dropzone-empty" onClick={onImport} className="group relative overflow-hidden rounded-2xl border-2 border-dashed border-border hover:border-[hsl(var(--gold))] bg-card min-h-[340px] p-8 text-start transition-colors">
        <ConstructionArt className="absolute -bottom-10 -start-10 w-[360px] text-[hsl(var(--gold))] opacity-[0.16] group-hover:opacity-25 transition-opacity duration-500" />
        <div className="relative">
          <span className="inline-flex items-center gap-1.5 text-xs text-[hsl(var(--gold))] mb-5"><Sparkles className="size-3.5" />{t('ابدأ دفترك', 'Start your notebook')}</span>
          <h2 className="font-display text-3xl md:text-4xl leading-snug max-w-md">{t('اسحب كتابك المدرسي إلى هنا', 'Drag your textbook here')}</h2>
          <p className="text-muted-foreground mt-3 max-w-sm leading-relaxed">{t('أفلت ملف PDF أو PPTX أو اضغط لاختياره. يُحفظ على هذا الجهاز، ويمكنك الكتابة فوق صفحات PDF وشرائح العرض.', 'Drop a PDF or PPTX, or click to choose. Files stay on this device; annotate PDF pages and static presentation slides.')}</p>
          <span className="mt-7 inline-flex h-11 px-5 rounded-xl items-center gap-2 bg-primary text-primary-foreground font-medium group-hover:bg-[hsl(184_64%_37%)] transition-colors"><Upload className="size-4" />{t('اختيار PDF أو PPTX', 'Choose PDF or PPTX')}</span>
        </div>
      </button>
      <div className="grid gap-4">
        <button data-testid="button-empty-new-note" onClick={onNote} className="group rounded-2xl border border-border bg-card p-6 text-start hover:border-[hsl(184_40%_35%)] transition-colors flex gap-4">
          <div className="size-12 shrink-0 rounded-xl paper-grid" style={{ ['--rule' as string]: '6px' }} />
          <div>
            <h3 className="font-semibold mb-1">{t('دفتر فارغ للحل', 'Blank working notebook')}</h3>
            <p className="text-sm text-muted-foreground leading-relaxed">{t('ورق مربعات أو مسطّر لحل المعادلات والتمارين بالقلم.', 'Grid or lined paper for equations.')}</p>
          </div>
        </button>
        <button data-testid="button-empty-sample" onClick={onSample} className="group rounded-2xl border border-border bg-card p-6 text-start hover:border-[hsl(41_45%_40%)] transition-colors flex gap-4">
          <div className="size-12 shrink-0 rounded-xl grid place-items-center bg-[hsl(var(--gold)/.12)] text-gold-contrast"><BookOpen className="size-5" /></div>
          <div>
            <h3 className="font-semibold mb-1">{t('افتح الدفتر التجريبي المدمج', 'Open the built-in sample')}</h3>
            <p className="text-sm text-muted-foreground leading-relaxed">{t('صفحة جاهزة بأمثلة للأدوات، مُعلَّمة بوضوح كعينة ويمكنك حذفها متى شئت.', 'A labelled sample page you can delete anytime.')}</p>
          </div>
        </button>
        <div className="status-local-surface rounded-2xl p-5 text-sm flex gap-3">
          <HardDrive className="size-5 shrink-0 theme-accent-icon" />
          <p className="text-muted-foreground leading-relaxed">{t('لا حسابات ولا رفع. المكتبة موجودة في هذا المتصفح فقط — احتفظ بنسخة من ملفاتك الأصلية.', 'No accounts, no upload. Keep copies of your original files.')}</p>
        </div>
      </div>
    </div>
  );
}

/** Compass-and-straightedge construction motif, a nod to Abu al-Wafa's geometry. */
function ConstructionArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 400 400" className={className} fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden>
      <circle cx="200" cy="200" r="150" />
      <circle cx="200" cy="200" r="106" strokeDasharray="3 5" />
      <circle cx="125" cy="200" r="150" opacity=".6" />
      <circle cx="275" cy="200" r="150" opacity=".6" />
      <path d="M200 50 330 275H70Z" />
      <path d="M200 350 70 125h260Z" opacity=".7" />
      <path d="M50 200h300M200 50v300" strokeDasharray="2 6" />
      <circle cx="200" cy="200" r="4" fill="currentColor" />
    </svg>
  );
}
