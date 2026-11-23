import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useLocation } from 'wouter';
import {
  ArrowDown, ArrowLeft, ArrowUp, BookOpen, Download, ImagePlus, Pencil, Plus,
  Search, Sparkles, Star, ToggleLeft, ToggleRight, Trash2, Upload, X,
} from 'lucide-react';
import { AdviceImage } from '@/components/advice-image';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import {
  ADVICE_CATEGORIES, readAdviceLibrary,
  saveAdviceLibrary, subscribeAdviceLibrary, storeAdviceImage, exportAdviceLibrary,
  importAdviceLibrary, removeAdviceItem, setAdviceFavorite, type AdviceGroup, type AdviceImage as AdviceImageMeta,
  type AdviceImportMode, type AdviceItem, type AdviceLibrary,
} from '@/lib/advice-library';
import { deleteBlob, uid } from '@/lib/db';
import { useSettings } from '@/lib/settings';
import { cn } from '@/lib/utils';

function blankAdvice(library: AdviceLibrary): AdviceItem {
  const now = Date.now();
  return {
    id: uid(),
    title: '',
    text: '',
    description: '',
    category: library.categories[0] ?? ADVICE_CATEGORIES[0],
    groupId: null,
    images: [],
    enabled: true,
    favorite: false,
    order: library.items.length,
    createdAt: now,
    updatedAt: now,
  };
}

