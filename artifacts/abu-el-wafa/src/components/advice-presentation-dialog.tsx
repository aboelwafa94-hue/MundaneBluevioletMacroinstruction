import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ArrowLeft, ArrowRight, Expand, Image as ImageIcon, Minimize2, Search, Sparkles, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AdviceImage } from '@/components/advice-image';
import {
  canAnimateAdvice, readAdviceDisplaySettings, readAdviceLibrary, setAdviceFavorite,
  subscribeAdviceLibrary, type AdviceItem, type AdviceLibrary,
} from '@/lib/advice-library';
import { useSettings } from '@/lib/settings';
import { cn } from '@/lib/utils';

export function AdvicePresentationDialog({ open, item, onOpenChange, onAnother, onPrevious, onSelectItem }: {
  open: boolean;
  item: AdviceItem | null;
  onOpenChange(open: boolean): void;
  onAnother(category?: string): void | Promise<void>;
  onPrevious?(): void;
  onSelectItem?(item: AdviceItem): void;
}) {
  const { t } = useSettings();
  const [animate, setAnimate] = useState(false);
  const [style, setStyle] = useState('zoom-fade');
  const [speed, setSpeed] = useState('normal');
  const [fullscreen, setFullscreen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [library, setLibrary] = useState<AdviceLibrary | null>(null);
  const [displaySettings, setDisplaySettings] = useState(() => readAdviceDisplaySettings());
  const [controlsVisible, setControlsVisible] = useState(true);
  const [actionBusy, setActionBusy] = useState(false);
  const [activityRevision, setActivityRevision] = useState(0);
  const wasOpenRef = useRef(false);
  const swipeStartRef = useRef<{ pointerId: number; x: number; y: number; target: EventTarget | null } | null>(null);
  const controlsTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const settings = readAdviceDisplaySettings();
    setDisplaySettings(settings);
    setAnimate(canAnimateAdvice(settings));
    setStyle(settings.animationStyle);
    setSpeed(settings.animationSpeed);
    if (open && !wasOpenRef.current) {
      setSelectedCategory('');
      setQuery('');
      setFavoritesOnly(false);
    }
    wasOpenRef.current = open;
    if (!open) {
      setFullscreen(false);
      setPickerOpen(false);
      setControlsVisible(true);
      setActionBusy(false);
      return;
    }
    const refresh = () => {
      try { setLibrary(readAdviceLibrary()); } catch { setLibrary(null); }
    };
    refresh();
    return subscribeAdviceLibrary(refresh);
  }, [open, item?.id]);

  useEffect(() => {
    if (controlsTimerRef.current !== null) window.clearTimeout(controlsTimerRef.current);
    controlsTimerRef.current = null;
    if (!open || !fullscreen || !displaySettings.studentControlsAutoHide || !controlsVisible || pickerOpen || actionBusy) return;
    controlsTimerRef.current = window.setTimeout(
      () => setControlsVisible(false),
      displaySettings.studentControlsHideDelay * 1000,
    );
    return () => {
      if (controlsTimerRef.current !== null) window.clearTimeout(controlsTimerRef.current);
      controlsTimerRef.current = null;
    };
  }, [actionBusy, activityRevision, controlsVisible, displaySettings, fullscreen, open, pickerOpen]);

  const visibleLibraryItems = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('ar');
    return [...(library?.items ?? [])]
      .filter((entry) => entry.enabled)
      .filter((entry) => !selectedCategory || entry.category === selectedCategory)
      .filter((entry) => !favoritesOnly || entry.favorite)
      .filter((entry) => !needle || [entry.title, entry.text, entry.description, entry.category]
        .some((value) => value.toLocaleLowerCase('ar').includes(needle)))
      .sort((first, second) => first.order - second.order || first.title.localeCompare(second.title, 'ar'));
  }, [favoritesOnly, library, query, selectedCategory]);

  const activeItem = library?.items.find((entry) => entry.id === item?.id) ?? item;
  const revealControls = () => {
    setControlsVisible(true);
    setActivityRevision((revision) => revision + 1);
  };
  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setFullscreen(false);
      setPickerOpen(false);
      setControlsVisible(true);
    }
    onOpenChange(next);
  };
  const toggleFavorite = () => {
    if (!activeItem) return;
    setAdviceFavorite(activeItem.id, !activeItem.favorite);
  };
  const showAnother = async () => {
    revealControls();
    setActionBusy(true);
    try {
      await onAnother(selectedCategory || undefined);
    } finally {
      setActionBusy(false);
    }
  };
  const showPrevious = () => {
    if (!onPrevious) return;
    revealControls();
    onPrevious();
  };
  const handlePresentationPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!fullscreen) return;
    revealControls();
    const target = event.target;
    if (target instanceof Element && target.closest('button, a, input, select, [role="button"], [data-advice-interactive]')) return;
    swipeStartRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, target };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* pointer may already be released */ }
  };
  const handlePresentationPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    if (!start || start.pointerId !== event.pointerId) return;
    swipeStartRef.current = null;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
    event.preventDefault();
    if (dx < 0) void showAnother();
    else showPrevious();
  };

  useEffect(() => {
    if (!open || !fullscreen) return;
    const navigateByKey = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      if (event.target instanceof HTMLElement && event.target.closest('button, input, select, textarea')) return;
      event.preventDefault();
      revealControls();
      if (event.key === 'ArrowLeft') void showAnother();
      else showPrevious();
    };
    window.addEventListener('keydown', navigateByKey);
    return () => window.removeEventListener('keydown', navigateByKey);
  }, [fullscreen, onPrevious, onAnother, open, selectedCategory]);

  const textLength = activeItem?.text.length ?? 0;
  const preferredFontSize = textLength > 420 ? 2.35 : textLength > 280 ? 2.9 : textLength > 160 ? 3.6 : 4.5;
  const fontScale = displaySettings.presentationFontScale / 100;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        data-testid="dialog-advice-presentation"
        data-advice-animation={animate ? style : 'none'}
        data-advice-speed={speed}
        data-advice-fullscreen={fullscreen}
        data-advice-controls-visible={controlsVisible}
        onPointerDown={handlePresentationPointerDown}
        onPointerUp={handlePresentationPointerUp}
        onPointerCancel={() => { swipeStartRef.current = null; }}
        onClick={(event) => {
          if (fullscreen && !(event.target instanceof Element && event.target.closest('button, input, select, [role="button"]'))) revealControls();
        }}
        className={cn(
          'max-h-[92dvh] w-[min(94vw,62rem)] overflow-y-auto border-[hsl(var(--petrol)/.25)] bg-card p-5 sm:p-8',
          fullscreen && '!fixed !inset-0 !left-0 !top-0 !flex !touch-none !flex-col !h-[100dvh] !max-h-none !w-screen !max-w-none !translate-x-0 !translate-y-0 !rounded-none !border-0 !bg-[hsl(220_30%_6%)] !p-4 !text-white sm:!p-8',
        )}
      >
        {fullscreen && <DialogTitle className="sr-only">{activeItem?.title.trim() || t('لحظة إلهام', 'Inspiration moment')}</DialogTitle>}
        {!fullscreen && <DialogHeader className="text-right">
          <div className="mb-2 flex items-center gap-2 text-[hsl(var(--petrol))]">
            <Sparkles className="size-5" />
            <span className="text-xs font-semibold">{activeItem?.category ?? t('لحظة إلهام', 'Inspiration moment')}</span>
          </div>
          <DialogTitle className={cn('font-display text-2xl leading-relaxed sm:text-4xl', activeItem?.title.trim() ? 'font-display' : 'sr-only', animate && 'advice-sequence-title')}>
            {activeItem?.title.trim() || t('لحظة إلهام', 'Inspiration moment')}
          </DialogTitle>
          {activeItem?.description && <DialogDescription className={cn('text-sm leading-relaxed sm:text-base', animate && 'advice-sequence-description')}>{activeItem.description}</DialogDescription>}
        </DialogHeader>}
        {activeItem && (
          <div key={activeItem.id} data-advice-animation={animate ? style : 'none'} data-advice-speed={speed}
            className={cn('advice-presentation-enter flex min-h-0 flex-col gap-4', fullscreen && 'mx-auto w-full max-w-7xl flex-1 justify-center')}>
            {fullscreen && activeItem.title.trim() && <h1 className={cn('advice-sequence-title text-center font-display text-3xl leading-relaxed sm:text-5xl', animate && 'advice-sequence-title')}>{activeItem.title}</h1>}
            {fullscreen && activeItem.description && <p className="advice-sequence-description text-center text-sm leading-relaxed text-white/75 sm:text-lg">{activeItem.description}</p>}
            <div className={cn('grid min-h-0 items-center gap-5', fullscreen && activeItem.images.length && activeItem.text ? 'lg:grid-cols-2' : 'grid-cols-1')}>
              {activeItem.images.length > 0 && (
                <div className={cn('grid min-h-0 items-center gap-3', activeItem.images.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1', animate && 'advice-sequence-image')}>
                  {activeItem.images.map((image) => (
                    <div key={image.id} className={cn('mx-auto flex h-[min(44dvh,34rem)] w-full items-center justify-center overflow-hidden rounded-xl bg-secondary/20', fullscreen && 'h-[min(67dvh,48rem)]')}>
                      <AdviceImage id={image.id} alt={image.alt || image.name} fit={image.fit} eager preventUpscale
                        className="h-full w-full" />
                    </div>
                  ))}
                </div>
              )}
              {activeItem.text && <p className={cn('advice-sequence-text whitespace-pre-wrap text-center leading-[1.75] sm:leading-[1.9]', fullscreen ? 'px-2 text-white' : 'text-foreground', animate && 'advice-sequence-text')}
                style={{ fontSize: `clamp(${fullscreen ? '1.25rem' : '1.1rem'}, ${preferredFontSize * fontScale}vw, ${fullscreen ? '4.2rem' : '2.35rem'})` }}>
                {activeItem.text}
              </p>}
              {!activeItem.text && activeItem.images.length === 0 && <div className="flex items-center gap-2 text-muted-foreground"><ImageIcon className="size-4" />{t('لا يوجد محتوى لهذه النصيحة.', 'This advice has no content.')}</div>}
            </div>
          </div>
        )}
        {(!fullscreen || controlsVisible) && <div data-testid="advice-presentation-controls" data-advice-mode={fullscreen ? 'students' : 'teacher'}
          className={cn('mt-2 flex flex-wrap items-center justify-center gap-2', fullscreen && 'rounded-xl border border-white/15 bg-black/45 p-2 backdrop-blur-sm')}>
          {onPrevious && <Button type="button" data-testid="button-previous-advice" variant="outline" onClick={showPrevious} className="min-h-11 gap-2 px-4" disabled={actionBusy}>
            <ArrowRight className="size-4" />{t('السابقة', 'Previous')}
          </Button>}
          <Button type="button" data-testid="button-another-advice" onClick={() => { void showAnother(); }} className="min-h-11 gap-2 px-4" disabled={actionBusy}>
            <Sparkles className="size-4" />{selectedCategory && !fullscreen ? t('من التصنيف', 'From category') : t('التالية', 'Next')}
          </Button>
          {!fullscreen && activeItem && <Button type="button" data-testid="button-toggle-advice-favorite" aria-pressed={activeItem.favorite} variant="outline" onClick={toggleFavorite} className="min-h-11 gap-2 px-4">
            <Star className={cn('size-4', activeItem.favorite && 'fill-amber-400 text-amber-500')} />
            {activeItem.favorite ? t('إزالة من المفضّلة', 'Unfavorite') : t('إضافة للمفضّلة', 'Favorite')}
          </Button>}
          {!fullscreen && <>
            <label className="flex min-h-11 items-center gap-2 rounded-md border border-input bg-background px-3 text-sm">
              <span className="sr-only">{t('اختيار تصنيف', 'Choose a category')}</span>
              <select data-testid="select-inspiration-category" value={selectedCategory} onChange={(event) => setSelectedCategory(event.target.value)} className="max-w-44 bg-transparent outline-none">
                <option value="">{t('كل التصنيفات', 'All categories')}</option>
                {(library?.categories ?? []).map((category) => <option key={category} value={category}>{category}</option>)}
              </select>
            </label>
            <Button type="button" data-testid="button-pick-advice-from-library" variant="outline" onClick={() => setPickerOpen(true)} className="min-h-11 gap-2 px-4">
              <Search className="size-4" />{t('اختيار من المكتبة', 'Choose from library')}
            </Button>
          </>}
          <Button type="button" data-testid="button-toggle-advice-fullscreen" variant="outline" onClick={() => {
            setFullscreen((value) => !value);
            setControlsVisible(true);
            revealControls();
          }} className="min-h-11 gap-2 px-4">
            {fullscreen ? <Minimize2 className="size-4" /> : <Expand className="size-4" />}
            {fullscreen ? t('إنهاء عرض الطلاب', 'Exit student view') : t('عرض للطلاب', 'Student presentation')}
          </Button>
          <Button type="button" data-testid="button-close-advice-presentation" variant="outline" onClick={() => handleOpenChange(false)} className="min-h-11 gap-2 px-4">
            <ArrowLeft className="size-4 rtl:rotate-180" />{t('إغلاق', 'Close')}
          </Button>
        </div>}
      </DialogContent>

      <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
        <DialogContent data-testid="dialog-inspiration-library" className="max-h-[90dvh] w-[min(94vw,46rem)] overflow-hidden p-0">
          <DialogHeader className="border-b border-border p-4 text-right sm:p-5">
            <DialogTitle>{t('اختيار لحظة إلهام', 'Choose an inspiration item')}</DialogTitle>
            <DialogDescription>{t('اختر نصيحة مفعّلة من مكتبتك لعرضها فورًا.', 'Select an enabled item from your library to present now.')}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2 border-b border-border p-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:p-4">
            <label className="relative block">
              <Search className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input data-testid="input-inspiration-library-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)}
                placeholder={t('ابحث في المقولات…', 'Search quotes…')} className="h-11 w-full rounded-lg border border-border bg-background ps-10 pe-3 text-sm" />
            </label>
            <select aria-label={t('تصفية حسب التصنيف', 'Filter by category')} value={selectedCategory} onChange={(event) => setSelectedCategory(event.target.value)}
              className="h-11 rounded-lg border border-border bg-background px-3 text-sm">
              <option value="">{t('كل التصنيفات', 'All categories')}</option>
              {(library?.categories ?? []).map((category) => <option key={category} value={category}>{category}</option>)}
            </select>
            <Button type="button" data-testid="button-filter-inspiration-favorites" variant={favoritesOnly ? 'default' : 'outline'} aria-pressed={favoritesOnly}
              onClick={() => setFavoritesOnly((value) => !value)} className="min-h-11 gap-2">
              <Star className={cn('size-4', favoritesOnly && 'fill-current')} />{t('المفضّلة', 'Favorites')}
            </Button>
          </div>
          <div className="max-h-[55dvh] space-y-2 overflow-y-auto p-3 sm:p-4">
            {visibleLibraryItems.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                {library ? t('لا توجد مقولات مفعّلة تطابق البحث.', 'No enabled items match this search.') : t('تعذّر تحميل المكتبة.', 'Could not load the library.')}
              </p>
            ) : visibleLibraryItems.map((entry) => (
              <button key={entry.id} type="button" data-testid={`button-select-inspiration-${entry.id}`} onClick={() => {
                onSelectItem?.(entry);
                setPickerOpen(false);
              }} className="flex min-h-[4.5rem] w-full items-center gap-3 rounded-xl border border-border bg-card p-3 text-start transition-colors hover:border-[hsl(var(--petrol)/.6)] hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {entry.images[0] && <AdviceImage id={entry.images[0].id} alt={entry.images[0].alt || entry.images[0].name} fit={entry.images[0].fit} className="size-14 shrink-0 rounded-lg bg-secondary/30" />}
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    <span className="truncate">{entry.title || t('نصيحة مصوّرة', 'Image advice')}</span>
                    {entry.favorite && <Star className="size-3.5 shrink-0 fill-amber-400 text-amber-500" />}
                    <span className="shrink-0 rounded-full bg-[hsl(var(--petrol)/.1)] px-2 py-0.5 text-[10px] text-[hsl(var(--petrol))]">{entry.category}</span>
                  </span>
                  {entry.text && <span className="mt-1 block line-clamp-2 text-xs leading-relaxed text-muted-foreground">{entry.text}</span>}
                </span>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </Dialog>
  );
}
