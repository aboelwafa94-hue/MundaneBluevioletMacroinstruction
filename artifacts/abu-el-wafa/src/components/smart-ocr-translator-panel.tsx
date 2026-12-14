import { useMemo, useState } from 'react';
import {
  BookOpen, Check, Clipboard, ExternalLink, Heart, History,
  Languages, LoaderCircle, Mic2, Plus, ScanLine, Search, Trash2, X,
} from 'lucide-react';
import { useSettings } from '@/lib/settings';
import type { LocalDictionaryEntry as TranslatorEntry, TranslatorHistoryItem } from '@/lib/db';
import {
  Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle,
} from '@/components/ui/sheet';

export type TranslatorMode = 'offline' | 'external';
export type { TranslatorEntry, TranslatorHistoryItem };

export interface SmartOcrTranslatorPanelProps {
  open: boolean;
  onClose(): void;
  pageNumber: number;
  selectionActive: boolean;
  onStartSelection(): void;
  onStopSelection(): void;
  selectedText: string;
  selectionSource: 'pdf-text' | 'ocr' | null;
  query: string;
  onQueryChange(value: string): void;
  mode: TranslatorMode;
  onModeChange(value: TranslatorMode): void;
  ocrState: 'idle' | 'running' | 'ready' | 'error';
  ocrError: string | null;
  ocrText: string;
  onRunOcr(): void;
  onCancelOcr(): void;
  dictionaryState: 'idle' | 'loading' | 'ready' | 'error';
  dictionaryError: string | null;
  matches: TranslatorEntry[];
  entries: TranslatorEntry[];
  history: TranslatorHistoryItem[];
  onSaveEntry(draft: { id?: string; source: string; sourceLanguage: 'ar' | 'en'; meanings: string[] }): void;
  onToggleFavorite(id: string): void;
  onDeleteEntry(id: string): void;
  onUseHistory(item: TranslatorHistoryItem): void;
  onCopy(): void;
  onExternalTranslate(): void;
  onSpeak(text: string): void;
  localVoiceLabel: string | null;
  speechRate: number;
  onSpeechRateChange(rate: number): void;
}

const controlClass = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-45';
const subtleButtonClass = 'inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
const sectionClass = 'rounded-xl border border-border bg-card p-4 shadow-sm';

function detectedLanguage(text: string): 'ar' | 'en' {
  return /[\u0600-\u06ff]/.test(text) ? 'ar' : 'en';
}

function formatHistorySource(source: TranslatorHistoryItem['source'], t: (ar: string, en: string) => string) {
  if (source === 'ocr') return t('مسح ضوئي', 'OCR');
  if (source === 'pdf-text') return t('نص PDF', 'PDF text');
  return t('يدوي', 'Manual');
}