export default function AdviceLibraryPage() {
  const [, navigate] = useLocation();
  const { t } = useSettings();
  const { toast } = useToast();
  const [library, setLibrary] = useState<AdviceLibrary>(() => readAdviceLibrary());
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [groupFilter, setGroupFilter] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [favoriteFilter, setFavoriteFilter] = useState<'all' | 'favorites'>('all');
  const [draft, setDraft] = useState<AdviceItem | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [groupName, setGroupName] = useState('');
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importMode, setImportMode] = useState<AdviceImportMode>('merge');
  const [importOpen, setImportOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const newImageIds = useRef<Set<string>>(new Set());
  const importInputRef = useRef<HTMLInputElement>(null);
  const [storageError, setStorageError] = useState('');

  const refresh = () => {
    try {
      setLibrary(readAdviceLibrary());
      setStorageError('');
    } catch (error) {
      setStorageError((error as Error).message);
    }
  };
  useEffect(() => subscribeAdviceLibrary(refresh), []);

  const sorted = useMemo(
    () => [...library.items].sort((a, b) => a.order - b.order || a.title.localeCompare(b.title, 'ar')),
    [library.items],
  );
  const visible = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('ar');
    return sorted.filter((item) => {
      if (categoryFilter && item.category !== categoryFilter) return false;
      if (groupFilter && item.groupId !== groupFilter) return false;
      if (activeFilter === 'active' && !item.enabled) return false;
      if (activeFilter === 'inactive' && item.enabled) return false;
      if (favoriteFilter === 'favorites' && !item.favorite) return false;
      if (!needle) return true;
      const groupName = library.groups.find((group) => group.id === item.groupId)?.name ?? '';
      return [item.title, item.text, item.description, item.category, groupName]
        .some((value) => value.toLocaleLowerCase('ar').includes(needle));
    });
  }, [activeFilter, categoryFilter, favoriteFilter, groupFilter, library.groups, query, sorted]);

  const edit = (item?: AdviceItem) => {
    newImageIds.current.clear();
    setDraft(item ? { ...item, images: item.images.map((image) => ({ ...image })) } : blankAdvice(library));
  };

  const cancelEdit = async () => {
    setDraft(null);
    const staged = [...newImageIds.current];
    newImageIds.current.clear();
    for (const id of staged) {
      try {
        await deleteBlob(id);
      } catch { /* An unreferenced staged image is safe to leave for backup cleanup. */ }
    }
  };

  const saveDraft = () => {
    if (!draft) return;
    if (!draft.title.trim() && !draft.text.trim() && draft.images.length === 0) {
      toast({ title: t('أضف نصًا أو صورة واحدة على الأقل.', 'Add text or at least one image.'), variant: 'destructive' });
      return;
    }
    const next = {
      ...draft,
      title: draft.title.trim(),
      text: draft.text.trim(),
      description: draft.description.trim(),
      category: draft.category.trim() || 'غير مصنف',
      updatedAt: Date.now(),
    };
    const categories = [...new Set([...library.categories, next.category])];
    try {
      const previous = library.items.find((item) => item.id === next.id);
      saveAdviceLibrary({
        ...library,
        categories,
        items: library.items.some((item) => item.id === next.id)
          ? library.items.map((item) => item.id === next.id ? next : item)
          : [...library.items, next],
      });
      const retainedImageIds = new Set(next.images.map((image) => image.id));
      for (const image of previous?.images ?? []) {
        if (!retainedImageIds.has(image.id)) void deleteBlob(image.id);
      }
    } catch (error) {
      toast({ title: t('تعذر حفظ النصيحة', 'Could not save advice'), description: (error as Error).message, variant: 'destructive' });
      return;
    }
    newImageIds.current.clear();
    setDraft(null);
    refresh();
  };

  const addImages = async (event: ChangeEvent<HTMLInputElement>) => {
    if (!draft) return;
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (!files.length) return;
    setBusy(true);
    try {
      const images: AdviceImageMeta[] = [];
      try {
        for (const file of files) {
          const image = await storeAdviceImage(file);
          newImageIds.current.add(image.id);
          images.push(image);
        }
      } catch (error) {
        for (const image of images) {
          newImageIds.current.delete(image.id);
          await deleteBlob(image.id);
        }
        throw error;
      }
      setDraft((current) => current ? { ...current, images: [...current.images, ...images] } : current);
    } catch (error) {
      toast({ title: t('تعذر حفظ الصورة', 'Could not save image'), description: (error as Error).message, variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const removeImageFromDraft = async (imageId: string) => {
    setDraft((current) => current ? { ...current, images: current.images.filter((image) => image.id !== imageId) } : current);
    if (newImageIds.current.delete(imageId)) {
      await deleteBlob(imageId);
    }
  };

  const addGroup = () => {
    const name = groupName.trim();
    if (!name) return;
    const group: AdviceGroup = { id: uid(), name, createdAt: Date.now() };
    saveAdviceLibrary({ ...library, groups: [...library.groups, group] });
    setGroupName('');
    refresh();
  };

  const deleteGroup = (groupId: string) => {
    const items = library.items.map((item) => item.groupId === groupId ? { ...item, groupId: null } : item);
    saveAdviceLibrary({
      ...library,
      items,
      groups: library.groups.filter((group) => group.id !== groupId),
    });
    refresh();
  };

  const move = (itemId: string, direction: -1 | 1) => {
    const index = sorted.findIndex((item) => item.id === itemId);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= sorted.length) return;
    const reordered = [...sorted];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    const orderById = new Map(reordered.map((item, order) => [item.id, order]));
    saveAdviceLibrary({ ...library, items: library.items.map((item) => ({ ...item, order: orderById.get(item.id) ?? item.order })) });
    refresh();
  };

  const toggleAdvice = (itemId: string) => {
    saveAdviceLibrary({
      ...library,
      items: library.items.map((item) => item.id === itemId ? { ...item, enabled: !item.enabled, updatedAt: Date.now() } : item),
    });
    refresh();
  };

  const toggleFavorite = (itemId: string) => {
    try {
      setAdviceFavorite(itemId, !library.items.find((item) => item.id === itemId)?.favorite);
      refresh();
    } catch (error) {
      toast({ title: t('تعذر تحديث المفضّلة', 'Could not update favorite'), description: (error as Error).message, variant: 'destructive' });
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    try {
      await removeAdviceItem(pendingDelete);
      setPendingDelete(null);
      refresh();
      toast({ title: t('تم حذف النصيحة.', 'Advice deleted.') });
    } catch (error) {
      toast({ title: t('تعذر حذف النصيحة', 'Could not delete advice'), description: (error as Error).message, variant: 'destructive' });
    }
  };

  const downloadExport = async () => {
    setBusy(true);
    try {
      const blob = await exportAdviceLibrary();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `abu-el-wafa-advice-${new Date().toISOString().slice(0, 10)}.json`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast({ title: t('تم تصدير مكتبة النصائح.', 'Advice library exported.'), description: `${library.items.length} ${t('نصيحة', 'tips')} · ${(blob.size / 1024 / 1024).toFixed(1)} MB` });
    } catch (error) {
      toast({ title: t('تعذر تصدير المكتبة', 'Could not export library'), description: (error as Error).message, variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const runImport = async () => {
    if (!importFile) return;
    setBusy(true);
    try {
      const result = await importAdviceLibrary(importFile, importMode);
      setImportOpen(false);
      setImportFile(null);
      if (importInputRef.current) importInputRef.current.value = '';
      refresh();
      toast({
        title: t('تم استيراد مكتبة النصائح.', 'Advice library imported.'),
        description: `${result.imported} ${t('نصيحة', 'tips')} · ${result.images} ${t('صورة', 'images')}`,
      });
    } catch (error) {
      toast({ title: t('تعذر استيراد المكتبة', 'Could not import library'), description: (error as Error).message, variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const changeDraft = (patch: Partial<AdviceItem>) => setDraft((current) => current ? { ...current, ...patch } : current);

  return (
    <main dir="rtl" className="grain aew-app-wallpaper-surface min-h-[100dvh] bg-background text-foreground">
      <header className="sticky top-0 z-20 flex min-h-16 items-center gap-3 border-b border-border bg-sidebar/95 px-3 backdrop-blur sm:px-6">
        <Button type="button" variant="outline" size="sm" onClick={() => navigate('/settings?section=advice&from=%2F')} className="min-h-10 gap-2">
          <ArrowLeft className="size-4" />{t('الإعدادات', 'Settings')}
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-lg font-semibold sm:text-xl">{t('إدارة النصائح', 'Advice library')}</h1>
          <p className="hidden text-xs text-muted-foreground sm:block">{library.items.length} {t('نصيحة محفوظة محليًا', 'tips stored locally')}</p>
        </div>
        <Button type="button" variant="outline" onClick={() => importInputRef.current?.click()} disabled={busy} className="min-h-10 gap-2 px-3" aria-label={t('استيراد مكتبة', 'Import library')}>
          <Upload className="size-4" /><span className="hidden sm:inline">{t('استيراد', 'Import')}</span>
        </Button>
        <input ref={importInputRef} data-testid="input-import-advice-library" type="file" accept=".json,application/json" className="hidden" onChange={(event) => {
          const file = event.target.files?.[0] ?? null;
          setImportFile(file);
          if (file) setImportOpen(true);
        }} />
        <Button type="button" variant="outline" onClick={() => void downloadExport()} disabled={busy} className="min-h-10 gap-2 px-3" aria-label={t('تصدير مكتبة', 'Export library')}>
          <Download className="size-4" /><span className="hidden sm:inline">{t('تصدير', 'Export')}</span>
        </Button>
        <Button type="button" onClick={() => edit()} className="min-h-10 gap-2 px-3 sm:px-4">
          <Plus className="size-4" /><span className="hidden sm:inline">{t('نصيحة جديدة', 'New tip')}</span>
        </Button>
      </header>

      <div className="mx-auto max-w-[1500px] space-y-5 p-3 sm:p-6">
        {storageError && <div role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm">{storageError}</div>}

        <section className="grid gap-3 rounded-2xl border border-border bg-card/80 p-3 sm:grid-cols-[minmax(12rem,1fr)_repeat(4,auto)] sm:items-center sm:p-4">
          <label className="relative block">
            <Search className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input data-testid="input-advice-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)}
              placeholder={t('ابحث في النصائح أو التصنيف…', 'Search tips or categories…')}
              className="h-11 w-full rounded-xl border border-border bg-background ps-10 pe-3 text-sm outline-none focus:border-ring" />
          </label>
          <select aria-label={t('تصفية التصنيف', 'Filter category')} value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}
            className="h-11 min-w-36 rounded-xl border border-border bg-background px-3 text-sm">
            <option value="">{t('كل التصنيفات', 'All categories')}</option>
            {library.categories.map((category) => <option key={category} value={category}>{category}</option>)}
          </select>
          <select aria-label={t('تصفية مجموعة المدرس', 'Filter teacher group')} value={groupFilter} onChange={(event) => setGroupFilter(event.target.value)}
            className="h-11 min-w-36 rounded-xl border border-border bg-background px-3 text-sm">
            <option value="">{t('كل المجموعات', 'All groups')}</option>
            {library.groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
          </select>
          <select aria-label={t('تصفية حالة النصيحة', 'Filter advice status')} value={activeFilter} onChange={(event) => setActiveFilter(event.target.value as typeof activeFilter)}
            className="h-11 rounded-xl border border-border bg-background px-3 text-sm">
            <option value="all">{t('النصائح كلها', 'All tips')}</option>
            <option value="active">{t('المفعّلة فقط', 'Active only')}</option>
            <option value="inactive">{t('الموقوفة فقط', 'Inactive only')}</option>
          </select>
          <select aria-label={t('تصفية المفضلة', 'Filter favorites')} value={favoriteFilter} onChange={(event) => setFavoriteFilter(event.target.value as typeof favoriteFilter)}
            className="h-11 rounded-xl border border-border bg-background px-3 text-sm">
            <option value="all">{t('كل النصائح', 'All advice')}</option>
            <option value="favorites">{t('المفضّلة فقط', 'Favorites only')}</option>
          </select>
        </section>

        <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
          <div className="space-y-3">
            {visible.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-card/50 p-10 text-center text-sm text-muted-foreground">
                <BookOpen className="mx-auto mb-3 size-8 opacity-50" />
                {t('لا توجد نصائح مطابقة. أضف نصيحة أو غيّر البحث.', 'No matching tips. Add one or change the search.')}
              </div>
            ) : visible.map((item) => {
              const group = library.groups.find((entry) => entry.id === item.groupId);
              const position = sorted.findIndex((entry) => entry.id === item.id);
              return (
                <article key={item.id} data-testid={`advice-item-${item.id}`} className={cn('rounded-2xl border bg-card/90 p-3 shadow-sm sm:p-4', item.enabled ? 'border-border' : 'border-border/70 opacity-70')}>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                    {item.images.length > 0 && (
                      <div className="flex max-w-full gap-2 overflow-x-auto sm:w-32 sm:shrink-0 sm:flex-wrap">
                        {item.images.slice(0, 4).map((image) => <AdviceImage key={image.id} id={image.id} alt={image.alt || image.name} fit={image.fit} className="size-16 shrink-0 bg-secondary/30 sm:size-14" />)}
                        {item.images.length > 4 && <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-secondary text-xs">+{item.images.length - 4}</span>}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-base font-semibold">{item.title || t('نصيحة مصوّرة', 'Image advice')}</h2>
                        <span className="rounded-full bg-[hsl(var(--petrol)/.10)] px-2.5 py-1 text-[11px] text-[hsl(var(--petrol))]">{item.category}</span>
                        {group && <span className="rounded-full bg-secondary px-2.5 py-1 text-[11px] text-muted-foreground">{group.name}</span>}
                        <span className={cn('rounded-full px-2.5 py-1 text-[11px]', item.enabled ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'bg-secondary text-muted-foreground')}>
                          {item.enabled ? t('مفعّلة', 'Active') : t('موقوفة', 'Paused')}
                        </span>
                        {item.favorite && <span className="rounded-full bg-amber-500/10 px-2.5 py-1 text-[11px] text-amber-700 dark:text-amber-300">{t('مفضّلة', 'Favorite')}</span>}
                      </div>
                      {item.description && <p className="mt-1 text-xs text-muted-foreground">{item.description}</p>}
                      {item.text && <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{item.text}</p>}
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-1 sm:w-40 sm:shrink-0">
                      <button type="button" aria-label={item.favorite ? t('إزالة من المفضّلة', 'Remove from favorites') : t('إضافة إلى المفضّلة', 'Add to favorites')}
                        aria-pressed={item.favorite} onClick={() => toggleFavorite(item.id)} className="grid size-10 place-items-center rounded-lg border border-border hover:bg-secondary">
                        <Star className={cn('size-4', item.favorite && 'fill-amber-400 text-amber-500')} />
                      </button>
                      <button type="button" aria-label={t('تحريك لأعلى', 'Move up')} title={t('تحريك لأعلى', 'Move up')} disabled={position === 0} onClick={() => move(item.id, -1)} className="grid size-10 place-items-center rounded-lg border border-border disabled:opacity-30 hover:bg-secondary"><ArrowUp className="size-4" /></button>
                      <button type="button" aria-label={t('تحريك لأسفل', 'Move down')} title={t('تحريك لأسفل', 'Move down')} disabled={position === sorted.length - 1} onClick={() => move(item.id, 1)} className="grid size-10 place-items-center rounded-lg border border-border disabled:opacity-30 hover:bg-secondary"><ArrowDown className="size-4" /></button>
                      <button type="button" aria-label={item.enabled ? t('إيقاف النصيحة', 'Disable tip') : t('تفعيل النصيحة', 'Enable tip')} title={item.enabled ? t('إيقاف', 'Disable') : t('تفعيل', 'Enable')} onClick={() => toggleAdvice(item.id)} className="grid size-10 place-items-center rounded-lg border border-border hover:bg-secondary">
                        {item.enabled ? <ToggleRight className="size-4 text-[hsl(var(--petrol))]" /> : <ToggleLeft className="size-4 text-muted-foreground" />}
                      </button>
                      <button type="button" aria-label={t('تعديل النصيحة', 'Edit tip')} onClick={() => edit(item)} className="grid size-10 place-items-center rounded-lg border border-border hover:bg-secondary"><Pencil className="size-4" /></button>
                      <button type="button" aria-label={t('حذف النصيحة', 'Delete tip')} onClick={() => setPendingDelete(item.id)} className="grid size-10 place-items-center rounded-lg border border-border text-destructive hover:bg-destructive/10"><Trash2 className="size-4" /></button>
                    </div>
                  </div>
                  {pendingDelete === item.id && (
                    <div className="mt-3 flex flex-wrap items-center justify-end gap-2 rounded-xl bg-destructive/5 p-3 text-sm">
                      <span className="me-auto">{t('سيتم حذف النصيحة وصورها من هذا الجهاز.', 'This tip and its images will be deleted from this device.')}</span>
                      <Button type="button" variant="outline" onClick={() => setPendingDelete(null)} className="min-h-10">{t('إلغاء', 'Cancel')}</Button>
                      <Button type="button" variant="destructive" onClick={() => void confirmDelete()} className="min-h-10">{t('حذف', 'Delete')}</Button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          <aside className="space-y-4 rounded-2xl border border-border bg-card/80 p-4">
            <div>
              <h2 className="font-display text-lg font-semibold">{t('مجموعات المدرس', 'Teacher groups')}</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t('اجمع النصائح الخاصة بصف أو درس، ثم اربط كل نصيحة بالمجموعة المناسبة.', 'Organize tips by class or lesson and assign each tip to a group.')}</p>
            </div>
            <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); addGroup(); }}>
              <input value={groupName} onChange={(event) => setGroupName(event.target.value)} placeholder={t('اسم المجموعة', 'Group name')} className="h-10 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-sm" />
              <Button type="submit" disabled={!groupName.trim()} aria-label={t('إضافة مجموعة', 'Add group')} className="size-10 shrink-0 p-0"><Plus className="size-4" /></Button>
            </form>
            <div className="space-y-2">
              {library.groups.map((group) => (
                <div key={group.id} className="flex items-center gap-2 rounded-xl border border-border px-3 py-2">
                  <span className="min-w-0 flex-1 truncate text-sm">{group.name}</span>
                  <span className="text-xs text-muted-foreground">{library.items.filter((item) => item.groupId === group.id).length}</span>
                  <button type="button" onClick={() => deleteGroup(group.id)} aria-label={t('حذف المجموعة', 'Delete group')} title={t('حذف المجموعة', 'Delete group')} className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-destructive"><X className="size-4" /></button>
                </div>
              ))}
              {library.groups.length === 0 && <p className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">{t('لم تُنشأ مجموعات بعد.', 'No groups yet.')}</p>}
            </div>
            <div className="rounded-xl bg-[hsl(var(--petrol)/.07)] p-3 text-xs leading-relaxed text-muted-foreground">
              <Sparkles className="mb-1 size-4 text-[hsl(var(--petrol))]" />
              {t('تُحفظ النصائح والصور محليًا. النسخة الاحتياطية العامة تتضمنها، ويمكن نقل مكتبة النصائح وحدها من أزرار الاستيراد والتصدير أعلاه.', 'Tips and images are stored locally. The full backup includes them; the buttons above can transfer only this library.')}
            </div>
          </aside>
        </section>
      </div>

      <Dialog open={!!draft} onOpenChange={(open) => { if (!open) void cancelEdit(); }}>
        <DialogContent data-testid="dialog-edit-advice" className="max-h-[92dvh] w-[min(96vw,48rem)] overflow-y-auto">
          <DialogHeader className="text-right">
            <DialogTitle>{draft && library.items.some((item) => item.id === draft.id) ? t('تعديل النصيحة', 'Edit advice') : t('إضافة نصيحة', 'Add advice')}</DialogTitle>
            <DialogDescription>{t('يمكنك حفظ نص فقط، صورة فقط، أو الجمع بينهما.', 'Save text, images, or both.')}</DialogDescription>
          </DialogHeader>
          {draft && (
            <div className="space-y-4">
              <label className="block space-y-1.5 text-sm">
                <span>{t('العنوان', 'Title')}</span>
                <input value={draft.title} onChange={(event) => changeDraft({ title: event.target.value })} maxLength={120} className="h-11 w-full rounded-lg border border-border bg-background px-3" />
              </label>
              <label className="block space-y-1.5 text-sm">
                <span>{t('النص', 'Text')}</span>
                <textarea value={draft.text} onChange={(event) => changeDraft({ text: event.target.value })} rows={4} maxLength={5000} className="w-full resize-y rounded-lg border border-border bg-background p-3 leading-relaxed" />
              </label>
              <label className="block space-y-1.5 text-sm">
                <span>{t('وصف إضافي', 'Description')}</span>
                <textarea value={draft.description} onChange={(event) => changeDraft({ description: event.target.value })} rows={2} maxLength={1000} className="w-full resize-y rounded-lg border border-border bg-background p-3" />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1.5 text-sm">
                  <span>{t('التصنيف', 'Category')}</span>
                  <input list="advice-categories" value={draft.category} onChange={(event) => changeDraft({ category: event.target.value })} className="h-11 w-full rounded-lg border border-border bg-background px-3" />
                  <datalist id="advice-categories">{library.categories.map((category) => <option key={category} value={category} />)}</datalist>
                </label>
                <label className="block space-y-1.5 text-sm">
                  <span>{t('مجموعة المدرس', 'Teacher group')}</span>
                  <select value={draft.groupId ?? ''} onChange={(event) => changeDraft({ groupId: event.target.value || null })} className="h-11 w-full rounded-lg border border-border bg-background px-3">
                    <option value="">{t('بدون مجموعة', 'No group')}</option>
                    {library.groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
                  </select>
                </label>
              </div>
              <section className="space-y-2 rounded-xl border border-border p-3">
                <div className="flex items-center justify-between gap-3">
                  <div><h3 className="text-sm font-medium">{t('الصور', 'Images')}</h3><p className="text-xs text-muted-foreground">{t('يمكن إضافة أكثر من صورة. الحد الأقصى للصورة 30 ميجابايت.', 'Add multiple images. Each image can be up to 30 MB.')}</p></div>
                  <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-border px-3 text-sm hover:bg-secondary">
                    <ImagePlus className="size-4" />{t('إضافة صور', 'Add images')}
                    <input data-testid="input-advice-images" type="file" accept="image/*" multiple disabled={busy} onChange={(event) => void addImages(event)} className="sr-only" />
                  </label>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {draft.images.map((image) => (
                    <div key={image.id} className="flex gap-2 rounded-xl border border-border p-2">
                      <AdviceImage id={image.id} alt={image.alt || image.name} fit={image.fit} className="size-20 shrink-0 bg-secondary/30" />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <p className="truncate text-xs text-muted-foreground">{image.name}</p>
                        <input value={image.alt} onChange={(event) => changeDraft({ images: draft.images.map((entry) => entry.id === image.id ? { ...entry, alt: event.target.value } : entry) })} placeholder={t('وصف الصورة', 'Image description')} className="h-9 w-full rounded-md border border-border bg-background px-2 text-xs" />
                        <select aria-label={t('طريقة عرض الصورة', 'Image fit')} value={image.fit} onChange={(event) => changeDraft({ images: draft.images.map((entry) => entry.id === image.id ? { ...entry, fit: event.target.value as AdviceImageMeta['fit'] } : entry) })} className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs">
                          <option value="contain">{t('إظهار الصورة كاملة', 'Show entire image')}</option>
                          <option value="cover">{t('ملء المساحة', 'Fill the area')}</option>
                        </select>
                      </div>
                      <button type="button" aria-label={t('إزالة الصورة', 'Remove image')} onClick={() => void removeImageFromDraft(image.id)} className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-destructive"><X className="size-4" /></button>
                    </div>
                  ))}
                </div>
              </section>
              <label className="flex min-h-11 items-center gap-3 rounded-xl border border-border px-3 text-sm">
                <input type="checkbox" checked={draft.enabled} onChange={(event) => changeDraft({ enabled: event.target.checked })} className="size-4 accent-[hsl(var(--petrol))]" />
                {t('تفعيل النصيحة للعرض', 'Enable this advice for display')}
              </label>
              <label className="flex min-h-11 items-center gap-3 rounded-xl border border-border px-3 text-sm">
                <input type="checkbox" checked={draft.favorite} onChange={(event) => changeDraft({ favorite: event.target.checked })} className="size-4 accent-amber-500" />
                <Star className={cn('size-4', draft.favorite && 'fill-amber-400 text-amber-500')} />
                {t('إضافة إلى المفضّلة', 'Add to favorites')}
              </label>
            </div>
          )}
          <DialogFooter className="gap-2 sm:justify-start">
            <Button type="button" variant="outline" onClick={() => void cancelEdit()} className="min-h-11">{t('إلغاء', 'Cancel')}</Button>
            <Button type="button" onClick={saveDraft} disabled={busy || !draft} className="min-h-11">{busy ? t('جارٍ الحفظ…', 'Saving…') : t('حفظ النصيحة', 'Save advice')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader className="text-right">
            <DialogTitle>{t('استيراد مكتبة النصائح', 'Import advice library')}</DialogTitle>
            <DialogDescription>{importFile?.name} · {importFile ? (importFile.size / 1024 / 1024).toFixed(1) : '0'} MB</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3">
              <input type="radio" checked={importMode === 'merge'} onChange={() => setImportMode('merge')} className="mt-1 accent-[hsl(var(--petrol))]" />
              <span><strong className="block">{t('إضافة إلى مكتبتي', 'Merge with my library')}</strong><span className="text-xs text-muted-foreground">{t('تحتفظ بالنصائح الحالية وتضيف إليها محتوى الملف.', 'Keeps existing tips and adds the imported ones.')}</span></span>
            </label>
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-3">
              <input type="radio" checked={importMode === 'replace'} onChange={() => setImportMode('replace')} className="mt-1 accent-[hsl(var(--petrol))]" />
              <span><strong className="block">{t('استبدال مكتبتي بالكامل', 'Replace my entire library')}</strong><span className="text-xs text-muted-foreground">{t('سيحذف النصائح والصور الحالية من مكتبة النصائح قبل الاستبدال. لا يمس ملفات PDF أو التعليقات.', 'Replaces current advice and images only. PDFs and annotations are untouched.')}</span></span>
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => { setImportOpen(false); setImportFile(null); }} className="min-h-11">{t('إلغاء', 'Cancel')}</Button>
            <Button type="button" disabled={!importFile || busy} onClick={() => void runImport()} className="min-h-11">{busy ? t('جارٍ الاستيراد…', 'Importing…') : t('استيراد المكتبة', 'Import library')}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </main>
  );
}
