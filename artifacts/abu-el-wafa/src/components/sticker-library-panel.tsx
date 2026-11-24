import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowDown, ArrowUp, Check, Clock3, Download, Folder, FolderPlus, Grid2X2, ImagePlus, Layers, MoreVertical,
  Pencil, Plus, RotateCcw, Search, Scissors, Star, Trash2, Upload, X,
} from 'lucide-react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useSettings } from '@/lib/settings';
import {
  addSticker, assignStickersToGroup, createStickerGroup, exportStickerGroupZip, exportStickerLibraryZip, moveStickerGroup,
  getStickerBlob, getStickerFile, importStickerLibraryZip, readStickerLibrary, recordStickerUse,
  removeSticker, removeStickerBackground, removeStickerGroup, renameStickerGroup, replaceStickerImage,
  restoreStickerOriginal, setStickerFavorite, subscribeStickerLibrary, updateSticker,
  type StickerCrop, type StickerItem, type StickerLibrary,
} from '@/lib/sticker-library';

type Props = {
  open: boolean;
  onOpenChange(open: boolean): void;
  onInsert?: (file: File, crop: StickerCrop) => void | Promise<void>;
};

const CATEGORY_KEY = 'aew:sticker-library-active-category:v1';
const inputClass = 'h-10 w-full rounded-xl border border-border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring';
const iconButtonClass = 'grid size-9 shrink-0 place-items-center rounded-lg border border-border bg-background text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50';
const zeroCrop = { left: 0, top: 0, right: 0, bottom: 0 };

function StickerPreview({ item, crop }: { item: StickerItem; crop: StickerCrop }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    void getStickerBlob(item).then((blob) => {
      if (blob && active) {
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      }
    }).catch(() => setUrl(null));
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [item.currentBlobKey]);
  return url
    ? <img src={url} alt={item.name} loading="lazy"
      style={{ clipPath: `inset(${crop.top * 100}% ${crop.right * 100}% ${crop.bottom * 100}% ${crop.left * 100}%)` }}
      className="max-h-full max-w-full object-contain p-2" />
    : <span className="text-[10px] text-muted-foreground">…</span>;
}

