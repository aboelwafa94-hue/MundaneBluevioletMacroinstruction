import { useEffect, useMemo, useState } from 'react';
import { Check, ClipboardCheck, ImagePlus, Minus, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  normalizeMiniWhiteboardTemplateLibrary,
  type MiniWhiteboardExtension,
  type MiniWhiteboardTemplate,
  type MiniWhiteboardTemplatePreset,
} from '@/lib/mini-whiteboard';
import { readMiniWhiteboardTemplateLibrary, writeMiniWhiteboardTemplateLibrary } from '@/lib/mini-whiteboard-storage';
import { uid } from '@/lib/db';
import { useSettings } from '@/lib/settings';

export interface MiniWhiteboardPresetDraft {
  template: MiniWhiteboardTemplate;
  backgroundColor: string;
  lineColor: string;
  lineSpacing: number;
  lineOpacity: number;
  backgroundImageDataUrl?: string;
  watermarkText?: string;
}

export function MiniWhiteboardControls({
  page,
  disabled,
  placementActive,
  preset,
  extensions,
  canUndoDelete,
  exportBusy = false,
  onPresetChange,
  onTogglePlacement,
  onToggleCollapse,
  onDeleteExtension,
  onResizeExtension,
  onClearInk,
  onUndoDelete,
  onExport,
}: {
  page: number;
  disabled: boolean;
  placementActive: boolean;
  preset: MiniWhiteboardPresetDraft;
  extensions: MiniWhiteboardExtension[];
  canUndoDelete: boolean;
  exportBusy?: boolean;
  onPresetChange: (preset: MiniWhiteboardPresetDraft) => void;
  onTogglePlacement: () => void;
  onToggleCollapse: (id: string) => void;
  onDeleteExtension: (id: string) => void;
  onResizeExtension: (id: string, height: number) => void;
  onClearInk: (id: string) => void;
  onUndoDelete: () => void;
  onExport: () => void;
}) {
  const { t } = useSettings();
  const [open, setOpen] = useState(false);
  const [templates, setTemplates] = useState<MiniWhiteboardTemplatePreset[]>([]);
  const [templateName, setTemplateName] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [resizeDrafts, setResizeDrafts] = useState<Record<string, string>>({});
  const pageExtensions = useMemo(() => extensions.filter((item) => item.page === page), [extensions, page]);

  useEffect(() => {
    const available = readMiniWhiteboardTemplateLibrary();
    setTemplates(available);
    const defaultTemplate = available.find((item) => item.isDefault);
    if (defaultTemplate) {
      setSelectedTemplateId(defaultTemplate.id);
    }
  // Load only once; parent changes to a preset are user edits and should not be overwritten.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveTemplates = (next: MiniWhiteboardTemplatePreset[]) => {
    const normalized = normalizeMiniWhiteboardTemplateLibrary(next);
    writeMiniWhiteboardTemplateLibrary(normalized);
    setTemplates(normalized);
  };

  const applyTemplate = (id: string) => {
    setSelectedTemplateId(id);
    const item = templates.find((template) => template.id === id);
    if (item) onPresetChange(item);
  };

  const saveTemplate = () => {
    const selected = templates.find((template) => template.id === selectedTemplateId);
    const name = selected?.name ?? templateName.trim();
    if (!name) return;
    const saved = { ...preset, id: selected?.id ?? `mini-template-${uid()}`, name, isDefault: selected?.isDefault ?? false, createdAt: selected?.createdAt ?? Date.now() };
    const next = selected
      ? templates.map((template) => template.id === selected.id ? saved : template)
      : [...templates, saved].slice(-12);
    try {
      saveTemplates(next);
      setTemplateName('');
    } catch (error) {
      window.alert(error instanceof Error ? error.message : t('تعذر حفظ القالب', 'Could not save template'));
    }
  };

  const setDefaultTemplate = () => {
    if (!selectedTemplateId) return;
    saveTemplates(templates.map((item) => ({ ...item, isDefault: item.id === selectedTemplateId })));
  };

  const deleteTemplate = () => {
    if (!selectedTemplateId) return;
    saveTemplates(templates.filter((item) => item.id !== selectedTemplateId));
    setSelectedTemplateId('');
  };

  const chooseBackgroundImage = (file: File | undefined) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/i.test(file.type) || file.size > 2_000_000) {
      window.alert(t('اختر PNG أو JPEG أو WebP بحجم لا يتجاوز 2MB.', 'Choose a PNG, JPEG, or WebP image up to 2 MB.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const image = typeof reader.result === 'string' ? reader.result : undefined;
      if (image) onPresetChange({ ...preset, backgroundImageDataUrl: image });
    };
    reader.onerror = () => window.alert(t('تعذر قراءة الصورة المحلية.', 'Could not read the local image.'));
    reader.readAsDataURL(file);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-testid="button-mini-whiteboard"
          aria-label={t('السبورة المصغرة', 'Mini Whiteboard')}
          title={t('السبورة المصغرة', 'Mini Whiteboard')}
          disabled={disabled}
          className={`grid size-8 place-items-center rounded-md transition-colors disabled:opacity-30 ${
            placementActive ? 'bg-primary/90 text-primary-foreground' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
          }`}
        >
          <ClipboardCheck className="size-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" align="start" dir="rtl" className="w-[min(360px,calc(100vw-24px))] max-h-[min(75vh,620px)] overflow-y-auto border-border bg-card p-3 text-foreground shadow-xl">
        <div className="space-y-3">
          <header className="flex items-center justify-between gap-2">
            <strong className="text-sm">{t('سبورة مصغرة للصفحة', 'Mini Whiteboard for page')} {page}</strong>
            <button type="button" data-testid="button-mini-whiteboard-export" onClick={onExport} disabled={!extensions.length || exportBusy}
              className="rounded-md border border-border px-2 py-1 text-[11px] disabled:opacity-40">
              {exportBusy ? t('جارٍ التصدير…', 'Exporting…') : t('تصدير نسخة PDF', 'Export PDF copy')}
            </button>
          </header>

          <label className="block space-y-1 text-xs">
            <span>{t('قالب المساحة الجديدة', 'New space template')}</span>
            <select value={selectedTemplateId || `preset:${preset.template}`} onChange={(event) => {
              const value = event.currentTarget.value;
              if (value.startsWith('preset:')) {
                setSelectedTemplateId('');
                onPresetChange({ ...preset, template: value.slice(7) as MiniWhiteboardTemplate });
              } else applyTemplate(value);
            }} className="h-9 w-full rounded-md border border-border bg-background px-2">
              <option value="preset:blank">{t('فارغ', 'Blank')}</option>
              <option value="preset:ruled">{t('مسطر', 'Ruled')}</option>
              <option value="preset:grid">{t('شبكة', 'Grid')}</option>
              <option value="preset:dot-grid">{t('شبكة نقطية', 'Dot grid')}</option>
              {templates.map((template) => <option key={template.id} value={template.id}>
                {template.name}{template.isDefault ? ` · ${t('افتراضي', 'Default')}` : ''}
              </option>)}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <label className="space-y-1">{t('لون الورق', 'Paper color')}
              <input aria-label={t('لون الورق', 'Paper color')} type="color" value={preset.backgroundColor}
                onChange={(event) => onPresetChange({ ...preset, backgroundColor: event.currentTarget.value })}
                className="h-8 w-full rounded border border-border bg-background p-1" />
            </label>
            <label className="space-y-1">{t('لون التخطيط', 'Pattern color')}
              <input aria-label={t('لون التخطيط', 'Pattern color')} type="color" value={preset.lineColor}
                onChange={(event) => onPresetChange({ ...preset, lineColor: event.currentTarget.value })}
                className="h-8 w-full rounded border border-border bg-background p-1" />
            </label>
            <label className="space-y-1">{t('المسافة بين الخطوط', 'Line spacing')}
              <input type="number" min={12} max={96} step={2} value={preset.lineSpacing}
                onChange={(event) => onPresetChange({ ...preset, lineSpacing: Number(event.currentTarget.value) })}
                className="h-8 w-full rounded border border-border bg-background px-2" />
            </label>
            <label className="space-y-1">{t('وضوح التخطيط', 'Pattern opacity')}
              <input type="range" min={0} max={100} value={preset.lineOpacity}
                onChange={(event) => onPresetChange({ ...preset, lineOpacity: Number(event.currentTarget.value) })}
                className="h-8 w-full" />
            </label>
          </div>

          <label className="flex items-center gap-2 rounded-md border border-border px-2 py-2 text-xs">
            <ImagePlus className="size-4 shrink-0" />
            <span className="flex-1">{t('صورة خلفية محلية', 'Local background image')}</span>
            <input type="file" accept="image/png,image/jpeg,image/webp" className="max-w-[130px] text-[10px]"
              onChange={(event) => {
                chooseBackgroundImage(event.currentTarget.files?.[0]);
                event.currentTarget.value = '';
              }} />
          </label>
          {preset.backgroundImageDataUrl && <button type="button" onClick={() => onPresetChange({ ...preset, backgroundImageDataUrl: undefined })}
            className="text-[11px] text-destructive underline">{t('إزالة الصورة', 'Remove image')}</button>}

          <label className="block space-y-1 text-xs">
            <span>{t('علامة المعلم أو العلامة المائية', 'Teacher mark or watermark')}</span>
            <input value={preset.watermarkText ?? ''} maxLength={80}
              onChange={(event) => onPresetChange({ ...preset, watermarkText: event.currentTarget.value || undefined })}
              className="h-9 w-full rounded-md border border-border bg-background px-2" />
          </label>

          <div className="flex flex-wrap gap-1.5">
            <button type="button" data-testid="button-mini-whiteboard-place" aria-pressed={placementActive} onClick={() => {
              onTogglePlacement();
              setOpen(false);
            }} className="flex min-h-9 flex-1 items-center justify-center gap-1 rounded-md bg-primary px-2 text-xs text-primary-foreground">
              {placementActive ? t('إيقاف وضع الإضافة', 'Stop placement') : t('اسحب على الصفحة للإضافة', 'Drag on page to add')}
            </button>
            <input aria-label={t('اسم القالب', 'Template name')} value={templateName} maxLength={80}
              onChange={(event) => setTemplateName(event.currentTarget.value)}
              placeholder={t('اسم القالب', 'Template name')}
              className="h-9 min-w-0 flex-1 rounded-md border border-border bg-background px-2 text-xs" />
            <button type="button" aria-label={selectedTemplateId
              ? t('تحديث القالب', 'Update template')
              : t('حفظ القالب', 'Save template')}
              disabled={selectedTemplateId ? !templates.some((item) => item.id === selectedTemplateId) : !templateName.trim()}
              onClick={saveTemplate}
              className="grid size-9 place-items-center rounded-md border border-border disabled:opacity-40"><Save className="size-4" /></button>
          </div>
          {templates.length > 0 && <div className="flex gap-2">
            <button type="button" onClick={setDefaultTemplate} disabled={!selectedTemplateId}
              className="flex min-h-8 flex-1 items-center justify-center gap-1 rounded-md border border-border text-[11px] disabled:opacity-40">
              <Check className="size-3.5" />{t('اجعله الافتراضي', 'Set as default')}
            </button>
            <button type="button" onClick={deleteTemplate} disabled={!selectedTemplateId}
              className="flex min-h-8 items-center justify-center gap-1 rounded-md border border-border px-2 text-[11px] disabled:opacity-40">
              <Trash2 className="size-3.5" />{t('حذف القالب', 'Delete template')}
            </button>
          </div>}

          {(pageExtensions.length > 0 || canUndoDelete) && <section className="space-y-1 border-t border-border pt-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">{t('مساحات الصفحة', 'Page spaces')}</span>
              {canUndoDelete && <button type="button" onClick={onUndoDelete} className="flex items-center gap-1 text-[11px] underline">
                <RotateCcw className="size-3.5" />{t('تراجع عن الحذف', 'Undo delete')}
              </button>}
            </div>
            {pageExtensions.map((extension, index) => <div key={extension.id} data-testid={`mini-whiteboard-row-${extension.id}`}
              className="flex items-center gap-2 rounded-md border border-border px-2 py-1.5 text-xs">
              <span className="flex-1">{t('مساحة', 'Space')} {index + 1}</span>
              <label className="flex items-center gap-1 text-muted-foreground">
                <span className="sr-only">{t('ارتفاع المساحة', 'Space height')}</span>
                <input aria-label={t('ارتفاع المساحة', 'Space height')} type="number" min={72} max={4096} step={24}
                  value={resizeDrafts[extension.id] ?? String(Math.round(extension.collapsed ? 72 : extension.height))}
                  disabled={extension.collapsed}
                  onChange={(event) => setResizeDrafts((drafts) => ({ ...drafts, [extension.id]: event.currentTarget.value }))}
                  onBlur={(event) => {
                    const next = Number(event.currentTarget.value);
                    if (Number.isFinite(next) && next >= 72) onResizeExtension(extension.id, next);
                    setResizeDrafts((drafts) => {
                      const nextDrafts = { ...drafts };
                      delete nextDrafts[extension.id];
                      return nextDrafts;
                    });
                  }}
                  className="h-7 w-16 rounded border border-border bg-background px-1 text-center text-foreground disabled:opacity-50" />
                px
              </label>
              <button type="button" title={extension.collapsed ? t('استعادة', 'Restore') : t('طي', 'Collapse')}
                aria-label={extension.collapsed ? t('استعادة المساحة', 'Restore space') : t('طي المساحة', 'Collapse space')}
                onClick={() => onToggleCollapse(extension.id)} className="grid size-7 place-items-center rounded border border-border">
                {extension.collapsed ? <Plus className="size-3.5" /> : <Minus className="size-3.5" />}
              </button>
              <button type="button" title={t('مسح الكتابة', 'Clear writing')}
                aria-label={t('مسح كتابة المساحة', 'Clear space writing')}
                onClick={() => {
                  if (window.confirm(t('مسح كل الكتابة في هذه المساحة؟', 'Clear all writing in this space?'))) onClearInk(extension.id);
                }}
                className="grid size-7 place-items-center rounded border border-border text-muted-foreground">
                <RotateCcw className="size-3.5" />
              </button>
              <button type="button" title={t('حذف المساحة', 'Delete space')}
                aria-label={t('حذف المساحة', 'Delete space')} onClick={() => onDeleteExtension(extension.id)}
                className="grid size-7 place-items-center rounded border border-border text-destructive"><Trash2 className="size-3.5" /></button>
            </div>)}
          </section>}
        </div>
      </PopoverContent>
    </Popover>
  );
}
