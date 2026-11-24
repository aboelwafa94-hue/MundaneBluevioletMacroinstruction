import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Check, Download, ImagePlus, Layers, Pencil, Plus, RotateCcw, Search,
  Scissors, Tag, Trash2, Upload, X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { ToolSettingsPanel } from '@/components/tool-settings-panel';
import { useSettings } from '@/lib/settings';
import {
  addSticker, createStickerGroup, exportStickerLibraryZip, getStickerBlob, getStickerFile,
  importStickerLibraryZip, readStickerLibrary, removeSticker, removeStickerBackground,
  removeStickerGroup, renameStickerGroup, replaceStickerImage, restoreStickerOriginal,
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
  const [groupFilter, setGroupFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Pick<StickerItem, 'name' | 'description' | 'tags' | 'groupId' | 'crop'> | null>(null);
  const [groupName, setGroupName] = useState('');
  const [renamingGroup, setRenamingGroup] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmGroupDelete, setConfirmGroupDelete] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string[]>([]);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [confirmImport, setConfirmImport] = useState(false);
  const [replaceArmed, setReplaceArmed] = useState(false);
  const [displayLimit, setDisplayLimit] = useState(80);
  const [error, setError] = useState(initialState.error);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [backgroundColor, setBackgroundColor] = useState('#ffffff');
  const [tolerance, setTolerance] = useState(24);
  const uploadRef = useRef<HTMLInputElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const replaceRef = useRef<HTMLInputElement>(null);
  const replaceIdRef = useRef<string | null>(null);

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
  const visible = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    const tagNeedle = tagFilter.trim().replace(/^#/, '').toLocaleLowerCase();
    return [...library.items].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'ar')).filter((item) => {
      if (groupFilter === '__none' && item.groupId !== null) return false;
      if (groupFilter && groupFilter !== '__none' && item.groupId !== groupFilter) return false;
      if (tagNeedle && !item.tags.some((tag) => tag.toLocaleLowerCase().includes(tagNeedle))) return false;
      if (!needle) return true;
      const group = library.groups.find((entry) => entry.id === item.groupId)?.name ?? '';
      return [item.name, item.description, group, ...item.tags].some((value) => value.toLocaleLowerCase().includes(needle));
    });
  }, [groupFilter, library.groups, library.items, query, tagFilter]);
  const shown = useMemo(() => visible.slice(0, displayLimit), [displayLimit, visible]);
  useEffect(() => { setDisplayLimit(80); }, [groupFilter, query, tagFilter]);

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
      createStickerGroup(groupName);
      setGroupName('');
      refresh();
      setNotice(t('تم إنشاء المجموعة.', 'Group created.'));
    } catch (cause) { fail(cause); }
  };
  const saveGroupName = () => {
    if (!renamingGroup) return;
    try {
      renameStickerGroup(renamingGroup, renameValue);
      setRenamingGroup(null);
      setRenameValue('');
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
      onOpenChange(false);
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="flex max-h-[94dvh] w-[min(98vw,76rem)] flex-col gap-0 overflow-hidden rounded-2xl border-[hsl(var(--border))] bg-background p-0 shadow-2xl">
        <DialogHeader className="shrink-0 border-b border-border bg-sidebar/70 px-4 py-4 text-right sm:px-6">
          <div className="flex items-start gap-3 pe-8">
            <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[hsl(var(--petrol)/.12)] text-[hsl(var(--petrol))]"><Layers className="size-5" /></div>
            <div className="min-w-0 flex-1">
              <DialogTitle className="font-display text-xl">{t('مكتبة الملصقات', 'Sticker library')}</DialogTitle>
              <DialogDescription className="mt-1 text-right">{t('صورك محفوظة على هذا الجهاز، جاهزة للدروس والسبورة.', 'Your stickers stay on this device, ready for lessons and the whiteboard.')}</DialogDescription>
            </div>
            <span className="rounded-full bg-secondary px-3 py-1.5 text-xs text-muted-foreground">{library.items.length} {t('ملصق', 'stickers')}</span>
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
                const file = event.target.files?.[0] ?? null;
                setImportFile(file);
                setConfirmImport(!!file);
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

            <section className="grid gap-2 rounded-2xl border border-border bg-card/50 p-3 sm:grid-cols-[minmax(12rem,1fr)_minmax(10rem,.55fr)_minmax(10rem,.55fr)]">
              <label className="relative block">
                <Search className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('ابحث بالاسم أو الوصف أو الوسوم…', 'Search names, descriptions or tags…')} className={`${fieldClass} ps-10`} />
              </label>
              <select aria-label={t('تصفية حسب المجموعة', 'Filter by group')} value={groupFilter} onChange={(event) => setGroupFilter(event.target.value)} className={fieldClass}>
                <option value="">{t('كل المجموعات', 'All groups')}</option>
                <option value="__none">{t('بدون مجموعة', 'No group')}</option>
                {library.groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
              </select>
              <input value={tagFilter} onChange={(event) => setTagFilter(event.target.value)} placeholder={t('تصفية بوسم…', 'Filter by tag…')} aria-label={t('تصفية حسب الوسم', 'Filter by tag')} className={fieldClass} />
            </section>
            <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
              <div className="min-w-0 space-y-3">
                {selected.length > 0 && (
                  <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-background/95 p-2 shadow-sm backdrop-blur">
                    <span className="me-auto px-2 text-sm">{selected.length} {t('محدد', 'selected')}</span>
                    <Button type="button" variant="outline" className="min-h-10" onClick={() => setSelected([])}>{t('إلغاء التحديد', 'Clear selection')}</Button>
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
                    <h3 className="font-display font-semibold">{library.items.length ? t('لا توجد نتائج مطابقة', 'No matching stickers') : t('ابدأ بمكتبتك المحلية', 'Start your local library')}</h3>
                    <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">{library.items.length ? t('جرّب كلمة بحث أخرى أو أزل أحد عوامل التصفية.', 'Try another search or clear a filter.') : t('أضف صورًا تعليمية أو قصاصاتك المفضلة. تبقى محفوظة على هذا الجهاز.', 'Add teaching visuals or favorite cutouts. They remain stored on this device.')}</p>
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
                             <StickerPreview item={item} crop={cropPreview} fallback={t('معاينة غير متاحة', 'Preview unavailable')} />
                            <label className="absolute start-2 top-2 grid size-10 cursor-pointer place-items-center rounded-xl border border-border bg-background/95 shadow-sm" aria-label={t('تحديد الملصق', 'Select sticker')}>
                              <input type="checkbox" checked={selected.includes(item.id)} onChange={() => toggleSelected(item.id)} className="size-4 accent-[hsl(var(--petrol))]" />
                            </label>
                          </div>
                          <div className="space-y-2 p-3">
                            <div className="min-w-0">
                              <h3 className="truncate text-sm font-semibold" title={item.name}>{item.name}</h3>
                              <p className="mt-1 truncate text-[11px] text-muted-foreground">{group?.name ?? t('بدون مجموعة', 'No group')} · {item.width} × {item.height}</p>
                            </div>
                            {item.tags.length > 0 && <div className="flex max-h-12 flex-wrap gap-1 overflow-hidden">{item.tags.slice(0, 4).map((tag) => <span key={tag} className="rounded-full bg-secondary px-2 py-1 text-[10px] text-muted-foreground">#{tag}</span>)}</div>}
                            <div className="grid grid-cols-3 gap-1.5">
                              <button type="button" onClick={() => startEdit(item)} className={`${quietButton} w-full`} aria-label={t('تعديل الملصق', 'Edit sticker')}><Pencil /></button>
                              <button type="button" onClick={() => void download(item)} className={`${quietButton} w-full`} aria-label={t('تنزيل الصورة', 'Download image')}><Download /></button>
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
                <form onSubmit={createGroup} className="flex gap-2"><input value={groupName} onChange={(event) => setGroupName(event.target.value)} placeholder={t('اسم المجموعة', 'Group name')} aria-label={t('اسم المجموعة الجديدة', 'New group name')} className={`${fieldClass} min-w-0`} /><Button type="submit" disabled={!groupName.trim()} aria-label={t('إنشاء مجموعة', 'Create group')} className="size-11 shrink-0 p-0"><Plus /></Button></form>
                <div className="space-y-2">
                  {library.groups.map((group) => <div key={group.id} className="rounded-xl border border-border bg-background p-2.5">
                    {renamingGroup === group.id ? <div className="flex gap-2"><input autoFocus value={renameValue} onChange={(event) => setRenameValue(event.target.value)} className={`${fieldClass} h-10 min-w-0`} aria-label={t('اسم المجموعة الجديد', 'New group name')} /><button type="button" className={quietButton} onClick={saveGroupName} aria-label={t('حفظ الاسم', 'Save name')}><Check /></button><button type="button" className={quietButton} onClick={() => setRenamingGroup(null)} aria-label={t('إلغاء', 'Cancel')}><X /></button></div> : <div className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate text-sm">{group.name}<span className="ms-2 text-xs text-muted-foreground">{library.items.filter((item) => item.groupId === group.id).length}</span></span>
                      <button type="button" className={quietButton} onClick={() => { setRenamingGroup(group.id); setRenameValue(group.name); }} aria-label={t('إعادة تسمية المجموعة', 'Rename group')}><Pencil /></button>
                      <button type="button" className={`${quietButton} text-destructive`} onClick={() => setConfirmGroupDelete(confirmGroupDelete === group.id ? null : group.id)} aria-label={t('حذف المجموعة', 'Delete group')}><Trash2 /></button>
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
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border bg-sidebar/50 px-4 py-3 sm:px-6">
          <p className="text-xs text-muted-foreground">{onInsert ? t('اختر «إدراج» لإضافة الملصق إلى الصفحة الحالية.', 'Choose “Insert” to add a sticker to the current page.') : t('وضع إدارة المكتبة — لا يتم إدراج الملصقات.', 'Library management mode — stickers are not inserted.')}</p>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="min-h-10"><X />{t('إغلاق', 'Close')}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