export function SmartOcrTranslatorPanel(props: SmartOcrTranslatorPanelProps) {
  const { t, english } = useSettings();
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [draftSource, setDraftSource] = useState('');
  const [draftLanguage, setDraftLanguage] = useState<'ar' | 'en'>('ar');
  const [draftMeanings, setDraftMeanings] = useState('');
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const savedEntries = useMemo(
    () => favoriteOnly ? props.entries.filter((entry) => entry.favorite) : props.entries,
    [favoriteOnly, props.entries],
  );
  const sourceForDraft = props.query.trim() || props.selectedText.trim();
  const parsedMeanings = draftMeanings.split('\n').map((meaning) => meaning.trim()).filter(Boolean);

  const beginAdd = () => {
    setEditingId(undefined);
    setDraftSource(sourceForDraft);
    setDraftLanguage(detectedLanguage(sourceForDraft));
    setDraftMeanings('');
    setEditorOpen(true);
  };

  const beginEdit = (entry: TranslatorEntry) => {
    setEditingId(entry.id);
    setDraftSource(entry.source);
    setDraftLanguage(entry.sourceLanguage);
    setDraftMeanings(entry.meanings.join('\n'));
    setEditorOpen(true);
  };

  const saveDraft = () => {
    const source = draftSource.trim();
    if (!source || !parsedMeanings.length) return;
    props.onSaveEntry({ ...(editingId ? { id: editingId } : {}), source, sourceLanguage: draftLanguage, meanings: parsedMeanings });
    setEditorOpen(false);
  };

  const sourceLabel = (source: TranslatorEntry['sourceLanguage']) => source === 'ar'
    ? t('العربية', 'Arabic')
    : t('الإنجليزية', 'English');

  const renderEntry = (entry: TranslatorEntry, context: 'match' | 'saved') => (
    <article key={`${context}-${entry.id}`} data-testid={`translator-entry-${context}-${entry.id}`} className="rounded-lg border border-border/80 bg-background/50 p-3">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p lang={entry.sourceLanguage} dir={entry.sourceLanguage === 'ar' ? 'rtl' : 'ltr'} className="text-lg font-semibold leading-snug text-foreground">{entry.source}</p>
            <span className="rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground">{sourceLabel(entry.sourceLanguage)}</span>
          </div>
          <ul className="mt-2 space-y-1.5">
            {entry.meanings.map((meaning, index) => (
              <li key={`${entry.id}-${index}`} dir="auto" className="flex gap-2 text-sm leading-relaxed text-muted-foreground">
                <span aria-hidden="true" className="mt-[0.55rem] size-1.5 shrink-0 rounded-full bg-primary/75" />
                <span>{meaning}</span>
              </li>
            ))}
          </ul>
        </div>
        {context === 'saved' && (
          <div className="flex shrink-0 items-center gap-0.5">
            <button type="button" data-testid={`button-favorite-entry-${entry.id}`} className={subtleButtonClass} aria-label={entry.favorite ? t('إزالة من المفضلة', 'Remove from favorites') : t('إضافة إلى المفضلة', 'Add to favorites')} aria-pressed={entry.favorite} onClick={() => props.onToggleFavorite(entry.id)}>
              <Heart className={`size-4 ${entry.favorite ? 'fill-current text-gold-contrast' : ''}`} />
            </button>
            <button type="button" data-testid={`button-edit-entry-${entry.id}`} className={subtleButtonClass} onClick={() => beginEdit(entry)} aria-label={t('تعديل المدخل', 'Edit entry')}>
              <span className="text-xs font-semibold">{t('تعديل', 'Edit')}</span>
            </button>
            <button type="button" data-testid={`button-delete-entry-${entry.id}`} className={`${subtleButtonClass} hover:text-destructive`} onClick={() => setConfirmDeleteId(confirmDeleteId === entry.id ? null : entry.id)} aria-label={t('حذف المدخل', 'Delete entry')}>
              <Trash2 className="size-4" />
            </button>
          </div>
        )}
      </div>
      {context === 'saved' && confirmDeleteId === entry.id && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-destructive/35 bg-destructive/5 px-3 py-2">
          <p className="text-sm text-foreground">{t('حذف هذا المدخل من قاموسك الشخصي؟', 'Delete this entry from your personal dictionary?')}</p>
          <div className="flex gap-2">
            <button type="button" className={subtleButtonClass} onClick={() => setConfirmDeleteId(null)}>{t('إلغاء', 'Cancel')}</button>
            <button type="button" data-testid={`button-confirm-delete-entry-${entry.id}`} className="inline-flex min-h-9 items-center gap-1.5 rounded-md bg-destructive px-3 text-sm font-medium text-destructive-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => { props.onDeleteEntry(entry.id); setConfirmDeleteId(null); }}>
              <Trash2 className="size-3.5" />{t('حذف', 'Delete')}
            </button>
          </div>
        </div>
      )}
    </article>
  );

  return (
    <Sheet open={props.open} onOpenChange={(nextOpen) => { if (!nextOpen) props.onClose(); }}>
      <SheetContent
        side="right"
        dir="rtl"
        data-testid="smart-ocr-translator-panel"
        aria-describedby="translator-panel-description"
        className="flex h-[100dvh] w-full max-w-full flex-col gap-0 overflow-hidden border-border bg-background p-0 text-foreground sm:max-w-xl"
      >
        <SheetHeader className="shrink-0 border-b border-border bg-card px-5 py-4 text-right sm:px-6">
          <div className="flex items-start gap-3 pe-8">
            <span className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl border border-primary/25 bg-primary/10 text-primary">
              <Languages className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <SheetTitle className="text-base font-semibold">{t('المترجم الذكي', 'Smart translator')}</SheetTitle>
              <SheetDescription id="translator-panel-description" className="mt-1 text-xs leading-relaxed">
                {t(`مساحة ترجمة ومفردات شخصية · صفحة ${props.pageNumber}`, `Personal translation and vocabulary · page ${props.pageNumber}`)}
              </SheetDescription>
            </div>
            <span className="mt-1 inline-flex shrink-0 items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary">
              <span className="size-1.5 rounded-full bg-primary" />
              {t('محلي', 'Local')}
            </span>
          </div>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
          <div className="mx-auto max-w-2xl space-y-4">
            <section className={sectionClass} aria-labelledby="translator-mode-heading">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <h3 id="translator-mode-heading" className="text-sm font-semibold">{t('طريقة الترجمة', 'Translation mode')}</h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">{t('الترجمة الخارجية لا تبدأ إلا عند اختيارك لها.', 'External translation starts only when you choose it.')}</p>
                </div>
                <span aria-hidden="true" className="text-muted-foreground"><BookOpen className="size-4" /></span>
              </div>
              <div role="group" aria-label={t('طريقة الترجمة', 'Translation mode')} className="grid grid-cols-2 gap-2">
                <button type="button" data-testid="button-mode-offline" aria-pressed={props.mode === 'offline'} onClick={() => props.onModeChange('offline')} className={`min-h-10 rounded-md border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${props.mode === 'offline' ? 'border-primary bg-primary/10 text-foreground' : 'border-border bg-background text-muted-foreground hover:bg-secondary'}`}>
                  {t('القاموس المحلي', 'Offline dictionary')}
                </button>
                <button type="button" data-testid="button-mode-external" aria-pressed={props.mode === 'external'} onClick={() => props.onModeChange('external')} className={`min-h-10 rounded-md border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${props.mode === 'external' ? 'border-primary bg-primary/10 text-foreground' : 'border-border bg-background text-muted-foreground hover:bg-secondary'}`}>
                  {t('خارجي يدوي', 'External · manual')}
                </button>
              </div>
            </section>

            <section className={sectionClass} aria-labelledby="translator-source-heading">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 id="translator-source-heading" className="text-sm font-semibold">{t('نص الصفحة', 'Page text')}</h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">{t('حدد نصًا في ملف PDF أو امسح الصفحة عند الحاجة.', 'Select PDF text or scan the page when needed.')}</p>
                </div>
                {props.selectionSource && (
                  <span className="rounded-full border border-border px-2.5 py-1 text-[11px] text-muted-foreground">
                    {props.selectionSource === 'ocr' ? t('من OCR', 'From OCR') : t('من PDF', 'From PDF')}
                  </span>
                )}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {props.selectionActive ? (
                  <button type="button" data-testid="button-stop-selection" className={controlClass} onClick={props.onStopSelection}><X className="size-4" />{t('إنهاء التحديد', 'Stop selecting')}</button>
                ) : (
                  <button type="button" data-testid="button-start-selection" className={controlClass} onClick={props.onStartSelection}><Plus className="size-4" />{t('تحديد نص من PDF', 'Select PDF text')}</button>
                )}
                {props.ocrState === 'running' ? (
                  <button type="button" data-testid="button-cancel-ocr" className={controlClass} onClick={props.onCancelOcr}><X className="size-4" />{t('إلغاء المسح', 'Cancel scan')}</button>
                ) : (
                  <button type="button" data-testid="button-run-ocr" className={controlClass} onClick={props.onRunOcr} disabled={props.ocrState === 'ready'}><ScanLine className="size-4" />{props.ocrState === 'ready' ? t('اكتمل مسح الصفحة', 'Page scan complete') : t('مسح الصفحة بـ OCR', 'Scan page with OCR')}</button>
                )}
              </div>
              {props.ocrState === 'running' && (
                <div className="mt-3 rounded-lg border border-primary/25 bg-primary/5 p-3" role="status" aria-live="polite" data-testid="status-ocr-running">
                  <div className="flex items-center gap-2 text-sm font-medium"><LoaderCircle className="size-4 animate-spin text-primary" />{t('جارٍ التعرّف على نص الصفحة…', 'Recognizing text on this page…')}</div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-secondary"><div className="h-full w-2/5 animate-pulse rounded-full bg-primary" /></div>
                  <p className="mt-2 text-xs text-muted-foreground">{t('يمكنك إيقاف المسح في أي وقت.', 'You can stop the scan at any time.')}</p>
                </div>
              )}
              {props.ocrState === 'ready' && <p data-testid="status-ocr-ready" className="mt-3 text-xs text-muted-foreground" role="status">{t('انتهى المسح. راجع النص المستخرج قبل استخدامه.', 'Scan finished. Review the extracted text before using it.')}</p>}
              {props.ocrState === 'ready' && props.ocrText && (
                <div data-testid="translator-ocr-transcript" className="mt-3 rounded-lg border border-border/80 bg-background/60 p-3">
                  <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{t('النص الكامل المستخرج', 'Full OCR transcript')}</p>
                  <p dir="auto" className="max-h-40 overflow-y-auto whitespace-pre-wrap break-words text-sm leading-relaxed">{props.ocrText}</p>
                </div>
              )}
              {props.ocrState === 'error' && (
                <div data-testid="status-ocr-error" role="alert" className="mt-3 flex items-start justify-between gap-3 rounded-lg border border-destructive/35 bg-destructive/5 p-3 text-sm">
                  <p className="min-w-0 text-foreground">{props.ocrError || t('تعذر مسح الصفحة. يمكنك المحاولة مجددًا أو تحديد النص يدويًا.', 'The page could not be scanned. Retry or select text manually.')}</p>
                  <button type="button" data-testid="button-retry-ocr" className={`${subtleButtonClass} shrink-0`} onClick={props.onRunOcr}>{t('إعادة المحاولة', 'Retry')}</button>
                </div>
              )}
              {props.selectedText.trim() ? (
                <div className="mt-3 rounded-lg border border-border/80 bg-background/60 p-3">
                  <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{t('النص المحدد', 'Selected text')}</p>
                  <p dir="auto" lang={detectedLanguage(props.selectedText)} className="max-h-28 overflow-y-auto whitespace-pre-wrap break-words text-sm leading-relaxed">{props.selectedText}</p>
                </div>
              ) : (
                <div className="mt-3 rounded-lg border border-dashed border-border px-3 py-3 text-sm text-muted-foreground">
                  {t('لم يتم تحديد نص بعد. ابدأ التحديد من PDF أو استخدم OCR لصفحة ممسوحة ضوئيًا.', 'No text selected yet. Select text from the PDF or use OCR for a scanned page.')}
                </div>
              )}
            </section>

            <section className={sectionClass} aria-labelledby="translator-search-heading">
              <div className="flex items-center justify-between gap-3">
                <h3 id="translator-search-heading" className="text-sm font-semibold">{t('ابحث في مفرداتك', 'Look up vocabulary')}</h3>
                <span className="text-xs text-muted-foreground">{t('بدون اتصال', 'Offline · FreeDict')}</span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {t('قاموس FreeDict عربي–إنجليزي محلي مع مفرداتك الشخصية.', 'Bundled local FreeDict Arabic–English lookup with your personal entries.')}
              </p>
              <label htmlFor="translator-query" className="sr-only">{t('كلمة أو عبارة', 'Word or phrase')}</label>
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-input bg-background px-3 focus-within:ring-2 focus-within:ring-ring">
                <Search aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                <input id="translator-query" data-testid="input-translator-query" value={props.query} onChange={(event) => props.onQueryChange(event.target.value)} dir="auto" placeholder={t('اكتب كلمة أو عبارة…', 'Type a word or phrase…')} className="h-11 min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground" />
                {props.query && <button type="button" data-testid="button-clear-translator-query" aria-label={t('مسح البحث', 'Clear search')} onClick={() => props.onQueryChange('')} className="rounded p-1 text-muted-foreground hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><X className="size-4" /></button>}
              </div>
              {props.matches.length > 0 ? (
                <div className="mt-3 space-y-2" aria-live="polite" data-testid="translator-match-list">
                  {props.matches.map((entry) => renderEntry(entry, 'match'))}
                </div>
              ) : (
                <div className="mt-3 rounded-lg border border-dashed border-border px-3 py-4 text-center" data-testid="translator-empty-matches">
                  <p className="text-sm font-medium">{props.query.trim() ? t('لا توجد مطابقة محلية لهذه العبارة.', 'No offline match for this phrase.') : t('ابدأ بالكتابة للبحث في قاموسك.', 'Start typing to search your dictionary.')}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{t('أضف معنى بنفسك، أو اختر الترجمة الخارجية صراحةً.', 'Add your own meaning, or choose external translation explicitly.')}</p>
                </div>
              )}
              {props.dictionaryState === 'loading' && <p data-testid="status-dictionary-loading" className="mt-2 text-xs text-muted-foreground" role="status">{t('جارٍ فتح القاموس المحلي…', 'Loading the offline dictionary…')}</p>}
              {props.dictionaryState === 'error' && props.dictionaryError && <p data-testid="status-dictionary-error" className="mt-2 text-xs text-destructive" role="alert">{props.dictionaryError}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" data-testid="button-copy-translation" className={controlClass} onClick={props.onCopy} disabled={!props.query.trim() && !props.selectedText.trim()}><Clipboard className="size-4" />{t('نسخ', 'Copy')}</button>
                <button type="button" data-testid="button-external-translate" className={`${controlClass} border-accent/45`} onClick={props.onExternalTranslate} disabled={!props.query.trim() && !props.selectedText.trim()}><ExternalLink className="size-4" />{t('نسخ النص وفتح Google Translate', 'Copy text and open Google Translate')}</button>
                <button type="button" data-testid="button-speak-translation" className={controlClass} onClick={() => props.onSpeak(props.query.trim() || props.selectedText)} disabled={!props.localVoiceLabel || !(props.query.trim() || props.selectedText.trim())} title={props.localVoiceLabel ? t(`صوت محلي: ${props.localVoiceLabel}`, `Local voice: ${props.localVoiceLabel}`) : t('لا يوجد صوت محلي متاح', 'No local voice available')}>
                  <Mic2 className="size-4" />{t('استماع', 'Listen')}
                </button>
              </div>
              <p className="mt-2 text-xs text-muted-foreground" data-testid="text-local-voice-availability">
                {props.localVoiceLabel
                  ? t(`الصوت المحلي المتاح: ${props.localVoiceLabel}`, `Available local voice: ${props.localVoiceLabel}`)
                  : t('لا يوجد صوت محلي متاح على هذا الجهاز.', 'No local voice is available on this device.')}
              </p>
              <div className="mt-3 grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1.5">
                <label htmlFor="translator-speech-rate" className="text-xs font-medium text-muted-foreground">{t('سرعة النطق', 'Speech speed')}</label>
                <output htmlFor="translator-speech-rate" data-testid="text-speech-rate" dir="ltr" className="text-xs font-mono-num text-muted-foreground">{props.speechRate.toFixed(2)}×</output>
                <input id="translator-speech-rate" data-testid="input-speech-rate" type="range" min="0.75" max="1.5" step="0.25"
                  value={props.speechRate} disabled={!props.localVoiceLabel}
                  aria-valuetext={t(`${props.speechRate.toFixed(2)} مرة`, `${props.speechRate.toFixed(2)} times`)}
                  onChange={(event) => props.onSpeechRateChange(Number(event.target.value))}
                  className="col-span-2 h-5 w-full accent-primary disabled:opacity-45" />
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                {t('لن تُرسل الكلمات إلى Google إلا عند الضغط على الزر؛ انسخ النص والصقه هناك يدويًا.', 'Text is only handed off after you press the button; paste it into Google Translate yourself.')}
              </p>
              {(props.query.trim() || props.selectedText.trim()) && (
                <button type="button" data-testid="button-add-dictionary-entry" onClick={beginAdd} className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-md border border-primary/35 bg-primary/5 px-3 text-sm font-medium text-foreground hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <Plus className="size-4 text-primary" />{t('إضافة معنى إلى قاموسي', 'Add a meaning to my dictionary')}
                </button>
              )}
            </section>

            {editorOpen && (
              <section className={`${sectionClass} border-primary/35`} aria-labelledby="translator-editor-heading">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 id="translator-editor-heading" className="text-sm font-semibold">{editingId ? t('تعديل مدخل', 'Edit entry') : t('مدخل شخصي جديد', 'New personal entry')}</h3>
                    <p className="mt-1 text-xs text-muted-foreground">{t('المعاني التي تضيفها محفوظة وفق إعدادات التطبيق خارج هذه اللوحة.', 'Meanings you add are handled by the app outside this panel.')}</p>
                  </div>
                  <button type="button" data-testid="button-close-entry-editor" className={subtleButtonClass} onClick={() => setEditorOpen(false)} aria-label={t('إغلاق المحرر', 'Close editor')}><X className="size-4" /></button>
                </div>
                <div className="mt-4 space-y-3">
                  <div>
                    <label htmlFor="translator-entry-source" className="mb-1.5 block text-xs font-medium text-muted-foreground">{t('الكلمة أو العبارة', 'Word or phrase')}</label>
                    <input id="translator-entry-source" data-testid="input-entry-source" value={draftSource} onChange={(event) => { setDraftSource(event.target.value); if (!editingId) setDraftLanguage(detectedLanguage(event.target.value)); }} dir="auto" className="min-h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
                  </div>
                  <fieldset>
                    <legend className="mb-1.5 text-xs font-medium text-muted-foreground">{t('لغة المدخل', 'Entry language')}</legend>
                    <div className="flex gap-2">
                      {(['ar', 'en'] as const).map((language) => (
                        <button key={language} type="button" data-testid={`button-entry-language-${language}`} aria-pressed={draftLanguage === language} onClick={() => setDraftLanguage(language)} className={`min-h-9 rounded-md border px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${draftLanguage === language ? 'border-primary bg-primary/10 text-foreground' : 'border-border text-muted-foreground hover:bg-secondary'}`}>{sourceLabel(language)}</button>
                      ))}
                    </div>
                  </fieldset>
                  <div>
                    <label htmlFor="translator-entry-meanings" className="mb-1.5 block text-xs font-medium text-muted-foreground">{t('المعاني · معنى في كل سطر', 'Meanings · one per line')}</label>
                    <textarea id="translator-entry-meanings" data-testid="textarea-entry-meanings" value={draftMeanings} onChange={(event) => setDraftMeanings(event.target.value)} rows={3} dir="auto" placeholder={t('أضف معنى أو ملاحظة من صياغتك…', 'Add a meaning or your own note…')} className="w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-sm leading-relaxed outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring" />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button type="button" className={controlClass} onClick={() => setEditorOpen(false)}>{t('إلغاء', 'Cancel')}</button>
                    <button type="button" data-testid="button-save-entry" className="inline-flex min-h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-45" onClick={saveDraft} disabled={!draftSource.trim() || parsedMeanings.length === 0}><Check className="size-4" />{t('حفظ في قاموسي', 'Save to my dictionary')}</button>
                  </div>
                </div>
              </section>
            )}

            <section className={sectionClass} aria-labelledby="translator-library-heading">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 id="translator-library-heading" className="text-sm font-semibold">{t('قاموسي الشخصي', 'My dictionary')}</h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">{t(`${savedEntries.length} مدخل`, `${savedEntries.length} ${savedEntries.length === 1 ? 'entry' : 'entries'}`)}</p>
                </div>
                <button type="button" data-testid="button-filter-favorites" className={`${subtleButtonClass} border border-border`} aria-pressed={favoriteOnly} onClick={() => setFavoriteOnly((value) => !value)}>
                  <Heart className={`size-4 ${favoriteOnly ? 'fill-current text-gold-contrast' : ''}`} />{favoriteOnly ? t('كل المداخل', 'All entries') : t('المفضلة', 'Favorites')}
                </button>
              </div>
              {savedEntries.length ? <div className="mt-3 space-y-2">{savedEntries.map((entry) => renderEntry(entry, 'saved'))}</div> : (
                <div className="mt-3 rounded-lg border border-dashed border-border px-3 py-4 text-center" data-testid="translator-empty-dictionary">
                  <p className="text-sm font-medium">{favoriteOnly ? t('لا توجد مداخل مفضلة بعد.', 'No favorite entries yet.') : t('قاموسك الشخصي فارغ.', 'Your personal dictionary is empty.')}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{t('أضف معانيك لتعود إليها في جلسات الدراسة.', 'Add your own meanings to revisit during study sessions.')}</p>
                </div>
              )}
            </section>

            <section className={`${sectionClass} mb-2`} aria-labelledby="translator-history-heading">
              <div className="flex items-center gap-2">
                <History className="size-4 text-muted-foreground" />
                <h3 id="translator-history-heading" className="text-sm font-semibold">{t('عمليات البحث الأخيرة', 'Recent lookups')}</h3>
              </div>
              {props.history.length ? (
                <ul className="mt-3 divide-y divide-border/80">
                  {props.history.map((item) => (
                    <li key={item.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                      <button type="button" data-testid={`button-use-history-${item.id}`} onClick={() => props.onUseHistory(item)} className="min-h-10 min-w-0 flex-1 rounded-md text-start hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <span className="block truncate text-sm font-medium" dir="auto">{item.query}</span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">{formatHistorySource(item.source, t)}</span>
                      </button>
                      <span className="shrink-0 text-xs text-muted-foreground" dir="ltr">{new Date(item.createdAt).toLocaleDateString(english ? 'en' : 'ar', { month: 'short', day: 'numeric' })}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 rounded-lg border border-dashed border-border px-3 py-4 text-center text-sm text-muted-foreground" data-testid="translator-empty-history">{t('ستظهر عمليات البحث هنا.', 'Your recent lookups will appear here.')}</p>
              )}
            </section>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

export default SmartOcrTranslatorPanel;
