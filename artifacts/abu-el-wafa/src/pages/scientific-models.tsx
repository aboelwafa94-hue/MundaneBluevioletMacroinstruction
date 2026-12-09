import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'wouter';
import { ArrowLeft, Box, Globe, Loader2, Pencil, Search, Trash2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ModelImportDialog, formatBytes, type PreparedModel } from '@/components/model-import-dialog';
import { ModelViewer } from '@/components/model-viewer';
import { pickedFilesFrom, prepareModelFromPickedFiles, rejectionMessage } from '@/lib/model-library/import-files';
import { deleteModel, filterModels, listModels, renameModel } from '@/lib/model-library/model-store';
import { MODEL_CATEGORIES, modelCategoryLabel, type ModelCategoryId, type ModelRecord } from '@/lib/model-library/model-types';
import { openScientificBrowser, scientificBrowserAvailable } from '@/lib/scientific-browser-launch';
import { listStagedDownloads, readStagedDownload, discardStagedDownload } from '@/lib/staged-downloads';
import { useToast } from '@/hooks/use-toast';


/** "المجسمات ثلاثية الأبعاد": local 3D model library. Independent of the PDF reader and the diagram library. */
export default function ScientificModels() {
  const [, navigate] = useLocation();
  const { toast, dismiss } = useToast();
  const [models, setModels] = useState<ModelRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ModelCategoryId | 'all'>('all');
  const [prepared, setPrepared] = useState<(PreparedModel & { staged?: string }) | null>(null);
  const [viewing, setViewing] = useState<ModelRecord | null>(null);
  const [renaming, setRenaming] = useState<ModelRecord | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [deleting, setDeleting] = useState<ModelRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const preparedRef = useRef(prepared);
  preparedRef.current = prepared;

  const refresh = useCallback(async () => {
    try {
      setModels(await listModels());
    } catch {
      toast({ title: 'تعذر فتح مخزن المجسمات', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  const checkStaged = useCallback(async () => {
    if (!scientificBrowserAvailable() || preparedRef.current) return;
    try {
      const staged = await listStagedDownloads();
      const next = staged[0];
      if (!next) return;
      const bytes = await readStagedDownload(next);
      setPrepared({ fileName: next.fileName, bytes, source: 'تنزيل من المتصفح العلمي', staged: next.fileName });
    } catch {
      // Nothing staged, or the browser commands are unavailable on this platform.
    }
  }, []);

  // The floating tip card would cover card buttons and viewer controls on phones; hide it on this route only.
  useEffect(() => {
    document.documentElement.setAttribute('data-hide-floating-tips', 'true');
    return () => document.documentElement.removeAttribute('data-hide-floating-tips');
  }, []);

  useEffect(() => {
    void refresh();
    void checkStaged();
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel('aew-3d-models');
      channel.onmessage = () => { void checkStaged(); };
    } catch {
      channel = null;
    }
    const onFocus = () => { void refresh(); void checkStaged(); };
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      channel?.close();
    };
  }, [refresh, checkStaged]);

  const visible = useMemo(() => filterModels(models, query, category), [models, query, category]);

  const pick = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    setBusy(true);
    try {
      dismiss();
      setPrepared(await prepareModelFromPickedFiles(pickedFilesFrom(list)));
    } catch (failure) {
      toast({ title: 'تعذر استيراد الملف', description: rejectionMessage(failure), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const closeImport = () => {
    const staged = prepared?.staged;
    setPrepared(null);
    if (staged) void discardStagedDownload(staged).catch(() => undefined);
  };

  const openBrowser = async () => {
    const result = await openScientificBrowser();
    if (result === 'failed') toast({ title: 'تعذر فتح المتصفح العلمي', variant: 'destructive' });
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      await deleteModel(deleting.id);
      setModels((current) => current.filter((model) => model.id !== deleting.id));
      toast({ title: 'تم حذف المجسم' });
    } catch {
      toast({ title: 'تعذر حذف المجسم', variant: 'destructive' });
    }
    setDeleting(null);
  };

  const confirmRename = async () => {
    if (!renaming) return;
    try {
      const updated = await renameModel(renaming.id, renameValue);
      if (updated) setModels((current) => current.map((model) => (model.id === updated.id ? updated : model)));
      setRenaming(null);
    } catch (failure) {
      toast({ title: 'تعذر تغيير الاسم', description: rejectionMessage(failure), variant: 'destructive' });
    }
  };

  const fieldClass = 'h-9 w-full rounded-md border border-border bg-card px-2 text-sm outline-none focus:ring-2 focus:ring-primary';
  return (
    <main dir="rtl" className="aew-app-wallpaper-surface min-h-[100dvh] bg-background text-foreground" data-testid="page-scientific-models">
      <header className="sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-3 px-4 py-3 md:px-8">
          <Button variant="ghost" size="icon" aria-label="رجوع للمكتبة العلمية" title="رجوع للمكتبة العلمية" onClick={() => navigate(`/scientific-library${window.location.search}`)}><ArrowLeft className="rtl:rotate-180" /></Button>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] uppercase tracking-[.18em] text-muted-foreground">Abu El Wafa Studio</div>
            <h1 className="font-display text-xl leading-tight md:text-2xl" data-testid="text-models-title">المجسمات ثلاثية الأبعاد</h1>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {scientificBrowserAvailable() && <Button variant="outline" onClick={() => void openBrowser()} data-testid="button-open-scientific-browser"><Globe className="size-4 text-accent" /><span className="hidden sm:inline">المتصفح العلمي</span></Button>}
            <Button disabled={busy} onClick={() => fileInput.current?.click()} data-testid="button-import-model">{busy ? <Loader2 className="animate-spin" /> : <Upload />}<span className="hidden sm:inline">استيراد مجسم</span></Button>
            <Button variant="outline" disabled={busy} onClick={() => folderInput.current?.click()} title="لمجسم glTF بملفاته في فولدر"><span className="hidden sm:inline">استيراد فولدر glTF</span><span className="sm:hidden">فولدر</span></Button>
          </div>
          <input ref={fileInput} type="file" multiple accept=".glb,.gltf,.bin,.png,.jpg,.jpeg,.webp" className="hidden" data-testid="input-model-file" onChange={(event) => { void pick(event.target.files); event.currentTarget.value = ''; }} />
          <input ref={folderInput} type="file" multiple className="hidden" {...({ webkitdirectory: '' } as Record<string, string>)} onChange={(event) => { void pick(event.target.files); event.currentTarget.value = ''; }} />
        </div>
      </header>
      <div className="mx-auto max-w-[1440px] px-4 pb-16 pt-6 md:px-8">
        <div className="mb-5 flex flex-wrap items-center gap-2">
          <div className="relative min-w-[12rem] flex-1">
            <Search className="pointer-events-none absolute right-2 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input className={`${fieldClass} pr-8`} placeholder="ابحث باسم المجسم أو المصدر" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="بحث" data-testid="input-model-search" />
          </div>
          <select className={`${fieldClass} !w-48`} value={category} onChange={(event) => setCategory(event.target.value as ModelCategoryId | 'all')} aria-label="التصنيف" data-testid="select-model-category">
            <option value="all">كل التصنيفات</option>
            {MODEL_CATEGORIES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </div>
        {loading ? (
          <div className="grid place-items-center py-20 text-sm text-muted-foreground"><Loader2 className="animate-spin" /></div>
        ) : models.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground" data-testid="empty-models">
            <Box className="mx-auto mb-3 size-10 opacity-60" />
            لسه مفيش مجسمات. استورد ملف GLB أو glTF من جهازك{scientificBrowserAvailable() ? ' أو نزّله من المتصفح العلمي' : ''}. مفيش حاجة بتتنزل لوحدها.
          </div>
        ) : visible.length === 0 ? (
          <div className="py-16 text-center text-sm text-muted-foreground">مفيش مجسم بالبحث أو التصنيف ده.</div>
        ) : (
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5" data-testid="grid-models">
            {visible.map((model) => (
              <li key={model.id} className="overflow-hidden rounded-xl border border-border bg-card" data-testid={`card-model-${model.id}`}>
                <button type="button" className="block aspect-square w-full bg-[#0b1220]" onClick={() => { dismiss(); setViewing(model); }} aria-label={`فتح ${model.name}`}>
                  {model.thumbnail ? <img src={model.thumbnail} alt="" className="size-full object-cover" /> : <span className="grid size-full place-items-center text-muted-foreground"><Box className="size-10" /></span>}
                </button>
                <div className="space-y-1 p-2.5">
                  <div className="truncate text-sm font-semibold" title={model.name}>{model.name}</div>
                  <div className="text-xs text-muted-foreground">{modelCategoryLabel(model.category)} · {formatBytes(model.byteSize)}{model.heavy ? ' · ثقيل' : ''}</div>
                  <div className="flex items-center gap-1 pt-1">
                    <Button className="h-8 flex-1 text-xs" onClick={() => { dismiss(); setViewing(model); }}>فتح</Button>
                    <Button variant="outline" size="icon" className="size-8" aria-label="تغيير الاسم" title="تغيير الاسم" onClick={() => { setRenaming(model); setRenameValue(model.name); }}><Pencil className="size-3.5" /></Button>
                    <Button variant="outline" size="icon" className="size-8" aria-label="حذف" title="حذف" onClick={() => setDeleting(model)}><Trash2 className="size-3.5" /></Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-8 text-xs text-muted-foreground">المجسمات بتتحفظ على الجهاز ده بس وبتشتغل من غير إنترنت. راجع ترخيص كل مجسم قبل استخدامه، وبعض المجسمات مولّدة بالذكاء الاصطناعي ومش مضمونة علميًا.</p>
      </div>

      <ModelImportDialog
        prepared={prepared}
        onClose={closeImport}
        onImported={(record) => {
          const staged = prepared?.staged;
          setPrepared(null);
          setModels((current) => [record, ...current]);
          if (staged) void discardStagedDownload(staged).catch(() => undefined);
          toast({ title: 'تم استيراد المجسم', description: record.name });
        }}
      />
      {viewing && <ModelViewer key={viewing.id} model={viewing} onClose={() => setViewing(null)} onThumbnail={(record) => setModels((current) => current.map((model) => (model.id === record.id ? record : model)))} />}

      <Dialog open={!!renaming} onOpenChange={(open) => { if (!open) setRenaming(null); }}>
        <DialogContent dir="rtl" className="max-w-sm">
          <DialogHeader><DialogTitle>تغيير اسم المجسم</DialogTitle><DialogDescription className="sr-only">اكتب الاسم الجديد</DialogDescription></DialogHeader>
          <input className={fieldClass} value={renameValue} maxLength={80} onChange={(event) => setRenameValue(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void confirmRename(); }} />
          <div className="flex gap-2"><Button disabled={!renameValue.trim()} onClick={() => void confirmRename()}>حفظ</Button><Button variant="outline" onClick={() => setRenaming(null)}>إلغاء</Button></div>
        </DialogContent>
      </Dialog>
      <Dialog open={!!deleting} onOpenChange={(open) => { if (!open) setDeleting(null); }}>
        <DialogContent dir="rtl" className="max-w-sm">
          <DialogHeader><DialogTitle>حذف المجسم؟</DialogTitle><DialogDescription>هيتحذف «{deleting?.name}» من الجهاز نهائيًا.</DialogDescription></DialogHeader>
          <div className="flex gap-2"><Button variant="destructive" onClick={() => void confirmDelete()} data-testid="button-confirm-delete-model">حذف</Button><Button variant="outline" onClick={() => setDeleting(null)}>إلغاء</Button></div>
        </DialogContent>
      </Dialog>
    </main>
  );
}
