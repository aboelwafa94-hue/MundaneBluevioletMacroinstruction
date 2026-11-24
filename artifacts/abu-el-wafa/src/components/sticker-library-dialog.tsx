import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowDown, ArrowUp, Check, Clock3, Download, Folder, FolderPlus, Grid2X2, ImagePlus,
  Layers, MoreVertical, Pencil, Plus, RotateCcw, Search, Scissors, Settings2, Star, Tag, Trash2, Upload, X,
} from 'lucide-react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ToolSettingsPanel } from '@/components/tool-settings-panel';
import { useSettings } from '@/lib/settings';
import {
  addSticker, assignStickersToGroup, createStickerGroup, exportStickerGroupZip, exportStickerLibraryZip, getStickerBlob, getStickerFile,
  importStickerLibraryZip, moveStickerGroup, readStickerLibrary, recordStickerUse, removeSticker, removeStickerBackground,
  removeStickerGroup, renameStickerGroup, replaceStickerImage, restoreStickerOriginal, setStickerFavorite,
  subscribeStickerLibrary, updateSticker, type StickerCrop, type StickerItem, type StickerLibrary,
} from '@/lib/sticker-library';

type Props = {
  open: boolean;
  onOpenChange(open: boolean): void;
  onInsert?: (file: File, crop: StickerCrop) => void | Promise<void>;
};

const fieldClass = 'h-11 w-full rounded-xl border border-border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring';
const quietButton = 'grid size-10 shrink-0 place-items-center rounded-xl border border-border bg-background text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50';
const zeroCrop = { left: 0, top: 0, right: 0, bottom: 0 };
const STICKER_CATEGORY_STORAGE_KEY = 'aew:sticker-library-active-category:v1';

function StickerPreview({ item, crop, fallback }: { item: StickerItem; crop: StickerCrop; fallback: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setUrl(null);
    setLoaded(false);
    const load = async () => {
      try {
        const blob = await getStickerBlob(item);
        if (blob && active) {
          objectUrl = URL.createObjectURL(blob);
          setUrl(objectUrl);
        }
      } catch { /* The missing preview is shown without interrupting library management. */ }
      finally { if (active) setLoaded(true); }
    };
    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver === 'undefined' || !hostRef.current) void load();
    else {
      observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer?.disconnect();
          void load();
        }
      }, { rootMargin: '180px' });
      observer.observe(hostRef.current);
    }
    return () => {
      active = false;
      observer?.disconnect();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [item.currentBlobKey]);

  return (
    <div ref={hostRef} className="absolute inset-0 grid place-items-center overflow-hidden">
      {url ? <img src={url} alt={item.name} loading="lazy"
        style={{ clipPath: `inset(${crop.top * 100}% ${crop.right * 100}% ${crop.bottom * 100}% ${crop.left * 100}%)` }}
        className="max-h-full max-w-full object-contain p-3" /> :
        <div className="px-3 text-center text-xs text-muted-foreground">{loaded ? fallback : '…'}</div>}
    </div>
  );
}