export default function StickerLibraryPanel({ open, onOpenChange, onInsert }: Props) {
  const { t } = useSettings();
  const [initial] = useState(() => {
    try { return { library: readStickerLibrary(), error: '' }; }
    catch (cause) {
      return {
        library: { version: 1 as const, items: [], groups: [] },
        error: cause instanceof Error ? cause.message : 'تعذرت قراءة مكتبة الملصقات.',
      };
    }
  });
  const [library, setLibrary] = useState<StickerLibrary>(initial.library);
  const [error, setError] = useState(initial.error);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [activeCategory, setActiveCategory] = useState(() => {
    try { return localStorage.getItem(CATEGORY_KEY) ?? 'all'; } catch { return 'all'; }
  });
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [displayLimit, setDisplayLimit] = useState(80);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Pick<StickerItem, 'name' | 'description' | 'tags' | 'groupId' | 'crop'> | null>(null);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [addImagesAfterCreate, setAddImagesAfterCreate] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupIcon, setGroupIcon] = useState('📁');
  const [renamingGroup, setRenamingGroup] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [renameIconValue, setRenameIconValue] = useState('');
  const [confirmGroupDelete, setConfirmGroupDelete] = useState<string | null>(null);
  const [confirmStickerDelete, setConfirmStickerDelete] = useState<string | null>(null);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [replaceArmed, setReplaceArmed] = useState(false);
  const [backgroundColor, setBackgroundColor] = useState('#ffffff');
  const [tolerance, setTolerance] = useState(24);
  const uploadRef = useRef<HTMLInputElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const replaceRef = useRef<HTMLInputElement>(null);
  const replaceIdRef = useRef<string | null>(null);
  const uploadGroupRef = useRef<string | null>(null);
  const importGroupRef = useRef<string | null>(null);
  const rootRef = useRef<HTMLElement>(null);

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
    try { localStorage.setItem(CATEGORY_KEY, activeCategory); } catch { /* Keep the current category in memory. */ }
  }, [activeCategory]);
  useEffect(() => {
    if (activeCategory.startsWith('group:') && !library.groups.some((group) => group.id === activeCategory.slice(6))) {
      setActiveCategory('all');
    }
  }, [activeCategory, library.groups]);
  useEffect(() => { setDisplayLimit(80); }, [activeCategory, query]);
  useEffect(() => {
    if (!open) return;
    const onOutside = (event: PointerEvent) => {
      if (!(event.target instanceof Element)) return;
      if (rootRef.current?.contains(event.target) || event.target.closest('[data-radix-popper-content-wrapper]')) return;
      onOpenChange(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('[data-radix-popper-content-wrapper]')) onOpenChange(false);
    };
    document.addEventListener('pointerdown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [onOpenChange, open]);

  const orderedGroups = useMemo(() => [...library.groups].sort((a, b) => a.order - b.order || a.createdAt - b.createdAt), [library.groups]);
  const activeGroup = activeCategory.startsWith('group:')
    ? orderedGroups.find((group) => group.id === activeCategory.slice(6)) ?? null
    : null;
  const visible = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    let items = [...library.items];
    if (activeCategory === 'recent') items = items.filter((item) => item.lastUsedAt !== null).sort((a, b) => (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0));
    else if (activeCategory === 'favorites') items = items.filter((item) => item.favorite).sort((a, b) => a.order - b.order);
    else if (activeCategory === 'none') items = items.filter((item) => item.groupId === null).sort((a, b) => a.order - b.order);
    else if (activeGroup) items = items.filter((item) => item.groupId === activeGroup.id).sort((a, b) => a.order - b.order);
    else items.sort((a, b) => a.order - b.order);
    return items.filter((item) => {
      if (!needle) return true;
      const group = orderedGroups.find((entry) => entry.id === item.groupId)?.name ?? '';
      return [item.name, item.description, group, ...item.tags].some((value) => value.toLocaleLowerCase().includes(needle));
    });
  }, [activeCategory, activeGroup, library.items, orderedGroups, query]);
  const shown = visible.slice(0, displayLimit);
  const recentItems = useMemo(
    () => [...library.items].filter((item) => item.lastUsedAt !== null).sort((a, b) => (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0)).slice(0, 4),
    [library.items],
  );
  const editingItem = editingId ? library.items.find((item) => item.id === editingId) : undefined;
  const categoryTitle = activeGroup?.name
    ?? (activeCategory === 'recent' ? t('الأخيرة', 'Recent')
      : activeCategory === 'favorites' ? t('المفضلة', 'Favorites')
        : activeCategory === 'none' ? t('بدون مجموعة', 'No group')
          : t('كل الملصقات', 'All stickers'));
  const fail = (cause: unknown) => setError(cause instanceof Error ? cause.message : t('حدث خطأ غير متوقع.', 'Something went wrong.'));
  const startEdit = (item: StickerItem) => {
    setError('');
    setEditingId(item.id);
    setDraft({ name: item.name, description: item.description, tags: [...item.tags], groupId: item.groupId, crop: { ...item.crop } });
  };
  const saveEdit = () => {
    if (!editingId || !draft) return;
    try {
      updateSticker(editingId, { ...draft, name: draft.name.trim() || t('ملصق بدون اسم', 'Untitled sticker'), tags: draft.tags.map((tag) => tag.trim()).filter(Boolean) });
      setEditingId(null);
      setDraft(null);
      refresh();
      setNotice(t('تم حفظ التعديلات محليًا.', 'Changes saved locally.'));
    } catch (cause) { fail(cause); }
  };
  const uploadImages = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (!files.length) return;
    const groupId = uploadGroupRef.current;
    uploadGroupRef.current = null;
    setBusy(true); setError(''); setNotice('');
    try {
      for (const file of files) await addSticker(file, { groupId });
      refresh();
      setNotice(groupId
        ? t(`أُضيف ${files.length} من الصور إلى المجموعة.`, `${files.length} images added to the group.`)
        : t(`أُضيف ${files.length} من الصور إلى المكتبة العامة.`, `${files.length} images added to the main library.`));
    } catch (cause) { fail(cause); }
    finally { setBusy(false); }
  };
  const startUpload = (groupId: string | null) => {
    uploadGroupRef.current = groupId;
    uploadRef.current?.click();
  };
  const createGroup = (event: FormEvent) => {
    event.preventDefault();
    try {
      const group = createStickerGroup(groupName, groupIcon);
      setGroupName(''); setGroupIcon('📁'); setCreateGroupOpen(false);
      refresh();
      setActiveCategory(`group:${group.id}`);
      setNotice(t('تم إنشاء المجموعة.', 'Group created.'));
      if (addImagesAfterCreate) {
        uploadGroupRef.current = group.id;
        window.requestAnimationFrame(() => uploadRef.current?.click());
      }
      setAddImagesAfterCreate(false);
    } catch (cause) { fail(cause); }
  };
  const beginCreateGroup = () => {
    setCreateGroupOpen(true);
    setAddImagesAfterCreate(false);
    setGroupName('');
    setGroupIcon('📁');
  };
  const chooseImport = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    setImportFile(file);
    setImportMode('merge');
    setReplaceArmed(false);
    if (!file) importGroupRef.current = null;
  };
  const startImport = (groupId: string | null) => {
    importGroupRef.current = groupId;
    importRef.current?.click();
  };
  const importZip = async () => {
    if (!importFile) return;
    const targetGroupId = importGroupRef.current;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await importStickerLibraryZip(importFile, targetGroupId ? 'merge' : importMode, { targetGroupId: targetGroupId ?? undefined });
      setImportFile(null); setReplaceArmed(false); importGroupRef.current = null;
      if (importRef.current) importRef.current.value = '';
      if (targetGroupId) setActiveCategory(`group:${targetGroupId}`);
      refresh();
      setNotice(t(`تم استيراد ${result.imported} ملصق و${result.groups} مجموعة.`, `${result.imported} stickers and ${result.groups} groups imported.`));
    } catch (cause) { fail(cause); }
    finally { setBusy(false); }
  };
  const saveGroupName = () => {
    if (!renamingGroup) return;
    try {
      renameStickerGroup(renamingGroup, renameValue, renameIconValue);
      setRenamingGroup(null); setRenameValue(''); setRenameIconValue('');
      refresh();
    } catch (cause) { fail(cause); }
  };
  const deleteGroup = (id: string) => {
    try {
      removeStickerGroup(id);
      setConfirmGroupDelete(null);
      if (activeCategory === `group:${id}`) setActiveCategory('all');
      refresh();
      setNotice(t('حُذفت المجموعة ونُقلت ملصقاتها إلى «بدون مجموعة».', 'Group deleted; its stickers were moved to “No group”.'));
    } catch (cause) { fail(cause); }
  };
  const exportZip = async (groupId?: string) => {
    setBusy(true); setError('');
    try {
      const blob = groupId ? await exportStickerGroupZip(groupId) : await exportStickerLibraryZip();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      const group = orderedGroups.find((entry) => entry.id === groupId);
      anchor.download = group
        ? `abu-el-wafa-stickers-${group.name.trim().replace(/[^\p{L}\p{N}-]+/gu, '-') || 'group'}.zip`
        : `abu-el-wafa-stickers-${new Date().toISOString().slice(0, 10)}.zip`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(group ? t(`تم تصدير مجموعة «${group.name}».`, `Group “${group.name}” exported.`) : t('تم تصدير المكتبة كملف ZIP.', 'Library exported as ZIP.'));
    } catch (cause) { fail(cause); }
    finally { setBusy(false); }
  };
  const setFavorite = (item: StickerItem) => {
    try { setStickerFavorite(item.id, !item.favorite); refresh(); }
    catch (cause) { fail(cause); }
  };
  const insert = async (item: StickerItem) => {
    if (!onInsert) { startEdit(item); return; }
    setBusy(true); setError('');
    try {
      const file = await getStickerFile(item);
      await onInsert(file, item.crop);
      recordStickerUse(item.id);
      refresh();
      setNotice(t(`تم إدراج «${item.name}».`, `Inserted “${item.name}”.`));
    } catch (cause) { fail(cause); }
    finally { setBusy(false); }
  };
  const assignToGroup = (item: StickerItem, groupId: string | null) => {
    try { assignStickersToGroup([item.id], groupId); refresh(); }
    catch (cause) { fail(cause); }
  };
  const deleteSticker = async (id: string) => {
    setBusy(true);
    try {
      await removeSticker(id);
      setConfirmStickerDelete(null);
      if (editingId === id) { setEditingId(null); setDraft(null); }
      refresh();
      setNotice(t('حُذف الملصق من هذا الجهاز.', 'Sticker deleted from this device.'));
    } catch (cause) { fail(cause); }
    finally { setBusy(false); }
  };
  const removeBackground = async (item: StickerItem) => {
    const hex = backgroundColor.replace('#', '');
    const color = { r: parseInt(hex.slice(0, 2), 16), g: parseInt(hex.slice(2, 4), 16), b: parseInt(hex.slice(4, 6), 16) };
    setBusy(true);
    try {
      await removeStickerBackground(item.id, color, tolerance);
      refresh();
      setNotice(t('أزيل اللون من الصورة؛ النسخة الأصلية محفوظة.', 'Background color removed; the original is preserved.'));
    } catch (cause) { fail(cause); }
    finally { setBusy(false); }
  };
  const restoreOriginal = async (item: StickerItem) => {
    setBusy(true);
    try { await restoreStickerOriginal(item.id); refresh(); setNotice(t('تمت استعادة الصورة الأصلية.', 'Original image restored.')); }
    catch (cause) { fail(cause); }
    finally { setBusy(false); }
  };
  const replaceImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    const id = replaceIdRef.current;
    event.target.value = '';
    if (!file || !id) return;
    setBusy(true);
    try { await replaceStickerImage(id, file); refresh(); setNotice(t('تم استبدال الصورة مع حفظ النسخة الجديدة محليًا.', 'Image replaced and stored locally.')); }
    catch (cause) { fail(cause); }
    finally { setBusy(false); replaceIdRef.current = null; }
  };
  const panel = open && typeof document !== 'undefined' ? createPortal(
    <section ref={rootRef} role="dialog" aria-modal="false" aria-label={t('مكتبة الملصقات', 'Sticker library')}
      data-testid="sticker-floating-picker" dir="rtl"
      style={{ maxHeight: 'calc(100dvh - env(safe-area-inset-top, 0px) - 6.75rem)' }}
      className="fixed end-3 top-[calc(env(safe-area-inset-top,0px)+6rem)] z-[125] flex w-[min(23rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-[1.35rem] border border-border bg-card/95 text-card-foreground shadow-2xl backdrop-blur-xl animate-in fade-in zoom-in-95 duration-150">
      <input ref={uploadRef} type="file" accept="image/*" multiple className="sr-only" onChange={(event) => void uploadImages(event)} data-testid="sticker-picker-upload-input" />
      <input ref={importRef} type="file" accept=".zip,application/zip" className="sr-only" onChange={chooseImport} data-testid="sticker-picker-import-input" />
      <input ref={replaceRef} type="file" accept="image/*" className="sr-only" onChange={(event) => void replaceImage(event)} />
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border/80 bg-sidebar/70 px-3">
        <div className="grid size-8 shrink-0 place-items-center rounded-xl bg-[hsl(var(--petrol)/.12)] text-[hsl(var(--petrol))]"><Layers className="size-[18px]" /></div>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-semibold">{categoryTitle}</h2>
          <p className="text-[10px] text-muted-foreground">{visible.length} {t('ملصق', 'stickers')}</p>
        </div>
        <button type="button" onClick={() => setSearchOpen((value) => !value)} aria-label={t('بحث في الملصقات', 'Search stickers')}
          aria-pressed={searchOpen} className={`${iconButtonClass} border-transparent bg-transparent text-muted-foreground`}><Search className="size-4" /></button>
        {!activeGroup && <DropdownMenu dir="rtl">
          <DropdownMenuTrigger asChild><button type="button" className={`${iconButtonClass} border-transparent bg-transparent text-muted-foreground`} aria-label={t('خيارات المكتبة', 'Library options')}><MoreVertical className="size-4" /></button></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="theme-chrome z-[140] min-w-48">
            <DropdownMenuLabel>{t('المكتبة المحلية', 'Local library')}</DropdownMenuLabel>
            <DropdownMenuItem className="min-h-10" disabled={busy} onSelect={() => void exportZip()}><Download className="size-4" />{t('تصدير المكتبة ZIP', 'Export library ZIP')}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>}
        <button type="button" onClick={() => onOpenChange(false)} aria-label={t('إغلاق مكتبة الملصقات', 'Close sticker library')}
          className={`${iconButtonClass} border-transparent bg-transparent text-muted-foreground`}><X className="size-4" /></button>
      </header>

      {searchOpen && <label className="relative block shrink-0 border-b border-border/70 px-3 py-2">
        <Search className="absolute start-6 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <input autoFocus type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('ابحث بالاسم أو الوسم…', 'Search by name or tag…')}
          className={`${inputClass} h-9 ps-9 text-xs`} />
      </label>}

      <section className="shrink-0 border-b border-border/70 px-3 pb-2 pt-2.5" aria-label={t('الملصقات المستخدمة مؤخرًا', 'Recently used stickers')}>
        <div className="mb-1.5 flex items-center justify-between"><h3 className="text-[11px] font-semibold">{t('المستخدمة مؤخرًا', 'Recently used')}</h3><span className="text-[10px] text-muted-foreground">{recentItems.length}</span></div>
        {recentItems.length ? <div className="flex gap-2 overflow-x-auto overscroll-x-contain pb-0.5 [scrollbar-width:none]" dir="rtl">
          {recentItems.map((item) => <button key={item.id} type="button" title={item.name} disabled={busy} onClick={() => void insert(item)}
            className="relative grid size-[3.2rem] shrink-0 place-items-center overflow-hidden rounded-xl border border-border/70 bg-background shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <StickerPreview item={item} crop={item.crop} />
          </button>)}
        </div> : <p className="rounded-lg bg-secondary/60 px-3 py-2 text-center text-[10px] text-muted-foreground">{t('ستظهر هنا الملصقات بعد إدراجها.', 'Stickers appear here after insertion.')}</p>}
      </section>

      <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-2 [scrollbar-width:thin]">
        {error && <p role="alert" className="mb-2 rounded-lg bg-destructive/10 px-3 py-2 text-[11px] text-destructive">{error}</p>}
        {notice && <p role="status" className="mb-2 rounded-lg bg-[hsl(var(--petrol)/.1)] px-3 py-2 text-center text-[11px]">{notice}</p>}
        {createGroupOpen && <form onSubmit={createGroup} className="mb-2 space-y-2 rounded-xl border border-border bg-background p-3" aria-label={t('إنشاء مجموعة ملصقات', 'Create sticker group')}>
          <h3 className="text-xs font-semibold">{t('مجموعة جديدة', 'New group')}</h3>
          <div className="flex gap-2"><input value={groupIcon} onChange={(event) => setGroupIcon(event.target.value)} maxLength={6} aria-label={t('أيقونة المجموعة', 'Group icon')} className={`${inputClass} w-14 px-1 text-center`} />
            <input autoFocus value={groupName} onChange={(event) => setGroupName(event.target.value)} placeholder={t('اسم المجموعة', 'Group name')} className={inputClass} /></div>
          <label className="flex items-center gap-2 text-[11px] text-muted-foreground"><input type="checkbox" checked={addImagesAfterCreate} onChange={(event) => setAddImagesAfterCreate(event.target.checked)} className="accent-[hsl(var(--petrol))]" />{t('اختيار صور لإضافتها بعد الإنشاء', 'Choose images to add after creation')}</label>
          <div className="flex gap-2"><Button type="submit" disabled={!groupName.trim()} className="min-h-9 flex-1 text-xs"><Check className="size-4" />{t('إنشاء المجموعة', 'Create group')}</Button>
            <Button type="button" variant="outline" onClick={() => setCreateGroupOpen(false)} className="min-h-9 text-xs"><X className="size-4" />{t('إلغاء', 'Cancel')}</Button></div>
        </form>}
        {renamingGroup && <form onSubmit={(event) => { event.preventDefault(); saveGroupName(); }} className="mb-2 space-y-2 rounded-xl border border-border bg-background p-3">
          <h3 className="text-xs font-semibold">{t('تعديل اسم المجموعة ورمزها', 'Edit group name and icon')}</h3>
          <div className="flex gap-2"><input value={renameIconValue} onChange={(event) => setRenameIconValue(event.target.value)} maxLength={6} className={`${inputClass} w-14 px-1 text-center`} aria-label={t('أيقونة المجموعة', 'Group icon')} />
            <input autoFocus value={renameValue} onChange={(event) => setRenameValue(event.target.value)} className={inputClass} aria-label={t('اسم المجموعة الجديد', 'New group name')} /></div>
          <div className="flex gap-2"><Button type="submit" className="min-h-9 flex-1 text-xs"><Check className="size-4" />{t('حفظ', 'Save')}</Button><Button type="button" variant="outline" onClick={() => setRenamingGroup(null)} className="min-h-9 text-xs">{t('إلغاء', 'Cancel')}</Button></div>
        </form>}
        {confirmGroupDelete && <div className="mb-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-[11px]">
          <p>{t('سيتم حذف المجموعة ونقل ملصقاتها إلى «بدون مجموعة»؛ لن تُحذف الصور.', 'The group will be removed and its stickers moved to “No group”; images will not be deleted.')}</p>
          <div className="mt-2 flex gap-2"><Button type="button" variant="destructive" onClick={() => deleteGroup(confirmGroupDelete)} className="min-h-9 flex-1 text-xs">{t('تأكيد حذف المجموعة', 'Confirm group removal')}</Button><Button type="button" variant="outline" onClick={() => setConfirmGroupDelete(null)} className="min-h-9 text-xs">{t('إلغاء', 'Cancel')}</Button></div>
        </div>}
        {confirmStickerDelete && <div className="mb-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-[11px]">
          <p>{t('سيُحذف هذا الملصق من هذا الجهاز. لا يمكن التراجع عن حذف صورته.', 'This sticker will be deleted from this device. Its image cannot be restored afterward.')}</p>
          <div className="mt-2 flex gap-2"><Button type="button" variant="destructive" disabled={busy} onClick={() => void deleteSticker(confirmStickerDelete)} className="min-h-9 flex-1 text-xs">{t('تأكيد الحذف', 'Confirm delete')}</Button><Button type="button" variant="outline" onClick={() => setConfirmStickerDelete(null)} className="min-h-9 text-xs">{t('إلغاء', 'Cancel')}</Button></div>
        </div>}
        {importFile && <div className="mb-2 space-y-2 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-[11px]">
          <div><strong>{activeGroup ? t(`استيراد إلى ${activeGroup.name}`, `Import into ${activeGroup.name}`) : t('استيراد ZIP', 'Import ZIP')}</strong><p className="mt-1 break-all text-muted-foreground">{importFile.name}</p></div>
          {!importGroupRef.current && <label className="block space-y-1"><span>{t('طريقة الاستيراد', 'Import mode')}</span><select value={importMode} onChange={(event) => { setImportMode(event.target.value as 'merge' | 'replace'); setReplaceArmed(false); }} className={inputClass}>
            <option value="merge">{t('دمج دون حذف الموجود', 'Merge without removing existing stickers')}</option><option value="replace">{t('استبدال المكتبة بالكامل', 'Replace the entire library')}</option></select></label>}
          {importMode === 'replace' && !importGroupRef.current && <p className="rounded-lg bg-destructive/10 p-2 text-destructive">{t('سيحذف الاستبدال كل الملصقات والمجموعات الحالية.', 'Replacing removes all current stickers and groups.')}</p>}
          <div className="flex gap-2">
            {importMode === 'merge' || importGroupRef.current ? <Button type="button" disabled={busy} onClick={() => void importZip()} className="min-h-9 flex-1 text-xs">{t('استيراد ودمج', 'Import and merge')}</Button>
              : replaceArmed ? <Button type="button" variant="destructive" disabled={busy} onClick={() => void importZip()} className="min-h-9 flex-1 text-xs">{t('تأكيد الاستبدال', 'Confirm replacement')}</Button>
                : <Button type="button" variant="destructive" onClick={() => setReplaceArmed(true)} className="min-h-9 flex-1 text-xs">{t('متابعة للاستبدال', 'Continue to replace')}</Button>}
            <Button type="button" variant="outline" onClick={() => { setImportFile(null); setReplaceArmed(false); importGroupRef.current = null; if (importRef.current) importRef.current.value = ''; }} className="min-h-9 text-xs">{t('إلغاء', 'Cancel')}</Button>
          </div>
        </div>}

        {editingItem && draft ? <div className="space-y-3 rounded-xl border border-border bg-background p-3" data-testid="sticker-context-editor">
          <div className="flex items-center gap-2"><div className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg border border-border"><StickerPreview item={editingItem} crop={draft.crop} /></div>
            <h3 className="min-w-0 flex-1 truncate text-xs font-semibold">{t('تعديل الملصق', 'Edit sticker')}</h3>
            <button type="button" onClick={() => { setEditingId(null); setDraft(null); }} className={iconButtonClass} aria-label={t('إغلاق التعديل', 'Close editor')}><X className="size-4" /></button></div>
          <label className="block space-y-1 text-[11px]"><span>{t('الاسم', 'Name')}</span><input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} className={inputClass} /></label>
          <label className="block space-y-1 text-[11px]"><span>{t('الوصف', 'Description')}</span><textarea rows={2} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} className="w-full rounded-xl border border-border bg-background p-2 text-xs" /></label>
          <label className="block space-y-1 text-[11px]"><span>{t('الوسوم مفصولة بفواصل', 'Tags separated by commas')}</span><input value={draft.tags.join(', ')} onChange={(event) => setDraft({ ...draft, tags: event.target.value.split(',').map((tag) => tag.trim()).filter(Boolean) })} className={inputClass} /></label>
          <label className="block space-y-1 text-[11px]"><span>{t('المجموعة', 'Group')}</span><select value={draft.groupId ?? ''} onChange={(event) => setDraft({ ...draft, groupId: event.target.value || null })} className={inputClass}>
            <option value="">{t('بدون مجموعة', 'No group')}</option>{orderedGroups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}</select></label>
          <div className="rounded-xl border border-border p-2.5"><div className="mb-2 flex items-center gap-1.5 text-[11px] font-medium"><Scissors className="size-4" />{t('قص غير إتلافي', 'Non-destructive crop')}</div>
            <div className="grid grid-cols-2 gap-2">{(['top', 'right', 'bottom', 'left'] as const).map((side) => <label key={side} className="text-[10px]">{t(({ top: 'أعلى', right: 'يمين', bottom: 'أسفل', left: 'يسار' } as const)[side], ({ top: 'Top', right: 'Right', bottom: 'Bottom', left: 'Left' } as const)[side])} · {Math.round(draft.crop[side] * 100)}%
              <input type="range" min="0" max="45" value={Math.round(draft.crop[side] * 100)} onChange={(event) => setDraft({ ...draft, crop: { ...draft.crop, [side]: Number(event.target.value) / 100 } })} className="block min-h-7 w-full accent-[hsl(var(--petrol))]" /></label>)}</div>
            <button type="button" onClick={() => setDraft({ ...draft, crop: { ...zeroCrop } })} className="mt-1 text-[10px] text-[hsl(var(--petrol))] underline">{t('إعادة ضبط القص', 'Reset crop')}</button></div>
          <div className="space-y-2 rounded-xl border border-border p-2.5"><p className="text-[11px] font-medium">{t('إزالة لون الخلفية محليًا', 'Remove background color locally')}</p>
            <div className="flex items-center gap-2"><input type="color" value={backgroundColor} onChange={(event) => setBackgroundColor(event.target.value)} aria-label={t('لون الخلفية', 'Background color')} className="size-9" />
              <label className="flex-1 text-[10px]">{t('التفاوت', 'Tolerance')} · {tolerance}<input type="range" min="0" max="180" value={tolerance} onChange={(event) => setTolerance(Number(event.target.value))} className="block w-full accent-[hsl(var(--petrol))]" /></label></div>
            <Button type="button" variant="outline" disabled={busy} onClick={() => void removeBackground(editingItem)} className="min-h-9 w-full text-xs">{t('إزالة اللون المحدد', 'Remove selected color')}</Button>
            {editingItem.currentBlobKey !== editingItem.originalBlobKey && <Button type="button" variant="outline" disabled={busy} onClick={() => void restoreOriginal(editingItem)} className="min-h-9 w-full text-xs"><RotateCcw className="size-4" />{t('استعادة الأصل', 'Restore original')}</Button>}
            <Button type="button" variant="outline" disabled={busy} onClick={() => { replaceIdRef.current = editingItem.id; replaceRef.current?.click(); }} className="min-h-9 w-full text-xs"><ImagePlus className="size-4" />{t('استبدال الصورة', 'Replace image')}</Button></div>
          <div className="flex gap-2"><Button type="button" disabled={busy} onClick={saveEdit} className="min-h-9 flex-1 text-xs"><Check className="size-4" />{t('حفظ التعديلات', 'Save changes')}</Button>
            <Button type="button" variant="destructive" disabled={busy} onClick={() => setConfirmStickerDelete(editingItem.id)} className="min-h-9 text-xs"><Trash2 className="size-4" />{t('حذف', 'Delete')}</Button></div>
        </div> : <>
          {activeGroup && <div className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-secondary/50 px-2 py-1.5 text-[10px] text-muted-foreground">
            <span className="truncate">{activeGroup.icon} {activeGroup.name}</span>
            <span className="shrink-0">{t('اضغط + لإضافة صور؛ أو افتح خيارات المجموعة لاستيراد ZIP.', 'Tap + to add images, or use group options to import ZIP.')}</span>
          </div>}
          {shown.length ? <div className="grid grid-cols-4 gap-2">
            {shown.map((item) => <article key={item.id} className="group relative aspect-square overflow-hidden rounded-xl border border-border/70 bg-background shadow-sm">
              <button type="button" disabled={busy} onClick={() => void insert(item)} title={item.name} aria-label={onInsert ? t(`إدراج الملصق ${item.name}`, `Insert sticker ${item.name}`) : t(`تعديل ${item.name}`, `Edit ${item.name}`)}
                data-testid={`sticker-picker-item-${item.id}`} className="absolute inset-0 grid place-items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:opacity-60"><StickerPreview item={item} crop={item.crop} /></button>
              <button type="button" onClick={() => setFavorite(item)} aria-pressed={item.favorite} aria-label={item.favorite ? t('إزالة من المفضلة', 'Remove from favorites') : t('إضافة إلى المفضلة', 'Add to favorites')}
                className={`absolute end-1 top-1 z-[1] grid size-6 place-items-center rounded-full border border-border/70 bg-background/95 shadow-sm ${item.favorite ? 'text-amber-500' : 'text-muted-foreground'}`}><Star className={`size-3.5 ${item.favorite ? 'fill-current' : ''}`} /></button>
              <DropdownMenu dir="rtl">
                <DropdownMenuTrigger asChild><button type="button" aria-label={t(`خيارات ${item.name}`, `Options for ${item.name}`)} className="absolute start-1 top-1 z-[1] grid size-6 place-items-center rounded-full border border-border/70 bg-background/95 text-muted-foreground shadow-sm"><MoreVertical className="size-3.5" /></button></DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="theme-chrome z-[140] max-h-72 min-w-48 overflow-y-auto">
                  <DropdownMenuItem className="min-h-10" onSelect={() => startEdit(item)}><Pencil className="size-4" />{t('التفاصيل والقص', 'Details and crop')}</DropdownMenuItem>
                  <DropdownMenuLabel>{t('إضافة إلى مجموعة', 'Add to group')}</DropdownMenuLabel>
                  <DropdownMenuItem className="min-h-10" onSelect={() => assignToGroup(item, null)}><Folder className="size-4" />{t('بدون مجموعة', 'No group')}</DropdownMenuItem>
                  {orderedGroups.map((group) => <DropdownMenuItem key={group.id} className="min-h-10" onSelect={() => assignToGroup(item, group.id)}><span>{group.icon}</span>{group.name}</DropdownMenuItem>)}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="min-h-10" onSelect={() => setConfirmStickerDelete(item.id)}><Trash2 className="size-4" />{t('حذف الملصق', 'Delete sticker')}</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <div className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-background/85 px-1.5 py-1 text-center text-[9px]" title={item.name}>{item.name}</div>
            </article>)}
          </div> : <div className="grid min-h-28 place-items-center rounded-xl border border-dashed border-border px-4 py-5 text-center text-[11px] text-muted-foreground">
            {activeCategory === 'recent' ? t('لا توجد ملصقات مستخدمة مؤخرًا بعد.', 'No recently used stickers yet.')
              : activeCategory === 'favorites' ? t('أضف نجمة للملصقات لتظهر هنا.', 'Favorite stickers will appear here.')
                : query ? t('لا توجد نتائج مطابقة.', 'No matching stickers.')
                  : t('المجموعة فارغة. استخدم + لإضافة الصور.', 'This collection is empty. Use + to add images.')}
          </div>}
          {visible.length > shown.length && <button type="button" onClick={() => setDisplayLimit((limit) => Math.min(visible.length, limit + 80))} className="mt-2 min-h-8 w-full rounded-lg border border-border bg-background text-[10px] text-muted-foreground">{t('عرض المزيد', 'Show more')} · {shown.length}/{visible.length}</button>}
        </>}
      </div>

      <nav className="flex h-[3.85rem] shrink-0 items-center gap-1 border-t border-border bg-sidebar/75 px-2" aria-label={t('تصنيفات الملصقات', 'Sticker categories')}>
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto overscroll-x-contain [scrollbar-width:thin] [touch-action:pan-x]" dir="rtl" data-testid="sticker-category-rail">
          <button type="button" onClick={() => setActiveCategory('recent')} aria-pressed={activeCategory === 'recent'} data-testid="sticker-category-recent" title={t('الأخيرة', 'Recent')} className={`grid size-10 shrink-0 place-items-center rounded-xl ${activeCategory === 'recent' ? 'bg-[hsl(var(--petrol)/.14)] text-[hsl(var(--petrol))]' : 'text-muted-foreground hover:bg-secondary'}`}><Clock3 className="size-5" /></button>
          <button type="button" onClick={() => setActiveCategory('favorites')} aria-pressed={activeCategory === 'favorites'} data-testid="sticker-category-favorites" title={t('المفضلة', 'Favorites')} className={`grid size-10 shrink-0 place-items-center rounded-xl ${activeCategory === 'favorites' ? 'bg-[hsl(var(--petrol)/.14)] text-[hsl(var(--petrol))]' : 'text-muted-foreground hover:bg-secondary'}`}><Star className="size-5" /></button>
          {orderedGroups.map((group, index) => <div key={group.id} className="flex shrink-0 items-center">
            <button type="button" onClick={() => setActiveCategory(`group:${group.id}`)} aria-pressed={activeCategory === `group:${group.id}`} aria-label={group.name} title={group.name} data-testid={`sticker-category-group-${group.id}`}
              className={`grid size-10 place-items-center rounded-xl ${activeCategory === `group:${group.id}` ? 'bg-[hsl(var(--petrol)/.14)] text-[hsl(var(--petrol))]' : 'text-muted-foreground hover:bg-secondary'}`}><span className="text-xl leading-none">{group.icon || '📁'}</span></button>
            <DropdownMenu dir="rtl"><DropdownMenuTrigger asChild><button type="button" aria-label={t(`خيارات مجموعة ${group.name}`, `Options for ${group.name}`)} className="grid size-6 place-items-center rounded-md text-muted-foreground hover:bg-secondary"><MoreVertical className="size-3.5" /></button></DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="theme-chrome z-[140] min-w-52">
                <DropdownMenuLabel>{group.icon} {group.name}</DropdownMenuLabel>
                <DropdownMenuItem className="min-h-10" onSelect={() => startImport(group.id)}><Upload className="size-4" />{t('استيراد ZIP إلى المجموعة', 'Import ZIP into group')}</DropdownMenuItem>
                <DropdownMenuItem className="min-h-10" disabled={busy} onSelect={() => void exportZip(group.id)}><Download className="size-4" />{t('تصدير المجموعة ZIP', 'Export group ZIP')}</DropdownMenuItem>
                <DropdownMenuItem className="min-h-10" disabled={index === 0} onSelect={() => { moveStickerGroup(group.id, -1); refresh(); }}><ArrowUp className="size-4" />{t('تحريك لأعلى', 'Move up')}</DropdownMenuItem>
                <DropdownMenuItem className="min-h-10" disabled={index === orderedGroups.length - 1} onSelect={() => { moveStickerGroup(group.id, 1); refresh(); }}><ArrowDown className="size-4" />{t('تحريك لأسفل', 'Move down')}</DropdownMenuItem>
                <DropdownMenuItem className="min-h-10" onSelect={() => { setRenamingGroup(group.id); setRenameValue(group.name); setRenameIconValue(group.icon); }}><Pencil className="size-4" />{t('إعادة تسمية وتغيير الرمز', 'Rename and change icon')}</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="min-h-10 text-destructive" onSelect={() => setConfirmGroupDelete(group.id)}><Trash2 className="size-4" />{t('حذف المجموعة', 'Remove group')}</DropdownMenuItem>
              </DropdownMenuContent></DropdownMenu>
          </div>)}
          <button type="button" onClick={() => setActiveCategory('all')} aria-pressed={activeCategory === 'all'} data-testid="sticker-category-all" title={t('الكل', 'All')} className={`grid size-10 shrink-0 place-items-center rounded-xl ${activeCategory === 'all' ? 'bg-[hsl(var(--petrol)/.14)] text-[hsl(var(--petrol))]' : 'text-muted-foreground hover:bg-secondary'}`}><Grid2X2 className="size-5" /></button>
          <button type="button" onClick={() => setActiveCategory('none')} aria-pressed={activeCategory === 'none'} data-testid="sticker-category-no-group" title={t('بدون مجموعة', 'No group')} className={`grid size-10 shrink-0 place-items-center rounded-xl ${activeCategory === 'none' ? 'bg-[hsl(var(--petrol)/.14)] text-[hsl(var(--petrol))]' : 'text-muted-foreground hover:bg-secondary'}`}><Folder className="size-5" /></button>
        </div>
        {activeGroup
          ? <button type="button" onClick={() => startUpload(activeGroup.id)} disabled={busy} aria-label={t('إضافة صور إلى المجموعة الحالية', 'Add images to this group')} title={t('إضافة صور', 'Add images')} data-testid="sticker-category-add"
            className="grid size-10 shrink-0 place-items-center rounded-xl bg-[hsl(var(--petrol))] text-white shadow-sm disabled:opacity-50"><Plus className="size-6" /></button>
          : <DropdownMenu dir="rtl"><DropdownMenuTrigger asChild><button type="button" aria-label={t('إضافة للملصقات أو إنشاء مجموعة', 'Add stickers or create a group')} title={t('إضافة', 'Add')} data-testid="sticker-category-add"
            className="grid size-10 shrink-0 place-items-center rounded-xl bg-[hsl(var(--petrol))] text-white shadow-sm"><Plus className="size-6" /></button></DropdownMenuTrigger>
             <DropdownMenuContent align="start" side="top" className="theme-chrome z-[140] min-w-52" data-testid="sticker-add-menu">
              <DropdownMenuLabel>{t('إضافة إلى المكتبة العامة', 'Add to main library')}</DropdownMenuLabel>
              <DropdownMenuItem className="min-h-10" disabled={busy} onSelect={() => startUpload(null)}><ImagePlus className="size-4" />{t('إضافة صور', 'Add images')}</DropdownMenuItem>
              <DropdownMenuItem className="min-h-10" onSelect={beginCreateGroup}><FolderPlus className="size-4" />{t('إنشاء مجموعة جديدة', 'Create a new group')}</DropdownMenuItem>
              <DropdownMenuItem className="min-h-10" disabled={busy} onSelect={() => startImport(null)}><Upload className="size-4" />{t('استيراد مجموعة ZIP', 'Import a ZIP collection')}</DropdownMenuItem>
            </DropdownMenuContent></DropdownMenu>}
      </nav>
      {!onInsert && <div className="shrink-0 border-t border-border bg-sidebar/50 px-3 py-2 text-center text-[10px] text-muted-foreground">{t('الإدارة محلية وتظل الملصقات محفوظة دون اتصال.', 'Management stays local; stickers remain available offline.')}</div>}
    </section>, document.body) : null;
  return panel;
}
