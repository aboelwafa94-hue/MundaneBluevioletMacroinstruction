import { useEffect, useMemo, useRef, useState } from 'react';
import { FilePlus2, ImagePlus, Library, Loader2, Plus, Save, Shapes, X } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ToolSettingsPanel } from '@/components/tool-settings-panel';
import { useSettings } from '@/lib/settings';
import { getBlob } from '@/lib/db';
import {
  normalizeWhiteboardPhotoLibrary, normalizeWhiteboardTemplateLibrary,
  whiteboardPhotoLibraryKey, whiteboardTemplateLibraryKey,
  WHITEBOARD_TEMPLATE_OPTIONS, type WhiteboardPageAppearance, type WhiteboardPhotoAsset, type WhiteboardSavedTemplate,
} from '@/lib/whiteboard-state';
import { readJSON, writeJSON } from '@/lib/settings';

type ImageOptions = { pages: number[]; opacity: number; placement: 'behind' | 'front'; pageBackground?: boolean };

function PhotoThumb({ asset }: { asset: WhiteboardPhotoAsset }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let alive = true;
    let url = '';
    void getBlob(asset.blobKey).then((blob) => {
      if (!blob) return;
      url = URL.createObjectURL(blob);
      if (alive) setSrc(url);
      else URL.revokeObjectURL(url);
    }).catch(() => undefined);
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [asset.blobKey]);
  return src
    ? <img src={src} alt="" aria-hidden="true" draggable={false} className="size-9 shrink-0 rounded-md border border-border/70 object-cover" />
    : <span className="grid size-9 shrink-0 place-items-center rounded-md border border-border/70 bg-secondary">
      <ImagePlus className="size-4 text-muted-foreground" />
    </span>;
}