export default function StickerLibraryDialog({ open, onOpenChange, onInsert }: Props) {
  const { t } = useSettings();
  const [initialState] = useState(() => {
    try { return { library: readStickerLibrary(), error: '' }; }
    catch (cause) {
      return {
        library: { version: 1 as const, items: [], groups: [] },
        error: cause instanceof Error ? cause.message : 'تعذرت قراءة مكتبة الملصقات.',
      };
    }
  });
  const [library, setLibrary] = useState<StickerLibrary>(initialState.library);
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState(() => {
    try { return localStorage.getItem(STICKER_CATEGORY_STORAGE_KEY) ?? 'all'; }
    catch { return 'all'; }
  });
  const [tagFilter, setTagFilter] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Pick<StickerItem, 'name' | 'description' | 'tags' | 'groupId' | 'crop'> | null>(null);
  const [groupName, setGroupName] = useState('');
  const [groupIcon, setGroupIcon] = useState('📁');
  const [createGroupPrompt, setCreateGroupPrompt] = useState(false);
  const [pendingGroupAssignment, setPendingGroupAssignment] = useState<string[]>([]);
  const [renamingGroup, setRenamingGroup] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [renameIconValue, setRenameIconValue] = useState('');
  const [confirmGroupDelete, setConfirmGroupDelete] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string[]>([]);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [confirmImport, setConfirmImport] = useState(false);
  const [replaceArmed, setReplaceArmed] = useState(false);
  const [displayLimit, setDisplayLimit] = useState(80);
  const [managerOpen, setManagerOpen] = useState(false);
  const [pickerSearchOpen, setPickerSearchOpen] = useState(false);
  const [error, setError] = useState(initialState.error);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [backgroundColor, setBackgroundColor] = useState('#ffffff');
  const [tolerance, setTolerance] = useState(24);
  const uploadRef = useRef<HTMLInputElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const replaceRef = useRef<HTMLInputElement>(null);
  const replaceIdRef = useRef<string | null>(null);
  const categoryScrollRef = useRef<HTMLDivElement>(null);
  const pickerRef = useRef<HTMLElement>(null);
  const pickerNoticeTimer = useRef<number | null>(null);

  const refresh = () => {
    try {
      setLibrary(readStickerLibrary());
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('تعذرت قراءة المكتبة المحلية.', 'Could not read the local library.'));
    }
  };
  useEffect(() => subscribeStickerLibrary(refresh), []);
  useEffect(() => { if (open) refresh(); }, [open]);
  useEffect(() => {
    try { localStorage.setItem(STICKER_CATEGORY_STORAGE_KEY, activeCategory); } catch { /* Keep the library usable if storage is unavailable. */ }
  }, [activeCategory]);
  useEffect(() => {
    if (activeCategory.startsWith('group:') && !library.groups.some((group) => group.id === activeCategory.slice(6))) {
      setActiveCategory('all');
    }
  }, [activeCategory, library.groups]);
  const visible = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    const tagNeedle = tagFilter.trim().replace(/^#/, '').toLocaleLowerCase();
    const categoryItems = activeCategory === 'recent'
      ? [...library.items].filter((item) => item.lastUsedAt !== null).sort((a, b) => (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0))
      : activeCategory === 'favorites'
        ? [...library.items].filter((item) => item.favorite).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'ar'))
        : activeCategory === 'none'
          ? [...library.items].filter((item) => item.groupId === null).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'ar'))
        : activeCategory.startsWith('group:')
          ? [...library.items].filter((item) => item.groupId === activeCategory.slice(6)).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'ar'))
          : [...library.items].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'ar'));
    return categoryItems.filter((item) => {
      if (tagNeedle && !item.tags.some((tag) => tag.toLocaleLowerCase().includes(tagNeedle))) return false;
      if (!needle) return true;
      const group = library.groups.find((entry) => entry.id === item.groupId)?.name ?? '';
      return [item.name, item.description, group, ...item.tags].some((value) => value.toLocaleLowerCase().includes(needle));
    });
  }, [activeCategory, library.groups, library.items, query, tagFilter]);
  const shown = useMemo(() => visible.slice(0, displayLimit), [displayLimit, visible]);
  const orderedGroups = useMemo(
    () => [...library.groups].sort((a, b) => a.order - b.order || a.createdAt - b.createdAt),
    [library.groups],
  );
  const recentItems = useMemo(
    () => [...library.items]
      .filter((item) => item.lastUsedAt !== null)
      .sort((a, b) => (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0))
      .slice(0, 4),
    [library.items],
  );
  useEffect(() => { setDisplayLimit(80); }, [activeCategory, query, tagFilter]);
  const pickerCategoryTitle = activeCategory === 'recent' ? t('الأخيرة', 'Recently used')
    : activeCategory === 'favorites' ? t('المفضلة', 'Favorites')
      : activeCategory === 'all' ? t('الكل', 'All stickers')
        : activeCategory === 'none' ? t('بدون مجموعة', 'No group')
          : orderedGroups.find((group) => `group:${group.id}` === activeCategory)?.name ?? t('الملصقات', 'Stickers');
  useEffect(() => {
    if (open) return;
    setManagerOpen(false);
    setPickerSearchOpen(false);
  }, [open]);
  useEffect(() => () => {
    if (pickerNoticeTimer.current !== null) window.clearTimeout(pickerNoticeTimer.current);
  }, []);
  useEffect(() => {
    if (!open || !onInsert || managerOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Element)) return;
      if (pickerRef.current?.contains(event.target) || event.target.closest('[data-radix-popper-content-wrapper]')) return;
      onOpenChange(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || document.querySelector('[data-radix-popper-content-wrapper]')) return;
      event.preventDefault();
      onOpenChange(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [managerOpen, onInsert, onOpenChange, open]);

  const fail = (cause: unknown) => setError(cause instanceof Error ? cause.message : t('حدث خطأ غير متوقع.', 'Something went wrong.'));
  const clearMessages = () => { setError(''); setNotice(''); };
  const startEdit = (item: StickerItem) => {
    clearMessages();
    setEditingId(item.id);
    setDraft({ name: item.name, description: item.description, tags: [...item.tags], groupId: item.groupId, crop: { ...item.crop } });
  };
  const saveEdit = () => {
    if (!editingId || !draft) return;
    try {
      const result = updateSticker(editingId, {
        ...draft,
        name: draft.name.trim() || t('ملصق بدون اسم', 'Untitled sticker'),
        tags: draft.tags.map((tag) => tag.trim()).filter(Boolean),
      });
      if (!result) throw new Error(t('لم يعد هذا الملصق موجودًا.', 'This sticker is no longer available.'));
      setEditingId(null);
      setDraft(null);
      refresh();
      setNotice(t('تم حفظ التعديلات محليًا.', 'Changes saved locally.'));
    } catch (cause) { fail(cause); }
  };
  const uploadFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (!files.length) return;
    setBusy(true); clearMessages();
    try {
      for (const file of files) await addSticker(file);
      refresh();
      setNotice(t(`أُضيف ${files.length} من الصور إلى المكتبة.`, `${files.length} images added to the library.`));
    } catch (cause) { fail(cause); }
    finally { setBusy(false); }
  };
  const createGroup = (event: FormEvent) => {
    event.preventDefault();
    try {
      const group = createStickerGroup(groupName, groupIcon);
      if (pendingGroupAssignment.length) assignStickersToGroup(pendingGroupAssignment, group.id);
      setGroupName('');
      setGroupIcon('📁');
      setCreateGroupPrompt(false);
      setPendingGroupAssignment([]);
      refresh();
      setActiveCategory(`group:${group.id}`);
      setNotice(t('تم إنشاء المجموعة.', 'Group created.'));
      if (onInsert) setManagerOpen(false);
    } catch (cause) { fail(cause); }
  };
  const chooseImportFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    setImportFile(file);
    setConfirmImport(!!file);
    if (file && onInsert) setManagerOpen(true);
  };
  const saveGroupName = () => {
    if (!renamingGroup) return;
    try {
      renameStickerGroup(renamingGroup, renameValue, renameIconValue);
      setRenamingGroup(null);
      setRenameValue('');
      setRenameIconValue('');
      refresh();
    } catch (cause) { fail(cause); }
  };
  const deleteGroup = (id: string) => {
    try {
      removeStickerGroup(id);
      setConfirmGroupDelete(null);
      refresh();
      setNotice(t('حُذفت المجموعة ونُقلت ملصقاتها إلى «بدون مجموعة».', 'Group deleted; its stickers were moved to “No group”.'));
    } catch (cause) { fail(cause); }
  };
  const deleteItems = async (ids: string[]) => {
    setBusy(true); clearMessages();
    try {
      for (const id of ids) await removeSticker(id);
      setSelected((current) => current.filter((id) => !ids.includes(id)));
      setConfirmDelete([]);
      refresh();
      setNotice(t(`تم حذف ${ids.length} ملصقًا من هذا الجهاز.`, `${ids.length} stickers deleted from this device.`));
    } catch (cause) { fail(cause); }
    finally { setBusy(false); }
  };
  const insert = async (item: StickerItem) => {
    if (!onInsert) return;
    setBusy(true); clearMessages();
    try {
      const file = await getStickerFile(item);
      await onInsert(file, item.crop);
      recordStickerUse(item.id);
      setNotice(t(`تم إدراج «${item.name}».`, `Inserted “${item.name}”.`));
      if (pickerNoticeTimer.current !== null) window.clearTimeout(pickerNoticeTimer.current);
      pickerNoticeTimer.current = window.setTimeout(() => setNotice(''), 1800);
    } catch (cause) { fail(cause); }
    finally { setBusy(false); }
  };
  const download = async (item: StickerItem) => {
    try {
      const file = await getStickerFile(item);
      const url = URL.createObjectURL(file);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = file.name || `${item.name}.png`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) { fail(cause); }
  };
  const exportZip = async () => {
    setBusy(true); clearMessages();
    try {
      const blob = await exportStickerLibraryZip();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `abu-el-wafa-stickers-${new Date().toISOString().slice(0, 10)}.zip`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(t('تم تنزيل نسخة ZIP من المكتبة.', 'A ZIP copy of the library has been downloaded.'));
    } catch (cause) { fail(cause); }
    finally { setBusy(false); }
  };
  const exportGroup = async (groupId: string, groupName: string) => {
    setBusy(true); clearMessages();
    try {
      const blob = await exportStickerGroupZip(groupId);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `abu-el-wafa-stickers-${groupName.trim().replace(/[^\p{L}\p{N}-]+/gu, '-') || 'group'}.zip`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(t(`تم تصدير مجموعة «${groupName}» كملف ZIP.`, `Group “${groupName}” exported as ZIP.`));
    } catch (cause) { fail(cause); }
    finally { setBusy(false); }
  };
  const assignToGroup = (ids: string[], groupId: string | null) => {
    try {
      assignStickersToGroup(ids, groupId);
      setSelected([]);
      refresh();
      const group = library.groups.find((entry) => entry.id === groupId);
      setNotice(group ? t(`أُضيفت الملصقات إلى «${group.name}».`, `Stickers added to “${group.name}”.`) : t('أُزيلت الملصقات من مجموعاتها.', 'Stickers removed from their groups.'));
    } catch (cause) { fail(cause); }
  };
  const openCreateGroup = (forStickerIds: string[] = []) => {
    setPendingGroupAssignment(forStickerIds);
    setCreateGroupPrompt(true);
    setGroupName('');
    setGroupIcon('📁');
  };
  const toggleFavorite = (item: StickerItem) => {
    try {
      setStickerFavorite(item.id, !item.favorite);
      refresh();
    } catch (cause) { fail(cause); }
  };
  const performImport = async () => {
    if (!importFile) return;
    setBusy(true); clearMessages();
    try {
      const result = await importStickerLibraryZip(importFile, importMode);
      setImportFile(null); setConfirmImport(false);
      setReplaceArmed(false);
      if (importRef.current) importRef.current.value = '';
      refresh();
      setNotice(t(`تم استيراد ${result.imported} ملصق و${result.groups} مجموعة.`, `${result.imported} stickers and ${result.groups} groups imported.`));
    } catch (cause) { fail(cause); }
    finally { setBusy(false); }
  };
  const replaceImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    const id = replaceIdRef.current;
    event.target.value = '';
    if (!file || !id) return;
    setBusy(true); clearMessages();
    try {
      await replaceStickerImage(id, file);
      refresh();
      setNotice(t('تم استبدال الصورة مع حفظ النسخة الجديدة محليًا.', 'Image replaced and stored locally.'));
    } catch (cause) { fail(cause); }
    finally { setBusy(false); replaceIdRef.current = null; }
  };
  const removeBackground = async (item: StickerItem) => {
    const hex = backgroundColor.replace('#', '');
    const color = { r: parseInt(hex.slice(0, 2), 16), g: parseInt(hex.slice(2, 4), 16), b: parseInt(hex.slice(4, 6), 16) };
    setBusy(true); clearMessages();
    try {
      await removeStickerBackground(item.id, color, tolerance);
      refresh();
      setNotice(t('أزيل اللون من الصورة. النسخة الأصلية محفوظة ويمكن استعادتها.', 'Color removed. The original is preserved and can be restored.'));
    } catch (cause) { fail(cause); }
    finally { setBusy(false); }
  };
  const restoreOriginal = async (item: StickerItem) => {
    setBusy(true); clearMessages();
    try {
      await restoreStickerOriginal(item.id);
      refresh();
      setNotice(t('تمت استعادة الصورة الأصلية.', 'Original image restored.'));
    } catch (cause) { fail(cause); }
    finally { setBusy(false); }
  };
  const toggleSelected = (id: string) => setSelected((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
  const closeManagerOrLibrary = () => {
    if (onInsert) setManagerOpen(false);
    else onOpenChange(false);
  };

  const floatingPicker = onInsert && open && !managerOpen && typeof document !== 'undefined'
    ? createPortal(
      <section
        ref={pickerRef}
        role="dialog"
        aria-modal="false"
        aria-label={t('اختيار ملصق', 'Choose a sticker')}
        data-testid="sticker-floating-picker"
        dir="rtl"
        style={{ maxHeight: 'calc(100dvh - env(safe-area-inset-top, 0px) - 6.75rem)' }}
        className="fixed end-3 top-[calc(env(safe-area-inset-top,0px)+6rem)] z-[125] flex w-[min(22rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-[1.35rem] border border-border bg-card/95 text-card-foreground shadow-2xl backdrop-blur-xl animate-in fade-in zoom-in-95 duration-150"
      >
        <input ref={uploadRef} type="file" accept="image/*" multiple className="sr-only" onChange={(event) => void uploadFiles(event)} data-testid="sticker-picker-upload-input" />
        <input ref={importRef} type="file" accept=".zip,application/zip" className="sr-only" onChange={chooseImportFile} data-testid="sticker-picker-import-input" />
        <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border/80 bg-sidebar/70 px-3">
          <div className="grid size-8 shrink-0 place-items-center rounded-xl bg-[hsl(var(--petrol)/.12)] text-[hsl(var(--petrol))]"><Layers className="size-[18px]" /></div>
          <div className="min-w-0 flex-1 text-center">
            <h2 className="truncate text-sm font-semibold">{t('الملصقات', 'Stickers')}</h2>
            <p className="text-[10px] text-muted-foreground">{library.items.length} {t('ملصق', 'stickers')}</p>
          </div>
          <button type="button" onClick={() => setPickerSearchOpen((value) => !value)} aria-label={t('بحث في الملصقات', 'Search stickers')}
            aria-pressed={pickerSearchOpen} className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Search className="size-4" />
          </button>
          <button type="button" onClick={() => setManagerOpen(true)} aria-label={t('إدارة مكتبة الملصقات', 'Manage sticker library')}
            data-testid="sticker-picker-manage" className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Settings2 className="size-4" />
          </button>
          <button type="button" onClick={() => onOpenChange(false)} aria-label={t('إغلاق مكتبة الملصقات', 'Close sticker library')}
            className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <X className="size-4" />
          </button>
        </header>
        {pickerSearchOpen && (
          <label className="relative block shrink-0 border-b border-border/70 px-3 py-2">
            <Search className="absolute start-6 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input autoFocus type="search" value={query} onChange={(event) => setQuery(event.target.value)}
              placeholder={t('ابحث عن ملصق…', 'Search stickers…')} aria-label={t('ابحث عن ملصق', 'Search stickers')}
              className="h-9 w-full rounded-lg border border-border bg-background ps-9 pe-3 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          </label>
        )}
        <section className="shrink-0 border-b border-border/70 px-3 pb-2 pt-2.5" aria-label={t('الملصقات المستخدمة مؤخرًا', 'Recently used stickers')}>
          <div className="mb-1.5 flex items-center justify-between">
            <h3 className="text-[11px] font-semibold">{t('المستخدمة مؤخرًا', 'Recently used')}</h3>
            <span className="text-[10px] text-muted-foreground">{recentItems.length} {t('ملصقات', 'stickers')}</span>
          </div>
          {recentItems.length ? (
            <div className="flex gap-2 overflow-x-auto overscroll-x-contain pb-0.5 [scrollbar-width:none]" dir="rtl">
              {recentItems.map((item) => (
                <button key={item.id} type="button" title={item.name} disabled={busy} onClick={() => void insert(item)}
                  aria-label={t(`إدراج ${item.name}`, `Insert ${item.name}`)}
                  className="relative grid size-[3.35rem] shrink-0 place-items-center overflow-hidden rounded-xl border border-border/70 bg-background shadow-sm transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60">
                  <StickerPreview item={item} crop={item.crop} fallback={t('المعاينة غير متاحة', 'Preview unavailable')} />
                </button>
              ))}
            </div>
          ) : (
            <p className="rounded-lg bg-secondary/60 px-3 py-2 text-center text-[10px] text-muted-foreground">{t('ستظهر هنا الملصقات بعد إدراجها.', 'Stickers appear here after you insert them.')}</p>
          )}
        </section>
        <div className="flex min-h-0 flex-1 flex-col px-3 pb-2 pt-2">
          <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
            <h3 className="truncate text-[11px] font-semibold">{pickerCategoryTitle}</h3>
            <span className="shrink-0 text-[10px] text-muted-foreground">{visible.length} {t('ملصق', 'stickers')}</span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-1 [scrollbar-width:thin]">
            {shown.length ? (
              <div className="grid grid-cols-4 gap-2">
                {shown.map((item) => (
                  <div key={item.id} className="group relative aspect-square min-w-0 overflow-hidden rounded-xl border border-border/70 bg-background shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md">
                    <button type="button" disabled={busy} onClick={() => void insert(item)} title={item.name}
                      aria-label={t(`إدراج الملصق ${item.name}`, `Insert sticker ${item.name}`)}
                      data-testid={`sticker-picker-item-${item.id}`}
                      className="absolute inset-0 grid place-items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:cursor-wait disabled:opacity-60">
                      <StickerPreview item={item} crop={item.crop} fallback={t('معاينة غير متاحة', 'Preview unavailable')} />
                    </button>
                    <button type="button" onClick={() => toggleFavorite(item)} aria-pressed={item.favorite}
                      aria-label={item.favorite ? t('إزالة من المفضلة', 'Remove from favorites') : t('إضافة إلى المفضلة', 'Add to favorites')}
                      className={`absolute end-1 top-1 z-[1] grid size-6 place-items-center rounded-full border border-border/70 bg-background/95 shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${item.favorite ? 'text-amber-500' : 'text-muted-foreground opacity-80 group-hover:opacity-100'}`}>
                      <Star className={`size-3.5 ${item.favorite ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid min-h-28 place-items-center rounded-xl border border-dashed border-border px-4 py-5 text-center text-[11px] text-muted-foreground">
                {activeCategory === 'recent' ? t('لا توجد ملصقات مستخدمة مؤخرًا بعد.', 'No recently used stickers yet.')
                  : activeCategory === 'favorites' ? t('أضف نجمة للملصقات لتظهر هنا.', 'Favorite stickers will appear here.')
                    : library.items.length ? t('لا توجد ملصقات مطابقة.', 'No matching stickers.')
                      : t('أضف صورًا من زر + لبدء مكتبتك.', 'Use + to add images to your library.')}
              </div>
            )}
            {visible.length > shown.length && <button type="button" onClick={() => setDisplayLimit((limit) => Math.min(visible.length, limit + 80))}
              className="mt-2 min-h-9 w-full rounded-lg border border-border bg-background text-[11px] text-muted-foreground hover:bg-secondary">
              {t('عرض المزيد', 'Show more')} · {shown.length} / {visible.length}
            </button>}
          </div>
        </div>
        {(error || notice) && (
          <div className="shrink-0 px-3 pb-2">
            {error ? <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-[11px] text-destructive">{error}</p>
              : <p role="status" className="rounded-lg bg-[hsl(var(--petrol)/.1)] px-3 py-2 text-center text-[11px] text-foreground">{notice}</p>}
          </div>
        )}
        <nav className="flex h-[3.85rem] shrink-0 items-center gap-1 border-t border-border bg-sidebar/75 px-2" aria-label={t('تصنيفات الملصقات', 'Sticker categories')}>
          <div ref={categoryScrollRef} className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto overscroll-x-contain [scrollbar-width:thin] [touch-action:pan-x]" dir="rtl" data-testid="sticker-category-rail">
            <button type="button" onClick={() => setActiveCategory('recent')} aria-pressed={activeCategory === 'recent'} data-testid="sticker-category-recent"
              aria-label={t('الأخيرة', 'Recent')} title={t('الأخيرة', 'Recent')}
              className={`grid size-10 shrink-0 place-items-center rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${activeCategory === 'recent' ? 'bg-[hsl(var(--petrol)/.14)] text-[hsl(var(--petrol))]' : 'text-muted-foreground hover:bg-secondary'}`}>
              <Clock3 className="size-5" />
            </button>
            <button type="button" onClick={() => setActiveCategory('favorites')} aria-pressed={activeCategory === 'favorites'} data-testid="sticker-category-favorites"
              aria-label={t('المفضلة', 'Favorites')} title={t('المفضلة', 'Favorites')}
              className={`grid size-10 shrink-0 place-items-center rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${activeCategory === 'favorites' ? 'bg-[hsl(var(--petrol)/.14)] text-[hsl(var(--petrol))]' : 'text-muted-foreground hover:bg-secondary'}`}>
              <Star className="size-5" />
            </button>
            <button type="button" onClick={() => setActiveCategory('all')} aria-pressed={activeCategory === 'all'} data-testid="sticker-category-all"
              aria-label={t('الكل', 'All')} title={t('الكل', 'All')}
              className={`grid size-10 shrink-0 place-items-center rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${activeCategory === 'all' ? 'bg-[hsl(var(--petrol)/.14)] text-[hsl(var(--petrol))]' : 'text-muted-foreground hover:bg-secondary'}`}>
              <Grid2X2 className="size-5" />
            </button>
            <button type="button" onClick={() => setActiveCategory('none')} aria-pressed={activeCategory === 'none'} data-testid="sticker-category-no-group"
              aria-label={t('بدون مجموعة', 'No group')} title={t('بدون مجموعة', 'No group')}
              className={`grid size-10 shrink-0 place-items-center rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${activeCategory === 'none' ? 'bg-[hsl(var(--petrol)/.14)] text-[hsl(var(--petrol))]' : 'text-muted-foreground hover:bg-secondary'}`}>
              <Folder className="size-5" />
            </button>
            {orderedGroups.map((group) => {
              const categoryId = `group:${group.id}`;
              return <button key={group.id} type="button" onClick={() => setActiveCategory(categoryId)} aria-pressed={activeCategory === categoryId}
                aria-label={group.name} title={group.name} data-testid={`sticker-category-group-${group.id}`}
                className={`grid size-10 shrink-0 place-items-center rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${activeCategory === categoryId ? 'bg-[hsl(var(--petrol)/.14)] text-[hsl(var(--petrol))]' : 'text-muted-foreground hover:bg-secondary'}`}>
                <span aria-hidden="true" className="text-xl leading-none">{group.icon || '📁'}</span>
              </button>;
            })}
          </div>
          <DropdownMenu dir="rtl">
            <DropdownMenuTrigger asChild>
              <button type="button" aria-label={t('إضافة للملصقات أو إنشاء مجموعة', 'Add stickers or create a group')} title={t('إضافة', 'Add')}
                className="grid size-10 shrink-0 place-items-center rounded-xl bg-[hsl(var(--petrol))] text-white shadow-sm transition-colors hover:bg-[hsl(var(--petrol)/.88)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                data-testid="sticker-category-add">
                <Plus className="size-6" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" side="top" className="theme-chrome min-w-52">
              <DropdownMenuLabel>{t('إضافة إلى المكتبة', 'Add to library')}</DropdownMenuLabel>
              <DropdownMenuItem className="min-h-11" disabled={busy} onSelect={() => uploadRef.current?.click()}><ImagePlus className="size-4" />{t('إضافة صور', 'Add images')}</DropdownMenuItem>
              <DropdownMenuItem className="min-h-11" disabled={busy} onSelect={() => importRef.current?.click()}><Upload className="size-4" />{t('استيراد مجموعة ZIP', 'Import a ZIP collection')}</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="min-h-11" onSelect={() => { openCreateGroup(); setManagerOpen(true); }}><FolderPlus className="size-4" />{t('إنشاء مجموعة جديدة', 'Create a new group')}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </nav>
      </section>,
      document.body,
    )
    : null;

  return (
    <>
    {floatingPicker}
    <Dialog
      open={open && (!onInsert || managerOpen)}
      onOpenChange={(nextOpen) => {
        if (onInsert) {
          if (!nextOpen) setManagerOpen(false);
        } else onOpenChange(nextOpen);
      }}
    >
      <DialogContent dir="rtl" data-testid="sticker-library-manager" className="flex max-h-[94dvh] w-[min(98vw,76rem)] flex-col gap-0 overflow-hidden rounded-2xl border-[hsl(var(--border))] bg-background p-0 shadow-2xl">
        <DialogHeader className="shrink-0 border-b border-border bg-sidebar/70 px-4 py-4 text-right sm:px-6">
          <div className="flex items-start gap-3 pe-8">
            <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[hsl(var(--petrol)/.12)] text-[hsl(var(--petrol))]"><Layers className="size-5" /></div>
            <div className="min-w-0 flex-1">
              <DialogTitle className="font-display text-xl">{t('مكتبة الملصقات', 'Sticker library')}</DialogTitle>
              <DialogDescription className="mt-1 text-right">{t('صورك محفوظة على هذا الجهاز، جاهزة للدروس والسبورة.', 'Your stickers stay on this device, ready for lessons and the whiteboard.')}</DialogDescription>
            </div>
            <span className="rounded-full bg-secondary px-3 py-1.5 text-xs text-muted-foreground">{library.items.length} {t('ملصق', 'stickers')}</span>
            {onInsert && <button type="button" onClick={() => setManagerOpen(false)} data-testid="sticker-manager-back-to-picker"
              className="min-h-9 shrink-0 rounded-lg border border-border bg-background px-3 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground">
              {t('العودة للملصقات', 'Back to stickers')}
            </button>}
          </div>
        </DialogHeader>

        <ToolSettingsPanel asChild variant="body" className="min-h-0 flex-1 p-0">
        <div className="min-h-0 flex-1">
          <div className="space-y-4 p-4 sm:p-6">
            {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"><span className="flex-1">{error}</span><button type="button" onClick={() => setError('')} aria-label={t('إغلاق الرسالة', 'Dismiss message')} className={quietButton}><X className="size-4" /></button></div>}
            {notice && <div role="status" className="rounded-xl border border-[hsl(var(--petrol)/.25)] bg-[hsl(var(--petrol)/.08)] px-4 py-3 text-sm text-foreground">{notice}</div>}

            <section className="flex flex-col gap-3 rounded-2xl border border-border bg-card/70 p-3 sm:flex-row sm:items-center sm:p-4">
              <div className="min-w-0 flex-1">
                <p className="font-display text-sm font-semibold">{t('أضف صورًا إلى مكتبتك', 'Add images to your library')}</p>
                <p className="mt-1 text-xs text-muted-foreground">{t('تُحفظ الملفات محليًا دون رفعها إلى الإنترنت.', 'Files are stored locally and never uploaded.')}</p>
              </div>
              <input ref={uploadRef} type="file" accept="image/*" multiple className="sr-only" onChange={(event) => void uploadFiles(event)} />
              <Button type="button" disabled={busy} onClick={() => uploadRef.current?.click()} className="min-h-11 shrink-0"><ImagePlus />{t('اختيار صور', 'Choose images')}</Button>
              <Button type="button" variant="outline" disabled={busy} onClick={() => void exportZip()} className="min-h-11 shrink-0"><Download />{t('تصدير ZIP', 'Export ZIP')}</Button>
              <input ref={importRef} type="file" accept=".zip,application/zip" className="sr-only" onChange={(event) => {
                chooseImportFile(event);
              }} />
              <Button type="button" variant="outline" disabled={busy} onClick={() => importRef.current?.click()} className="min-h-11 shrink-0"><Upload />{t('استيراد ZIP', 'Import ZIP')}</Button>
            </section>

            {confirmImport && importFile && (
              <section className="space-y-3 rounded-2xl border border-amber-500/35 bg-amber-500/5 p-4" aria-label={t('تأكيد الاستيراد', 'Confirm import')}>
                <div><h3 className="font-semibold">{t('استيراد مكتبة الملصقات', 'Import sticker library')}</h3><p className="mt-1 break-all text-xs text-muted-foreground">{importFile.name} · {(importFile.size / 1024 / 1024).toFixed(1)} MB</p></div>
                <label className="block space-y-1.5 text-sm"><span>{t('طريقة الاستيراد', 'Import mode')}</span>
                  <select value={importMode} onChange={(event) => { setImportMode(event.target.value as 'merge' | 'replace'); setReplaceArmed(false); }} className={fieldClass}>
                    <option value="merge">{t('دمج مع المكتبة الحالية — دون حذف', 'Merge with current library — keep existing data')}</option>
                    <option value="replace">{t('استبدال المكتبة الحالية بالكامل', 'Replace the entire current library')}</option>
                  </select>
                </label>
                {importMode === 'replace' && <p className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{t('تحذير: سيحذف هذا الخيار كل الملصقات والمجموعات الموجودة على هذا الجهاز قبل الاستبدال.', 'Warning: this will delete all stickers and groups currently on this device before replacing them.')}</p>}
                <div className="flex flex-wrap gap-2">
                  {importMode === 'merge' ? <Button type="button" disabled={busy} onClick={() => void performImport()} className="min-h-11">{t('دمج الآن', 'Merge now')}</Button> :
                    replaceArmed ? <Button type="button" variant="destructive" disabled={busy} onClick={() => void performImport()} className="min-h-11">{t('تأكيد الاستبدال الكامل', 'Confirm full replacement')}</Button> :
                      <Button type="button" variant="destructive" disabled={busy} onClick={() => setReplaceArmed(true)} className="min-h-11">{t('متابعة إلى تأكيد الاستبدال…', 'Continue to replacement confirmation…')}</Button>}
                  <Button type="button" variant="outline" onClick={() => { setConfirmImport(false); setReplaceArmed(false); setImportFile(null); if (importRef.current) importRef.current.value = ''; }}>{t('إلغاء', 'Cancel')}</Button>
                </div>
              </section>
            )}

            <section className="grid gap-2 rounded-2xl border border-border bg-card/50 p-3 sm:grid-cols-[minmax(12rem,1fr)_minmax(10rem,.55fr)]">
              <label className="relative block">
                <Search className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('ابحث بالاسم أو الوصف أو الوسوم…', 'Search names, descriptions or tags…')} className={`${fieldClass} ps-10`} />
              </label>
              <input value={tagFilter} onChange={(event) => setTagFilter(event.target.value)} placeholder={t('تصفية بوسم…', 'Filter by tag…')} aria-label={t('تصفية حسب الوسم', 'Filter by tag')} className={fieldClass} />
            </section>
            <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
              <div className="min-w-0 space-y-3">
                {selected.length > 0 && (
                  <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-background/95 p-2 shadow-sm backdrop-blur">
                    <span className="me-auto px-2 text-sm">{selected.length} {t('محدد', 'selected')}</span>
                    <Button type="button" variant="outline" className="min-h-10" onClick={() => setSelected([])}>{t('إلغاء التحديد', 'Clear selection')}</Button>
                    <DropdownMenu dir="rtl">
                      <DropdownMenuTrigger asChild>
                        <Button type="button" variant="outline" disabled={busy} className="min-h-10"><FolderPlus className="size-4" />{t('إضافة إلى مجموعة', 'Add to group')}</Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="theme-chrome max-h-72 min-w-52 overflow-y-auto">
                        <DropdownMenuLabel>{t('اختر مجموعة', 'Choose a group')}</DropdownMenuLabel>
                        <DropdownMenuItem className="min-h-11" onSelect={() => assignToGroup(selected, null)}><Folder className="size-4" />{t('بدون مجموعة', 'No group')}</DropdownMenuItem>
                        {library.groups.map((group) => <DropdownMenuItem key={group.id} className="min-h-11" onSelect={() => assignToGroup(selected, group.id)}><span aria-hidden="true">{group.icon}</span>{group.name}</DropdownMenuItem>)}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem className="min-h-11" onSelect={() => openCreateGroup(selected)}><Plus className="size-4" />{t('إنشاء مجموعة جديدة', 'Create a new group')}</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                    {confirmDelete.length > 0 ? <>
                      <span className="w-full text-xs text-destructive">{t('سيتم حذف الملصقات المحددة نهائيًا من هذا الجهاز.', 'Selected stickers will be permanently deleted from this device.')}</span>
                      <Button type="button" variant="destructive" disabled={busy} onClick={() => void deleteItems(confirmDelete)} className="min-h-10">{t('تأكيد الحذف', 'Confirm delete')}</Button>
                      <Button type="button" variant="outline" onClick={() => setConfirmDelete([])} className="min-h-10">{t('إلغاء', 'Cancel')}</Button>
                    </> : <Button type="button" variant="destructive" disabled={busy} onClick={() => setConfirmDelete([...selected])} className="min-h-10"><Trash2 />{t('حذف المحدد', 'Delete selected')}</Button>}
                  </div>
                )}
                {visible.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-border bg-card/50 px-6 py-12 text-center">
                    <div className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl bg-secondary text-muted-foreground"><ImagePlus className="size-5" /></div>
                    <h3 className="font-display font-semibold">
                      {activeCategory === 'recent' ? t('لا توجد ملصقات مستخدمة مؤخرًا', 'No recent stickers yet') :
                        activeCategory === 'favorites' ? t('أضف ملصقات إلى المفضلة بنجمة البطاقة', 'Mark stickers with the star to save favorites') :
                          library.items.length ? t('لا توجد نتائج مطابقة', 'No matching stickers') : t('ابدأ بمكتبتك المحلية', 'Start your local library')}
                    </h3>
                    <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
                      {activeCategory === 'recent' ? t('ستظهر هنا الملصقات بعد إدراجها في صفحة PDF أو السبورة.', 'Stickers appear here after you insert them into a PDF page or whiteboard.') :
                        activeCategory === 'favorites' ? t('استخدم زر النجمة على بطاقة الملصق لإضافته أو إزالته من هنا.', 'Use the star on a sticker card to add or remove it here.') :
                          library.items.length ? t('جرّب كلمة بحث أخرى أو أزل أحد عوامل التصفية.', 'Try another search or clear a filter.') :
                            t('أضف صورًا تعليمية أو قصاصاتك المفضلة. تبقى محفوظة على هذا الجهاز.', 'Add teaching visuals or favorite cutouts. They remain stored on this device.')}
                    </p>
                    {!library.items.length && <Button type="button" onClick={() => uploadRef.current?.click()} className="mt-4 min-h-11"><ImagePlus />{t('إضافة صور', 'Add images')}</Button>}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                    {shown.map((item) => {
                      const group = library.groups.find((entry) => entry.id === item.groupId);
                       const isEditing = editingId === item.id && draft;
                       const cropPreview = isEditing && draft ? draft.crop : item.crop;
                      return (
                        <article key={item.id} className={`overflow-hidden rounded-2xl border bg-card ${selected.includes(item.id) ? 'border-[hsl(var(--petrol))] ring-1 ring-[hsl(var(--petrol)/.35)]' : 'border-border'}`}>
                           <div className="relative grid aspect-square place-items-center overflow-hidden bg-[linear-gradient(45deg,hsl(var(--muted)/.5)_25%,transparent_25%,transparent_75%,hsl(var(--muted)/.5)_75%),linear-gradient(45deg,hsl(var(--muted)/.5)_25%,transparent_25%,transparent_75%,hsl(var(--muted)/.5)_75%)] [background-position:0_0,8px_8px] [background-size:16px_16px]">
                             {onInsert ? <button type="button" disabled={busy} onClick={() => void insert(item)} aria-label={t(`إدراج الملصق ${item.name}`, `Insert sticker ${item.name}`)} className="absolute inset-0 z-0 cursor-pointer disabled:cursor-wait">
                               <StickerPreview item={item} crop={cropPreview} fallback={t('معاينة غير متاحة', 'Preview unavailable')} />
                             </button> : <StickerPreview item={item} crop={cropPreview} fallback={t('معاينة غير متاحة', 'Preview unavailable')} />}
                             <label className="absolute start-2 top-2 z-10 grid size-10 cursor-pointer place-items-center rounded-xl border border-border bg-background/95 shadow-sm" aria-label={t('تحديد الملصق', 'Select sticker')}>
                              <input type="checkbox" checked={selected.includes(item.id)} onChange={() => toggleSelected(item.id)} className="size-4 accent-[hsl(var(--petrol))]" />
                            </label>
                             <button type="button" onClick={() => toggleFavorite(item)} aria-pressed={item.favorite} aria-label={item.favorite ? t('إزالة من المفضلة', 'Remove from favorites') : t('إضافة إلى المفضلة', 'Add to favorites')}
                               className={`absolute end-2 top-2 z-10 grid size-10 place-items-center rounded-xl border border-border bg-background/95 shadow-sm ${item.favorite ? 'text-amber-500' : 'text-muted-foreground'}`}>
                               <Star className={`size-5 ${item.favorite ? 'fill-current' : ''}`} />
                             </button>
                          </div>
                          <div className="space-y-2 p-3">
                            <div className="min-w-0">
                              <h3 className="truncate text-sm font-semibold" title={item.name}>{item.name}</h3>
                              <p className="mt-1 truncate text-[11px] text-muted-foreground">{group?.name ?? t('بدون مجموعة', 'No group')} · {item.width} × {item.height}</p>
                            </div>
                            {item.tags.length > 0 && <div className="flex max-h-12 flex-wrap gap-1 overflow-hidden">{item.tags.slice(0, 4).map((tag) => <span key={tag} className="rounded-full bg-secondary px-2 py-1 text-[10px] text-muted-foreground">#{tag}</span>)}</div>}
                             <div className={`grid ${onInsert ? 'grid-cols-4' : 'grid-cols-3'} gap-1.5`}>
                              <button type="button" onClick={() => startEdit(item)} className={`${quietButton} w-full`} aria-label={t('تعديل الملصق', 'Edit sticker')}><Pencil /></button>
                              <button type="button" onClick={() => void download(item)} className={`${quietButton} w-full`} aria-label={t('تنزيل الصورة', 'Download image')}><Download /></button>
                               <DropdownMenu dir="rtl">
                                 <DropdownMenuTrigger asChild><button type="button" className={quietButton} aria-label={t('إضافة إلى مجموعة', 'Add to group')}><FolderPlus className="size-4" /></button></DropdownMenuTrigger>
                                 <DropdownMenuContent align="end" className="theme-chrome max-h-72 min-w-52 overflow-y-auto">
                                   <DropdownMenuLabel>{t('اختر مجموعة', 'Choose a group')}</DropdownMenuLabel>
                                   <DropdownMenuItem className="min-h-11" onSelect={() => assignToGroup([item.id], null)}><Folder className="size-4" />{t('بدون مجموعة', 'No group')}</DropdownMenuItem>
                                   {library.groups.map((entry) => <DropdownMenuItem key={entry.id} className="min-h-11" onSelect={() => assignToGroup([item.id], entry.id)}><span aria-hidden="true">{entry.icon}</span>{entry.name}</DropdownMenuItem>)}
                                   <DropdownMenuSeparator />
                                   <DropdownMenuItem className="min-h-11" onSelect={() => openCreateGroup([item.id])}><Plus className="size-4" />{t('إنشاء مجموعة جديدة', 'Create a new group')}</DropdownMenuItem>
                                 </DropdownMenuContent>
                               </DropdownMenu>
                              {onInsert && <Button type="button" disabled={busy} onClick={() => void insert(item)} className="col-span-1 min-h-10 px-1 text-xs">{t('إدراج', 'Insert')}</Button>}
                            </div>
                          </div>
                          {isEditing && draft && (
                            <div className="space-y-3 border-t border-border bg-secondary/30 p-3">
                              <label className="block space-y-1 text-xs"><span>{t('الاسم', 'Name')}</span><input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} className={`${fieldClass} h-10`} /></label>
                              <label className="block space-y-1 text-xs"><span>{t('الوصف', 'Description')}</span><textarea rows={2} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} className="w-full resize-y rounded-xl border border-border bg-background p-2.5 text-sm" /></label>
                              <label className="block space-y-1 text-xs"><span>{t('الوسوم، افصل بينها بفاصلة', 'Tags, separated by commas')}</span><input value={draft.tags.join(', ')} onChange={(event) => setDraft({ ...draft, tags: event.target.value.split(',').map((tag) => tag.trim()).filter(Boolean) })} className={`${fieldClass} h-10`} /></label>
                              <label className="block space-y-1 text-xs"><span>{t('المجموعة', 'Group')}</span><select value={draft.groupId ?? ''} onChange={(event) => setDraft({ ...draft, groupId: event.target.value || null })} className={`${fieldClass} h-10`}><option value="">{t('بدون مجموعة', 'No group')}</option>{library.groups.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select></label>
                              <div className="rounded-xl border border-border bg-background p-3">
                                <div className="mb-2 flex items-center gap-2 text-xs font-medium"><Scissors className="size-4 text-[hsl(var(--petrol))]" />{t('هوامش القص غير الإتلافي', 'Non-destructive crop margins')}</div>
                                <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                                  {(['top', 'right', 'bottom', 'left'] as const).map((side) => <label key={side} className="space-y-1 text-[11px]"><span>{t(({ top: 'أعلى', right: 'يمين', bottom: 'أسفل', left: 'يسار' } as const)[side], ({ top: 'Top', right: 'Right', bottom: 'Bottom', left: 'Left' } as const)[side])} · {Math.round(draft.crop[side] * 100)}%</span><input type="range" min="0" max="45" value={Math.round(draft.crop[side] * 100)} onChange={(event) => setDraft({ ...draft, crop: { ...draft.crop, [side]: Number(event.target.value) / 100 } })} className="block min-h-8 w-full accent-[hsl(var(--petrol))]" /></label>)}
                                </div>
                                <button type="button" onClick={() => setDraft({ ...draft, crop: { ...zeroCrop } })} className="mt-2 min-h-9 rounded-lg px-2 text-xs text-[hsl(var(--petrol))] underline underline-offset-2">{t('إعادة ضبط القص', 'Reset crop')}</button>
                              </div>
                              <div className="space-y-2 rounded-xl border border-border bg-background p-3">
                                <p className="text-xs font-medium">{t('إزالة لون الخلفية محليًا', 'Remove a background color locally')}</p>
                                 <p className="text-[11px] leading-relaxed text-muted-foreground">{t('تعمل أفضل مع خلفية موحّدة اللون؛ هذه أداة محلية بسيطة وليست إزالة ذكية للحواف المعقدة.', 'Works best with a uniform background. This is a local color-key tool, not AI edge removal.')}</p>
                                <div className="flex items-center gap-3"><input type="color" aria-label={t('لون الخلفية المراد إزالته', 'Background color to remove')} value={backgroundColor} onChange={(event) => setBackgroundColor(event.target.value)} className="size-11 cursor-pointer rounded-lg border border-border bg-background p-1" /><label className="min-w-0 flex-1 text-xs">{t('التفاوت', 'Tolerance')} · {tolerance}<input type="range" min="0" max="180" value={tolerance} onChange={(event) => setTolerance(Number(event.target.value))} className="mt-1 block min-h-8 w-full accent-[hsl(var(--petrol))]" /></label></div>
                                <Button type="button" variant="outline" disabled={busy} onClick={() => void removeBackground(item)} className="min-h-10 w-full">{t('إزالة اللون المحدد', 'Remove selected color')}</Button>
                                {item.currentBlobKey !== item.originalBlobKey && <Button type="button" variant="outline" disabled={busy} onClick={() => void restoreOriginal(item)} className="min-h-10 w-full"><RotateCcw />{t('استعادة الصورة الأصلية', 'Restore original image')}</Button>}
                              </div>
                              <input ref={replaceRef} type="file" accept="image/*" className="sr-only" onChange={(event) => void replaceImage(event)} />
                              <Button type="button" variant="outline" disabled={busy} onClick={() => { replaceIdRef.current = item.id; replaceRef.current?.click(); }} className="min-h-10 w-full"><ImagePlus />{t('استبدال الصورة', 'Replace image')}</Button>
                              <div className="flex gap-2"><Button type="button" onClick={saveEdit} className="min-h-10 flex-1"><Check />{t('حفظ', 'Save')}</Button><Button type="button" variant="outline" onClick={() => { setEditingId(null); setDraft(null); }} className="min-h-10">{t('إغلاق', 'Close')}</Button></div>
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
                {visible.length > shown.length && <Button type="button" variant="outline" onClick={() => setDisplayLimit((limit) => Math.min(visible.length, limit + 80))} className="min-h-11 w-full">
                  {t('عرض المزيد', 'Show more')} · {shown.length} / {visible.length}
                </Button>}
              </div>

              <aside className="space-y-3 rounded-2xl border border-border bg-card/70 p-4">
                <div><h2 className="font-display text-base font-semibold">{t('مجموعات الملصقات', 'Sticker groups')}</h2><p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t('رتّب القصاصات بحسب الدرس أو الموضوع.', 'Organize cutouts by lesson or subject.')}</p></div>
                <form onSubmit={createGroup} className="flex gap-2">
                  <input value={groupIcon} onChange={(event) => setGroupIcon(event.target.value)} maxLength={6} aria-label={t('أيقونة المجموعة', 'Group icon')} className={`${fieldClass} h-11 w-14 shrink-0 px-1 text-center`} />
                  <input value={groupName} onChange={(event) => setGroupName(event.target.value)} placeholder={t('اسم المجموعة', 'Group name')} aria-label={t('اسم المجموعة الجديدة', 'New group name')} className={`${fieldClass} min-w-0`} />
                  <Button type="submit" disabled={!groupName.trim()} aria-label={t('إنشاء مجموعة', 'Create group')} className="size-11 shrink-0 p-0"><Plus /></Button>
                </form>
                <div className="space-y-2">
                  {orderedGroups.map((group, index) => <div key={group.id} className="rounded-xl border border-border bg-background p-2.5">
                    {renamingGroup === group.id ? <div className="flex gap-2">
                      <input value={renameIconValue} onChange={(event) => setRenameIconValue(event.target.value)} maxLength={6} className={`${fieldClass} h-10 w-12 shrink-0 px-1 text-center`} aria-label={t('أيقونة المجموعة', 'Group icon')} />
                      <input autoFocus value={renameValue} onChange={(event) => setRenameValue(event.target.value)} className={`${fieldClass} h-10 min-w-0`} aria-label={t('اسم المجموعة الجديد', 'New group name')} />
                      <button type="button" className={quietButton} onClick={saveGroupName} aria-label={t('حفظ الاسم', 'Save name')}><Check /></button>
                      <button type="button" className={quietButton} onClick={() => setRenamingGroup(null)} aria-label={t('إلغاء', 'Cancel')}><X /></button>
                    </div> : <div className="flex items-center gap-2">
                      <span aria-hidden="true" className="text-lg">{group.icon}</span>
                      <span className="min-w-0 flex-1 truncate text-sm">{group.name}<span className="ms-2 text-xs text-muted-foreground">{library.items.filter((item) => item.groupId === group.id).length}</span></span>
                      <DropdownMenu dir="rtl">
                        <DropdownMenuTrigger asChild><button type="button" className={quietButton} aria-label={t('خيارات المجموعة', 'Group options')}><MoreVertical className="size-4" /></button></DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="theme-chrome min-w-48">
                          <DropdownMenuItem className="min-h-11" disabled={index === 0} onSelect={() => { moveStickerGroup(group.id, -1); refresh(); }}><ArrowUp className="size-4" />{t('تحريك لأعلى', 'Move up')}</DropdownMenuItem>
                          <DropdownMenuItem className="min-h-11" disabled={index === orderedGroups.length - 1} onSelect={() => { moveStickerGroup(group.id, 1); refresh(); }}><ArrowDown className="size-4" />{t('تحريك لأسفل', 'Move down')}</DropdownMenuItem>
                          <DropdownMenuItem className="min-h-11" disabled={busy} onSelect={() => void exportGroup(group.id, group.name)}><Download className="size-4" />{t('تصدير المجموعة', 'Export group')}</DropdownMenuItem>
                          <DropdownMenuItem className="min-h-11" onSelect={() => { setRenamingGroup(group.id); setRenameValue(group.name); setRenameIconValue(group.icon); }}><Pencil className="size-4" />{t('إعادة تسمية وتغيير الرمز', 'Rename and change icon')}</DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem className="min-h-11 text-destructive focus:text-destructive" onSelect={() => setConfirmGroupDelete(confirmGroupDelete === group.id ? null : group.id)}><Trash2 className="size-4" />{t('حذف المجموعة', 'Delete group')}</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>}
                    {confirmGroupDelete === group.id && <div className="mt-2 space-y-2 rounded-lg bg-destructive/5 p-2 text-xs"><p>{t('سيؤدي حذف المجموعة إلى نقل ملصقاتها إلى «بدون مجموعة»؛ لن تُحذف الصور.', 'Deleting this group moves its stickers to “No group”; images will not be deleted.')}</p><div className="flex gap-2"><Button type="button" variant="destructive" onClick={() => deleteGroup(group.id)} className="min-h-9 flex-1">{t('تأكيد الحذف', 'Confirm delete')}</Button><Button type="button" variant="outline" onClick={() => setConfirmGroupDelete(null)} className="min-h-9">{t('إلغاء', 'Cancel')}</Button></div></div>}
                  </div>)}
                  {library.groups.length === 0 && <p className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">{t('لم تُنشأ مجموعات بعد.', 'No groups yet.')}</p>}
                </div>
                <div className="rounded-xl bg-[hsl(var(--petrol)/.08)] p-3 text-xs leading-relaxed text-muted-foreground"><Tag className="mb-2 size-4 text-[hsl(var(--petrol))]" />{t('يمكنك استخدام الوسوم والبحث للوصول السريع. النسخة الاحتياطية ZIP تتضمن الصور الأصلية والمعدلة.', 'Use tags and search for quick access. The ZIP backup includes original and edited images.')}</div>
              </aside>
            </section>
          </div>
        </div>
        </ToolSettingsPanel>
        {createGroupPrompt && (
          <form onSubmit={createGroup} className="flex shrink-0 flex-wrap items-center gap-2 border-t border-border bg-card/90 px-4 py-2.5 sm:px-6" aria-label={t('إنشاء مجموعة ملصقات', 'Create sticker group')}>
            <span className="text-sm font-medium">{pendingGroupAssignment.length ? t('إنشاء مجموعة وإضافة الملصق إليها', 'Create a group and add the sticker') : t('مجموعة جديدة', 'New group')}</span>
            <input value={groupIcon} onChange={(event) => setGroupIcon(event.target.value)} maxLength={6} aria-label={t('أيقونة المجموعة', 'Group icon')} className={`${fieldClass} h-10 w-14 shrink-0 px-1 text-center`} />
            <input autoFocus value={groupName} onChange={(event) => setGroupName(event.target.value)} placeholder={t('اسم المجموعة', 'Group name')} aria-label={t('اسم المجموعة الجديدة', 'New group name')} className={`${fieldClass} h-10 min-w-0 flex-1`} />
            <Button type="submit" disabled={!groupName.trim()} className="min-h-10"><Check />{t('إنشاء', 'Create')}</Button>
            <Button type="button" variant="outline" onClick={() => { setCreateGroupPrompt(false); setPendingGroupAssignment([]); }} className="min-h-10"><X />{t('إلغاء', 'Cancel')}</Button>
          </form>
        )}
        <nav className="flex shrink-0 items-center gap-2 border-t border-border bg-sidebar/75 px-3 py-2.5 sm:px-5" aria-label={t('تصنيفات الملصقات', 'Sticker categories')}>
          <div ref={categoryScrollRef} className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto overscroll-x-contain py-0.5 [scrollbar-width:thin] [touch-action:pan-x]" dir="rtl" data-testid="sticker-category-rail">
            <button type="button" onClick={() => setActiveCategory('recent')} aria-pressed={activeCategory === 'recent'} data-testid="sticker-category-recent"
              className={`grid min-h-12 min-w-14 shrink-0 place-items-center gap-0.5 rounded-xl px-2 text-[10px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${activeCategory === 'recent' ? 'bg-[hsl(var(--petrol)/.14)] text-[hsl(var(--petrol))]' : 'text-muted-foreground hover:bg-secondary'}`}>
              <Clock3 className="size-5" /><span>{t('الأخيرة', 'Recent')}</span>
            </button>
            <button type="button" onClick={() => setActiveCategory('favorites')} aria-pressed={activeCategory === 'favorites'} data-testid="sticker-category-favorites"
              className={`grid min-h-12 min-w-14 shrink-0 place-items-center gap-0.5 rounded-xl px-2 text-[10px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${activeCategory === 'favorites' ? 'bg-[hsl(var(--petrol)/.14)] text-[hsl(var(--petrol))]' : 'text-muted-foreground hover:bg-secondary'}`}>
              <Star className="size-5" /><span>{t('المفضلة', 'Favorites')}</span>
            </button>
            {orderedGroups.map((group) => {
              const categoryId = `group:${group.id}`;
              return <button key={group.id} type="button" onClick={() => setActiveCategory(categoryId)} aria-pressed={activeCategory === categoryId}
                aria-label={group.name} title={group.name} data-testid={`sticker-category-group-${group.id}`}
                className={`grid min-h-12 min-w-14 shrink-0 place-items-center gap-0.5 rounded-xl px-2 text-[10px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${activeCategory === categoryId ? 'bg-[hsl(var(--petrol)/.14)] text-[hsl(var(--petrol))]' : 'text-muted-foreground hover:bg-secondary'}`}>
                <span aria-hidden="true" className="text-xl leading-none">{group.icon || '📁'}</span><span className="max-w-20 truncate">{group.name}</span>
              </button>;
            })}
            <button type="button" onClick={() => setActiveCategory('none')} aria-pressed={activeCategory === 'none'} data-testid="sticker-category-no-group"
              className={`grid min-h-12 min-w-14 shrink-0 place-items-center gap-0.5 rounded-xl px-2 text-[10px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${activeCategory === 'none' ? 'bg-[hsl(var(--petrol)/.14)] text-[hsl(var(--petrol))]' : 'text-muted-foreground hover:bg-secondary'}`}>
              <Folder className="size-5" /><span>{t('بدون مجموعة', 'No group')}</span>
            </button>
            <button type="button" onClick={() => setActiveCategory('all')} aria-pressed={activeCategory === 'all'} data-testid="sticker-category-all"
              className={`grid min-h-12 min-w-14 shrink-0 place-items-center gap-0.5 rounded-xl px-2 text-[10px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${activeCategory === 'all' ? 'bg-[hsl(var(--petrol)/.14)] text-[hsl(var(--petrol))]' : 'text-muted-foreground hover:bg-secondary'}`}>
              <Grid2X2 className="size-5" /><span>{t('الكل', 'All')}</span>
            </button>
          </div>
          <DropdownMenu dir="rtl">
            <DropdownMenuTrigger asChild>
              <button type="button" aria-label={t('إضافة للملصقات أو إنشاء مجموعة', 'Add stickers or create a group')} title={t('إضافة', 'Add')}
                className="grid size-12 shrink-0 place-items-center rounded-xl bg-[hsl(var(--petrol))] text-white shadow-sm transition-colors hover:bg-[hsl(var(--petrol)/.88)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                data-testid="sticker-category-add">
                <Plus className="size-6" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" side="top" className="theme-chrome min-w-56">
              <DropdownMenuLabel>{t('إضافة إلى المكتبة', 'Add to library')}</DropdownMenuLabel>
              <DropdownMenuItem className="min-h-11" disabled={busy} onSelect={() => uploadRef.current?.click()}><ImagePlus className="size-4" />{t('إضافة صور', 'Add images')}</DropdownMenuItem>
              <DropdownMenuItem className="min-h-11" disabled={busy} onSelect={() => importRef.current?.click()}><Upload className="size-4" />{t('استيراد مجموعة ZIP', 'Import a ZIP collection')}</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="min-h-11" onSelect={() => openCreateGroup()}><FolderPlus className="size-4" />{t('إنشاء مجموعة جديدة', 'Create a new group')}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </nav>
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border bg-sidebar/50 px-4 py-3 sm:px-6">
          <p className="text-xs text-muted-foreground">{onInsert ? t('وضع إدارة المكتبة — لا يتم إدراج الملصقات من هذه الشاشة.', 'Library management mode — stickers are not inserted from this screen.') : t('وضع إدارة المكتبة — لا يتم إدراج الملصقات.', 'Library management mode — stickers are not inserted.')}</p>
          <Button type="button" variant="outline" onClick={closeManagerOrLibrary} className="min-h-10">
            {onInsert ? <Layers /> : <X />}{onInsert ? t('العودة للوحة الملصقات', 'Back to picker') : t('إغلاق', 'Close')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
    </>
  );
}