export function WhiteboardPageManager({
  open, onOpenChange, currentPage, pageCount, pdfPageCount, pdfCurrentPage, currentAppearance, pdfBusy,
  selectedImage, onUpdateSelectedImage, onAddPages, onImportPdfPages, onSavePhoto, onApplyPhoto,
  showPageBackgroundPhotoAction,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  currentPage: number;
  pageCount: number;
  pdfPageCount: number;
  pdfCurrentPage: number;
  currentAppearance: WhiteboardPageAppearance;
  pdfBusy: { done: number; total: number } | null;
  selectedImage: { opacity?: number; placement?: 'behind' | 'front' } | null;
  onUpdateSelectedImage(patch: { opacity?: number; placement?: 'behind' | 'front' }): void;
  onAddPages(count: number, appearance: WhiteboardPageAppearance, saveAppearanceOverride: boolean): void;
  onImportPdfPages(pages: number[]): Promise<void>;
  onSavePhoto(file: File): Promise<WhiteboardPhotoAsset>;
  onApplyPhoto(asset: WhiteboardPhotoAsset, options: ImageOptions): Promise<void>;
  showPageBackgroundPhotoAction: boolean;
}) {
  const { t } = useSettings();
  const photoInput = useRef<HTMLInputElement>(null);
  const [templates, setTemplates] = useState<WhiteboardSavedTemplate[]>(() =>
    normalizeWhiteboardTemplateLibrary(readJSON<unknown>(whiteboardTemplateLibraryKey, [])));
  const [photos, setPhotos] = useState<WhiteboardPhotoAsset[]>(() =>
    normalizeWhiteboardPhotoLibrary(readJSON<unknown>(whiteboardPhotoLibraryKey, [])));
  const [selectedTemplateId, setSelectedTemplateId] = useState('current');
  const [newTemplateName, setNewTemplateName] = useState('');
  const [pageAmount, setPageAmount] = useState(1);
  const [pageTarget, setPageTarget] = useState<'current' | 'all' | 'selected'>('current');
  const [selectedPages, setSelectedPages] = useState(String(currentPage));
  const [opacity, setOpacity] = useState(100);
  const [placement, setPlacement] = useState<'behind' | 'front'>('behind');
  const [selectedPhotoId, setSelectedPhotoId] = useState('');
  const [busy, setBusy] = useState<'photo' | 'pdf' | null>(null);
  const [error, setError] = useState('');

  useEffect(() => writeJSON(whiteboardTemplateLibraryKey, templates), [templates]);
  useEffect(() => writeJSON(whiteboardPhotoLibraryKey, photos), [photos]);
  useEffect(() => setSelectedPages(String(currentPage)), [currentPage, pageCount]);

  const selectedTemplate = useMemo(
    () => templates.find((template) => template.id === selectedTemplateId),
    [selectedTemplateId, templates],
  );
  const imageTargets = useMemo(() => {
    if (pageTarget === 'current') return [currentPage];
    if (pageTarget === 'all') return Array.from({ length: pageCount }, (_, index) => index + 1);
    const pages = new Set<number>();
    for (const token of selectedPages.split(/[,\s،;]+/).filter(Boolean)) {
      const range = token.match(/^(\d+)\s*-\s*(\d+)$/);
      if (range) {
        const start = Number(range[1]), end = Number(range[2]);
        if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start || end > pageCount) return [];
        for (let page = start; page <= end; page++) pages.add(page);
      } else {
        const page = Number(token);
        if (!Number.isInteger(page) || page < 1 || page > pageCount) return [];
        pages.add(page);
      }
    }
    return [...pages].sort((a, b) => a - b);
  }, [currentPage, pageCount, pageTarget, selectedPages]);
  const chosenPhoto = photos.find((photo) => photo.id === selectedPhotoId);

  const addPages = () => {
    const count = Math.max(1, Math.min(200, Math.floor(Number(pageAmount) || 1)));
    const appearance = selectedTemplate?.appearance
      ?? (selectedTemplateId === 'current'
        ? currentAppearance
        : { ...currentAppearance, template: selectedTemplateId as WhiteboardPageAppearance['template'] });
    onAddPages(count, appearance, selectedTemplateId !== 'current');
  };

  const saveCurrentTemplate = () => {
    const name = newTemplateName.trim();
    if (!name) return;
    const template: WhiteboardSavedTemplate = {
      id: `template-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: name.slice(0, 80),
      appearance: currentAppearance,
      createdAt: Date.now(),
    };
    setTemplates((current) => [...current, template]);
    setSelectedTemplateId(template.id);
    setNewTemplateName('');
  };

  const applyPhoto = async (asset: WhiteboardPhotoAsset) => {
    if (!imageTargets.length) {
      setError(t('راجع أرقام الصفحات؛ يجب أن تكون بين 1 وعدد صفحات السبورة.', 'Check the page numbers; they must be within the board page count.'));
      return;
    }
    setError('');
    setBusy('photo');
    try {
      await onApplyPhoto(asset, { pages: imageTargets, opacity: opacity / 100, placement });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('تعذرت إضافة الصورة.', 'Could not add the image.'));
    } finally {
      setBusy(null);
    }
  };

  const applyPhotoAsPageBackground = async (asset: WhiteboardPhotoAsset) => {
    if (!imageTargets.length) {
      setError(t('راجع أرقام الصفحات؛ يجب أن تكون بين 1 وعدد صفحات السبورة.', 'Check the page numbers; they must be within the board page count.'));
      return;
    }
    setError('');
    setBusy('photo');
    try {
      await onApplyPhoto(asset, { pages: imageTargets, opacity: opacity / 100, placement: 'behind', pageBackground: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('تعذر تعيين صورة الخلفية.', 'Could not set the page background photo.'));
    } finally {
      setBusy(null);
    }
  };

  const addPhotoFile = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError(t('اختر ملف صورة مدعومًا.', 'Choose a supported image file.'));
      return;
    }
    if (file.size > 30 * 1024 * 1024) {
      setError(t('حجم الصورة أكبر من 30 ميجابايت.', 'The image is larger than 30 MB.'));
      return;
    }
    if (!imageTargets.length) {
      setError(t('راجع أرقام الصفحات؛ يجب أن تكون بين 1 وعدد صفحات السبورة.', 'Check the page numbers; they must be within the board page count.'));
      return;
    }
    setBusy('photo');
    setError('');
    try {
      const asset = await onSavePhoto(file);
      setPhotos((current) => [asset, ...current.filter((item) => item.id !== asset.id)]);
      setSelectedPhotoId(asset.id);
      await onApplyPhoto(asset, { pages: imageTargets, opacity: opacity / 100, placement });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('تعذرت إضافة الصورة.', 'Could not add the image.'));
    } finally {
      setBusy(null);
      if (photoInput.current) photoInput.current.value = '';
    }
  };

  const importPdf = async (pages: number[]) => {
    if (!pages.length || pdfBusy || busy) return;
    setBusy('pdf');
    setError('');
    try {
      await onImportPdfPages(pages);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('تعذر استيراد صفحات PDF.', 'Could not import PDF pages.'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ToolSettingsPanel asChild variant="dialog">
      <DialogContent data-testid="whiteboard-page-manager" dir="rtl"
        className="theme-chrome w-[min(94vw,38rem)]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FilePlus2 className="size-4 text-[hsl(var(--gold))]" />
            {t('إدارة صفحات السبورة ومصادرها', 'Whiteboard pages and sources')}
          </DialogTitle>
          <DialogDescription>
            {t(`السبورة مستقلة عن صفحات الملف — الصفحة ${currentPage} من ${pageCount}.`, `The board is independent from the document — page ${currentPage} of ${pageCount}.`)}
          </DialogDescription>
        </DialogHeader>

        <section className="space-y-2 rounded-xl border border-border/70 p-3">
          <h3 className="flex items-center gap-2 text-sm font-semibold"><Shapes className="size-4 text-[hsl(var(--petrol))]" />{t('إضافة صفحات وقوالب', 'Add pages and templates')}</h3>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>{t('عدد الصفحات الجديدة', 'Number of new pages')}</span>
            <input data-testid="whiteboard-add-page-count" type="number" min={1} max={200} value={pageAmount}
              onChange={(event) => setPageAmount(Math.max(1, Math.min(200, Number(event.currentTarget.value) || 1)))}
              className="h-9 w-20 rounded-md border border-input bg-background px-2 text-center text-foreground" />
          </label>
          <label className="grid gap-1 text-xs text-muted-foreground">
            {t('قالب الصفحة الجديدة', 'New page template')}
            <select data-testid="whiteboard-new-page-template" value={selectedTemplateId}
              onChange={(event) => setSelectedTemplateId(event.currentTarget.value)}
              className="h-9 rounded-md border border-input bg-background px-2 text-foreground">
              <option value="current">{t('استخدم إعدادات السبورة الحالية', 'Use current board settings')}</option>
              {WHITEBOARD_TEMPLATE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{t(option.ar, option.en)}</option>
              ))}
              {templates.map((template) => (
                <option key={template.id} value={template.id}>{template.name}</option>
              ))}
            </select>
          </label>
          <button type="button" data-testid="button-add-whiteboard-pages" onClick={addPages}
            className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-[hsl(var(--petrol))] px-3 text-sm font-semibold text-white hover:brightness-110">
            <Plus className="size-4" />{t(`إضافة ${pageAmount} صفحة`, `Add ${pageAmount} page${pageAmount === 1 ? '' : 's'}`)}
          </button>
          <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-2">
            <input aria-label={t('اسم القالب المحفوظ', 'Saved template name')} value={newTemplateName}
              onChange={(event) => setNewTemplateName(event.currentTarget.value)} maxLength={80}
              placeholder={t('اسم القالب الحالي لحفظه', 'Name this template')}
              className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-xs text-foreground" />
            <button type="button" data-testid="button-save-whiteboard-template" disabled={!newTemplateName.trim()}
              onClick={saveCurrentTemplate}
              className="flex min-h-9 items-center gap-1.5 rounded-md border border-border px-3 text-xs disabled:opacity-50">
              <Save className="size-3.5" />{t('حفظ القالب', 'Save template')}
            </button>
          </div>
          {templates.length > 0 && <p className="text-[10px] text-muted-foreground">
            <Library className="me-1 inline size-3" />{t(`${templates.length} قوالب محفوظة على هذا الجهاز.`, `${templates.length} templates saved on this device.`)}
          </p>}
        </section>

        <section className="space-y-2 rounded-xl border border-border/70 p-3">
          <h3 className="flex items-center gap-2 text-sm font-semibold"><ImagePlus className="size-4 text-[hsl(var(--petrol))]" />{t('مكتبة الصور المحلية', 'Local photo library')}</h3>
          <input ref={photoInput} data-testid="whiteboard-photo-input" type="file" accept="image/*" className="hidden"
            onChange={(event) => { void addPhotoFile(event.currentTarget.files?.[0]); }} />
          <button type="button" data-testid="button-import-whiteboard-photo" onClick={() => photoInput.current?.click()}
            className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-[hsl(var(--gold)/.55)] bg-[hsl(var(--gold)/.08)] px-3 text-sm hover:bg-[hsl(var(--gold)/.14)]">
            <ImagePlus className="size-4" />{t('اختيار صورة من الجهاز وإضافتها', 'Choose a photo from this device')}
          </button>
          {photos.length > 0 && (
            <div className="grid max-h-36 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2">
              {photos.map((photo) => (
                <button key={photo.id} type="button" data-testid={`whiteboard-photo-${photo.id}`}
                  aria-pressed={selectedPhotoId === photo.id} onClick={() => setSelectedPhotoId(photo.id)}
                  className={`flex min-h-10 items-center gap-2 rounded-md border px-2 text-start text-xs ${
                    selectedPhotoId === photo.id ? 'border-[hsl(var(--gold))] bg-[hsl(var(--gold)/.1)]' : 'border-border/70 hover:bg-secondary'
                  }`}>
                  <PhotoThumb asset={photo} />
                  <span className="min-w-0 flex-1 truncate">{photo.name}</span>
                  <span className="shrink-0 text-[10px] text-muted-foreground">{photo.width}×{photo.height}</span>
                </button>
              ))}
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <label className="grid gap-1 text-[11px] text-muted-foreground">
              {t('مكان التكرار', 'Apply to pages')}
              <select data-testid="whiteboard-photo-target" value={pageTarget}
                onChange={(event) => setPageTarget(event.currentTarget.value as typeof pageTarget)}
                className="h-9 rounded-md border border-input bg-background px-2 text-xs text-foreground">
                <option value="current">{t('الصفحة الحالية', 'Current page')}</option>
                <option value="all">{t('كل صفحات السبورة', 'All board pages')}</option>
                <option value="selected">{t('صفحات محددة', 'Selected pages')}</option>
              </select>
            </label>
            <label className="grid gap-1 text-[11px] text-muted-foreground">
              {t('طبقة الصورة', 'Image layer')}
              <select data-testid="whiteboard-photo-placement" value={placement}
                onChange={(event) => setPlacement(event.currentTarget.value as typeof placement)}
                className="h-9 rounded-md border border-input bg-background px-2 text-xs text-foreground">
                <option value="behind">{t('خلف الكتابة', 'Behind ink')}</option>
                <option value="front">{t('أمام الكتابة', 'In front of ink')}</option>
              </select>
            </label>
          </div>
          {pageTarget === 'selected' && (
            <label className="grid gap-1 text-[11px] text-muted-foreground">
              {t('أرقام الصفحات أو النطاقات مثل 1، 3-5', 'Page numbers or ranges, e.g. 1, 3-5')}
              <input data-testid="whiteboard-selected-pages" value={selectedPages}
                onChange={(event) => setSelectedPages(event.currentTarget.value)}
                className="h-9 rounded-md border border-input bg-background px-2 text-xs text-foreground" />
            </label>
          )}
          <label className="grid gap-1 text-[11px] text-muted-foreground">
            <span className="flex items-center justify-between"><span>{t('شفافية الصورة', 'Image opacity')}</span><output>{opacity}%</output></span>
            <input data-testid="whiteboard-photo-opacity" type="range" min={5} max={100} step={5} value={opacity}
              onChange={(event) => setOpacity(Number(event.currentTarget.value))} className="w-full accent-[hsl(var(--petrol))]" />
          </label>
          <button type="button" data-testid="button-apply-whiteboard-photo" disabled={!chosenPhoto || !!busy}
            onClick={() => chosenPhoto && void applyPhoto(chosenPhoto)}
            className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-border px-3 text-sm disabled:opacity-50">
            {busy === 'photo' ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
            {t(`إضافة الصورة إلى ${imageTargets.length || '—'} صفحة`, `Add image to ${imageTargets.length || '—'} page${imageTargets.length === 1 ? '' : 's'}`)}
          </button>
          {showPageBackgroundPhotoAction && (
            <button type="button" data-testid="button-apply-whiteboard-photo-background"
              disabled={!chosenPhoto || !!busy}
              onClick={() => chosenPhoto && void applyPhotoAsPageBackground(chosenPhoto)}
              className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-[hsl(var(--petrol)/.55)] bg-[hsl(var(--petrol)/.08)] px-3 text-sm disabled:opacity-50">
              {busy === 'photo' ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
              {t(`ملء ${imageTargets.length || '—'} صفحة بالخلفية`, `Fill ${imageTargets.length || '—'} page${imageTargets.length === 1 ? '' : 's'} with this background`)}
            </button>
          )}
        </section>

        {selectedImage && (
          <section className="space-y-2 rounded-xl border border-[hsl(var(--gold)/.45)] p-3">
            <h3 className="text-sm font-semibold">{t('تعديل الصورة المحددة', 'Edit selected image')}</h3>
            <p className="text-[11px] text-muted-foreground">
              {t('اسحب الصورة لتحريكها، واستخدم مقابضها لتغيير حجمها. الكتابة تبقى قابلة للتحرير.', 'Drag the image to move it and use its handles to resize it. Ink remains editable.')}
            </p>
            <label className="grid gap-1 text-[11px] text-muted-foreground">
              <span className="flex items-center justify-between">
                <span>{t('شفافية الصورة', 'Image opacity')}</span>
                <output>{Math.round((selectedImage.opacity ?? 1) * 100)}%</output>
              </span>
              <input data-testid="whiteboard-selected-photo-opacity" type="range" min={5} max={100} step={5}
                value={Math.round((selectedImage.opacity ?? 1) * 100)}
                onChange={(event) => onUpdateSelectedImage({ opacity: Number(event.currentTarget.value) / 100 })}
                className="w-full accent-[hsl(var(--petrol))]" />
            </label>
            <label className="grid gap-1 text-[11px] text-muted-foreground">
              {t('طبقة الصورة', 'Image layer')}
              <select data-testid="whiteboard-selected-photo-placement" value={selectedImage.placement ?? 'behind'}
                onChange={(event) => onUpdateSelectedImage({ placement: event.currentTarget.value as 'behind' | 'front' })}
                className="h-9 rounded-md border border-input bg-background px-2 text-xs text-foreground">
                <option value="behind">{t('خلف الكتابة', 'Behind ink')}</option>
                <option value="front">{t('أمام الكتابة', 'In front of ink')}</option>
              </select>
            </label>
          </section>
        )}

        {pdfPageCount > 0 && (
          <section className="space-y-2 rounded-xl border border-border/70 p-3">
            <h3 className="text-sm font-semibold">{t('إضافة صفحات من ملف PDF', 'Add pages from PDF')}</h3>
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              {t('تُضاف الصفحات كصور محلية مستقلة؛ يظل ملف PDF الأصلي دون تغيير.', 'Pages are added as local images; the original PDF is unchanged.')}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" data-testid="button-import-current-pdf-page" disabled={!!busy || !!pdfBusy}
                onClick={() => void importPdf([pdfCurrentPage])}
                className="flex min-h-10 items-center justify-center gap-2 rounded-lg border border-border px-2 text-xs disabled:opacity-50">
                {pdfBusy && <Loader2 className="size-3.5 animate-spin" />}
                {t(`إضافة الصفحة الحالية ${pdfCurrentPage}`, `Add current PDF page ${pdfCurrentPage}`)}
              </button>
              <button type="button" data-testid="button-import-entire-pdf" disabled={!!busy || !!pdfBusy}
                onClick={() => void importPdf(Array.from({ length: pdfPageCount }, (_, index) => index + 1))}
                className="flex min-h-10 items-center justify-center gap-2 rounded-lg border border-border px-2 text-xs disabled:opacity-50">
                {pdfBusy ? <Loader2 className="size-3.5 animate-spin" /> : <FilePlus2 className="size-3.5" />}
                {t(`إضافة الملف كله (${pdfPageCount})`, `Add entire PDF (${pdfPageCount})`)}
              </button>
            </div>
            {pdfBusy && (
              <p data-testid="whiteboard-pdf-import-progress" role="status" className="text-xs font-semibold text-[hsl(var(--petrol))]">
                {t(`جارٍ الاستيراد ${pdfBusy.done} من ${pdfBusy.total} صفحة`, `Importing ${pdfBusy.done} of ${pdfBusy.total} pages`)}
              </p>
            )}
          </section>
        )}

        {error && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive">{error}</p>}
        <DialogFooter>
          <button type="button" onClick={() => onOpenChange(false)}
            className="flex min-h-9 items-center justify-center gap-2 rounded-md border border-border px-3 text-xs">
            <X className="size-3.5" />{t('إغلاق', 'Close')}
          </button>
        </DialogFooter>
      </DialogContent>
      </ToolSettingsPanel>
    </Dialog>
  );
}
